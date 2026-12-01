import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  encodeAbiParameters,
  formatEther,
  http,
  keccak256,
  parseEther,
  stringToHex,
  toBytes,
  type Abi,
  type Address,
  type Hex
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

interface ArtifactShape {
  contractName: string;
  compilerVersion: string;
  abi: Abi;
  bytecode: Hex;
  deployedBytecode: Hex;
}

interface TxRecord {
  label: string;
  txHash: Hex;
  blockNumber: string;
  gasUsed: string;
}

const RPC_URL = process.env.HSK_TESTNET_RPC || "https://testnet.hsk.xyz";
const EXPLORER_URL = "https://testnet-explorer.hskchain.net";
const CHAIN_ID = 133;
const MAX_TOTAL_SPEND_WEI = parseEther("0.006");

function loadPrivateKeySilently(rootDir: string): Hex {
  const candidateEnvFiles = [
    path.join(rootDir, ".env"),
    "C:\\Users\\NITRO\\.gemini\\antigravity\\scratch\\hsk-horizon-a2a\\.env"
  ];

  let rawKey = process.env.DEPLOYER_PRIVATE_KEY?.trim() || "";
  if (!rawKey) {
    for (const envPath of candidateEnvFiles) {
      if (!fs.existsSync(envPath)) continue;
      const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq === -1) continue;
        const k = trimmed.slice(0, eq).trim();
        const v = trimmed.slice(eq + 1).trim();
        if (k === "DEPLOYER_PRIVATE_KEY" && v) {
          rawKey = v;
          break;
        }
      }
      if (rawKey) break;
    }
  }

  if (!rawKey) {
    throw new Error("DEPLOYER_PRIVATE_KEY not found in .env or hsk-horizon-a2a/.env");
  }
  return (rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`) as Hex;
}

function sha256Hex(hexData: string): string {
  const clean = hexData.startsWith("0x") ? hexData.slice(2) : hexData;
  return createHash("sha256").update(Buffer.from(clean, "hex")).digest("hex");
}

async function main(): Promise<void> {
  const rootDir = process.cwd();
  const artifactPath = path.join(rootDir, "artifacts", "KestrelTradingDesk.json");
  if (!fs.existsSync(artifactPath)) {
    throw new Error("Missing artifacts/KestrelTradingDesk.json. Run npm.cmd run compile:contracts first.");
  }

  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8")) as ArtifactShape;
  const privateKey = loadPrivateKeySilently(rootDir);
  const account = privateKeyToAccount(privateKey);

  const chain = defineChain({
    id: CHAIN_ID,
    name: "HashKey Chain Testnet",
    nativeCurrency: { name: "HSK", symbol: "HSK", decimals: 18 },
    rpcUrls: { default: { http: [RPC_URL] } },
    blockExplorers: { default: { name: "Blockscout", url: EXPLORER_URL } }
  });

  const publicClient = createPublicClient({ chain, transport: http(RPC_URL) });
  const walletClient = createWalletClient({ account, chain, transport: http(RPC_URL) });

  const liveChainId = await publicClient.getChainId();
  if (liveChainId !== CHAIN_ID) {
    throw new Error(`Expected chainId ${CHAIN_ID}, got ${liveChainId}`);
  }

  const balanceBefore = await publicClient.getBalance({ address: account.address });
  console.log(`Chain ID: ${liveChainId}`);
  console.log(`Deployer: ${account.address}`);
  console.log(`Balance before: ${formatEther(balanceBefore)} HSK`);

  if (balanceBefore <= MAX_TOTAL_SPEND_WEI) {
    throw new Error(`Insufficient balance (${formatEther(balanceBefore)} HSK) for zero-capital cap.`);
  }

  const transactions: TxRecord[] = [];

  // 1. Deploy KestrelTradingDesk
  const deployHash = await walletClient.deployContract({
    abi: artifact.abi,
    bytecode: artifact.bytecode,
    args: [account.address]
  });
  const deployReceipt = await publicClient.waitForTransactionReceipt({ hash: deployHash });
  if (deployReceipt.status !== "success" || !deployReceipt.contractAddress) {
    throw new Error(`Deploy failed: ${deployHash}`);
  }
  const contractAddress = deployReceipt.contractAddress as Address;
  const constructorArgsEncoded = encodeAbiParameters([{ type: "address" }], [account.address]);

  transactions.push({
    label: "deploy:KestrelTradingDesk",
    txHash: deployHash,
    blockNumber: deployReceipt.blockNumber.toString(),
    gasUsed: deployReceipt.gasUsed.toString()
  });
  console.log(`Deployed KestrelTradingDesk at ${contractAddress} (tx: ${deployHash}, block: ${deployReceipt.blockNumber})`);

  // 2. Deposit AMM Liquidity (0.0015 HSK)
  const liquidityWei = parseEther("0.0015");
  const liqHash = await walletClient.writeContract({
    address: contractAddress,
    abi: artifact.abi,
    functionName: "depositLiquidity",
    args: [],
    value: liquidityWei
  });
  const liqReceipt = await publicClient.waitForTransactionReceipt({ hash: liqHash });
  if (liqReceipt.status !== "success") throw new Error(`depositLiquidity failed: ${liqHash}`);
  transactions.push({
    label: "setup:depositLiquidity(0.0015 HSK)",
    txHash: liqHash,
    blockNumber: liqReceipt.blockNumber.toString(),
    gasUsed: liqReceipt.gasUsed.toString()
  });
  console.log(`depositLiquidity ok (tx: ${liqHash}, block: ${liqReceipt.blockNumber})`);

  // 3. Deposit Trading Capital (0.0005 HSK)
  const tradingCapitalWei = parseEther("0.0005");
  const capHash = await walletClient.writeContract({
    address: contractAddress,
    abi: artifact.abi,
    functionName: "depositTradingCapital",
    args: [],
    value: tradingCapitalWei
  });
  const capReceipt = await publicClient.waitForTransactionReceipt({ hash: capHash });
  if (capReceipt.status !== "success") throw new Error(`depositTradingCapital failed: ${capHash}`);
  transactions.push({
    label: "setup:depositTradingCapital(0.0005 HSK)",
    txHash: capHash,
    blockNumber: capReceipt.blockNumber.toString(),
    gasUsed: capReceipt.gasUsed.toString()
  });
  console.log(`depositTradingCapital ok (tx: ${capHash}, block: ${capReceipt.blockNumber})`);

  // 4. Configure RiskConfig
  const initialRiskConfig = {
    maxSlippageBps: 300,
    maxPriceImpactBps: 500,
    minConfidenceBps: 7000,
    maxDrawdownBps: 1000,
    maxTradeShareBps: 2500,
    cooldownSeconds: 0,
    active: true
  };
  const riskHash = await walletClient.writeContract({
    address: contractAddress,
    abi: artifact.abi,
    functionName: "setRiskConfig",
    args: [initialRiskConfig]
  });
  const riskReceipt = await publicClient.waitForTransactionReceipt({ hash: riskHash });
  if (riskReceipt.status !== "success") throw new Error(`setRiskConfig failed: ${riskHash}`);
  transactions.push({
    label: "setup:setRiskConfig",
    txHash: riskHash,
    blockNumber: riskReceipt.blockNumber.toString(),
    gasUsed: riskReceipt.gasUsed.toString()
  });
  console.log(`setRiskConfig ok (tx: ${riskHash}, block: ${riskReceipt.blockNumber})`);

  // 5. Execute 3 live AI Agent trades
  const tradeSpecs = [
    {
      strategyLabel: "MOMENTUM_EMA",
      buyBase: false,
      requestedAmountIn: 50_000_000_000_000n, // 0.00005 HSK
      confidenceBps: 8450,
      signalText: "kestrel:v1:trade-0:MOMENTUM_EMA:sell-hsk"
    },
    {
      strategyLabel: "MEAN_REVERSION_ZSCORE",
      buyBase: true,
      requestedAmountIn: 12n, // 0.000012 USDC.hsk
      confidenceBps: 7920,
      signalText: "kestrel:v1:trade-1:MEAN_REVERSION_ZSCORE:buy-hsk"
    },
    {
      strategyLabel: "ARB_TWAP_SPREAD",
      buyBase: false,
      requestedAmountIn: 40_000_000_000_000n, // 0.00004 HSK
      confidenceBps: 8810,
      signalText: "kestrel:v1:trade-2:ARB_TWAP_SPREAD:sell-hsk"
    }
  ] as const;

  const liveTrades: Array<Record<string, unknown>> = [];

  for (let i = 0; i < tradeSpecs.length; i++) {
    const spec = tradeSpecs[i];
    const strategyId = stringToHex(spec.strategyLabel, { size: 32 });
    const signalHash = keccak256(toBytes(spec.signalText));

    let amountIn = spec.requestedAmountIn;
    if (spec.buyBase) {
      const quoteBal = (await publicClient.readContract({
        address: contractAddress,
        abi: artifact.abi,
        functionName: "agentQuoteBalanceE6"
      })) as bigint;
      const cap = (quoteBal * 2500n) / 10_000n;
      if (amountIn > cap) amountIn = cap;
      if (amountIn === 0n) throw new Error("Agent quote balance too low for buyBase trade.");
    }

    const quoteRes = (await publicClient.readContract({
      address: contractAddress,
      abi: artifact.abi,
      functionName: "quoteSwap",
      args: [spec.buyBase, amountIn]
    })) as [bigint, bigint, bigint];

    const quotedOut = quoteRes[0];
    const minAmountOut = (quotedOut * 99n) / 100n;
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 900);

    const tradeHash = await walletClient.writeContract({
      address: contractAddress,
      abi: artifact.abi,
      functionName: "executeAgentTrade",
      args: [
        strategyId,
        spec.buyBase,
        amountIn,
        minAmountOut,
        spec.confidenceBps,
        signalHash,
        deadline
      ]
    });

    const tradeReceipt = await publicClient.waitForTransactionReceipt({ hash: tradeHash });
    if (tradeReceipt.status !== "success") {
      throw new Error(`Trade ${i} (${spec.strategyLabel}) reverted: ${tradeHash}`);
    }

    transactions.push({
      label: `trade:${i}:${spec.strategyLabel}`,
      txHash: tradeHash,
      blockNumber: tradeReceipt.blockNumber.toString(),
      gasUsed: tradeReceipt.gasUsed.toString()
    });

    const onChainTrade = (await publicClient.readContract({
      address: contractAddress,
      abi: artifact.abi,
      functionName: "getTrade",
      args: [BigInt(i)]
    })) as {
      tradeId: bigint;
      strategyId: Hex;
      signalHash: Hex;
      buyBase: boolean;
      amountIn: bigint;
      amountOut: bigint;
      executionPriceE6: bigint;
      spotPriceAfterE6: bigint;
      impactBps: bigint;
      confidenceBps: number;
      timestamp: bigint;
      executor: Address;
    };

    liveTrades.push({
      tradeId: Number(onChainTrade.tradeId),
      strategyLabel: spec.strategyLabel,
      strategyId: onChainTrade.strategyId,
      signalHash: onChainTrade.signalHash,
      buyBase: onChainTrade.buyBase,
      amountIn: onChainTrade.amountIn.toString(),
      amountOut: onChainTrade.amountOut.toString(),
      executionPriceE6: onChainTrade.executionPriceE6.toString(),
      spotPriceAfterE6: onChainTrade.spotPriceAfterE6.toString(),
      impactBps: Number(onChainTrade.impactBps),
      confidenceBps: Number(onChainTrade.confidenceBps),
      timestamp: Number(onChainTrade.timestamp),
      executor: onChainTrade.executor,
      txHash: tradeHash,
      blockNumber: tradeReceipt.blockNumber.toString(),
      gasUsed: tradeReceipt.gasUsed.toString()
    });

    console.log(
      `Trade ${i} (${spec.strategyLabel}) executed: in=${onChainTrade.amountIn}, out=${onChainTrade.amountOut}, tx=${tradeHash}, block=${tradeReceipt.blockNumber}`
    );
  }

  const totalTrades = (await publicClient.readContract({
    address: contractAddress,
    abi: artifact.abi,
    functionName: "totalTrades"
  })) as bigint;
  if (totalTrades !== 3n) {
    throw new Error(`Expected totalTrades() === 3n, got ${totalTrades}`);
  }

  const metrics = (await publicClient.readContract({
    address: contractAddress,
    abi: artifact.abi,
    functionName: "getVaultMetrics"
  })) as [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint, boolean];

  const onChainCode = (await publicClient.getCode({ address: contractAddress })) || "0x";
  const balanceAfter = await publicClient.getBalance({ address: account.address });
  const totalSpentWei = balanceBefore - balanceAfter;

  console.log(`Balance after: ${formatEther(balanceAfter)} HSK`);
  console.log(`Total spent (principal + gas): ${formatEther(totalSpentWei)} HSK`);
  if (totalSpentWei > MAX_TOTAL_SPEND_WEI) {
    throw new Error(`Spent ${formatEther(totalSpentWei)} HSK, exceeding 0.006 HSK budget!`);
  }

  const deploymentPayload = {
    chainId: CHAIN_ID,
    networkName: "HashKey Chain Testnet",
    rpcUrl: RPC_URL,
    explorerUrl: EXPLORER_URL,
    contractName: artifact.contractName,
    contractAddress,
    deployer: account.address,
    authorizedAgent: account.address,
    constructorArgsEncoded,
    compilerVersion: artifact.compilerVersion,
    creationBytecodeSha256: sha256Hex(artifact.bytecode),
    deployedBytecodeSha256: sha256Hex(artifact.deployedBytecode),
    onChainCodeSha256: sha256Hex(onChainCode),
    balanceBeforeHSK: formatEther(balanceBefore),
    balanceAfterHSK: formatEther(balanceAfter),
    totalSpentHSK: formatEther(totalSpentWei),
    initialRiskConfig,
    vaultMetricsAfter: {
      reserveBaseWei: metrics[0].toString(),
      reserveQuoteE6: metrics[1].toString(),
      agentBaseBalanceWei: metrics[2].toString(),
      agentQuoteBalanceE6: metrics[3].toString(),
      spotPriceE6: metrics[4].toString(),
      portfolioValueE6: metrics[5].toString(),
      peakPortfolioValueE6: metrics[6].toString(),
      cumulativePrice: metrics[7].toString(),
      totalTrades: Number(metrics[8]),
      circuitBreakerTripped: metrics[9]
    },
    transactions,
    liveTrades,
    verifiedOnBlockscout: false
  };

  const outPath = path.join(rootDir, "src", "protocol", "deployment.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(deploymentPayload, null, 2));
  console.log(`Wrote ${path.relative(rootDir, outPath)} with totalTrades=${totalTrades}`);
}

main().catch((err) => {
  console.error("[deploy-and-trade error]", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
