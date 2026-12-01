import {
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  decodeErrorResult,
  defineChain,
  encodeFunctionData,
  hexToString,
  http,
  keccak256,
  stringToHex,
  toBytes,
  toHex,
  type Address,
  type Hex,
  type PublicClient
} from "viem";
import { KESTREL_DESK_ABI } from "./deskAbi";
import deployment from "./deployment.json";

export const HSK_TESTNET_CHAIN = defineChain({
  id: deployment.chainId,
  name: deployment.networkName,
  nativeCurrency: { name: "HSK", symbol: "HSK", decimals: 18 },
  rpcUrls: { default: { http: [deployment.rpcUrl] } },
  blockExplorers: { default: { name: "Blockscout", url: deployment.explorerUrl } }
});

export const HSK_TESTNET_META = {
  chainId: deployment.chainId,
  networkName: deployment.networkName,
  rpcUrl: deployment.rpcUrl,
  explorerUrl: deployment.explorerUrl,
  contractAddress: deployment.contractAddress as Address,
  deployer: deployment.deployer as Address,
  authorizedAgent: deployment.authorizedAgent as Address,
  deployedBytecodeSha256: deployment.deployedBytecodeSha256,
  verifiedOnBlockscout: deployment.verifiedOnBlockscout,
  contractExplorerUrl: `${deployment.explorerUrl}/address/${deployment.contractAddress}#code`
} as const;

export const CIRCLE_SEPOLIA_USDC_META = {
  chainId: 11155111,
  networkName: "Ethereum Sepolia",
  tokenAddress: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238" as Address,
  symbol: "USDC",
  decimals: 6,
  explorerUrl: "https://sepolia.etherscan.io/token/0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
  role: "Canonical Circle testnet USDC reference (6 decimals, matching quote asset E6 precision)"
} as const;

export const HSK_MAINNET_META = {
  chainId: 177,
  networkName: "HashKey Chain Mainnet",
  rpcUrl: "https://mainnet.hsk.xyz",
  explorerUrl: "https://explorer.hsk.xyz",
  nativeCurrency: "HSK",
  readinessNote:
    "Same EVM bytecode & RiskConfig constructor deploys to HashKey Chain Mainnet (177) by switching RPC and treasury signer"
} as const;

export interface OnChainRiskConfig {
  maxSlippageBps: number;
  maxPriceImpactBps: number;
  minConfidenceBps: number;
  maxDrawdownBps: number;
  maxTradeShareBps: number;
  cooldownSeconds: number;
  active: boolean;
}

export interface OnChainVaultMetrics {
  reserveBaseWei: bigint;
  reserveQuoteE6: bigint;
  agentBaseBalanceWei: bigint;
  agentQuoteBalanceE6: bigint;
  spotPriceE6: bigint;
  portfolioValueE6: bigint;
  peakPortfolioValueE6: bigint;
  cumulativePrice: bigint;
  totalTrades: number;
  circuitBreakerTripped: boolean;
}

export interface DecodedOnChainTrade {
  tradeId: number;
  strategyId: Hex;
  strategyLabel: string;
  signalHash: Hex;
  buyBase: boolean;
  amountIn: bigint;
  amountOut: bigint;
  executionPriceE6: bigint;
  spotPriceAfterE6: bigint;
  impactBps: number;
  confidenceBps: number;
  timestamp: number;
  executor: Address;
  txHash?: Hex;
  blockNumber?: string;
  gasUsed?: string;
  explorerTxUrl?: string;
}

export interface OnChainSnapshot {
  source: "live_rpc" | "deployment_cache";
  fetchedAtIso: string;
  latencyMs: number;
  blockNumber: bigint;
  bytecodeBytes: number;
  bytecodePresent: boolean;
  owner: Address;
  authorizedAgent: Address;
  spotPriceE6: bigint;
  totalTrades: number;
  riskConfig: OnChainRiskConfig;
  metrics: OnChainVaultMetrics;
  trades: DecodedOnChainTrade[];
  errorMessage?: string;
}

export type RevertProverId = "slippage" | "impact" | "confidence" | "unauthorized";

export interface RevertProverSpec {
  id: RevertProverId;
  buttonLabel: string;
  expectedError:
    | "SlippageExceeded"
    | "PriceImpactTooHigh"
    | "ConfidenceBelowFloor"
    | "UnauthorizedAgent";
  summary: string;
  account: Address;
  strategyLabel: string;
  buyBase: boolean;
  amountIn: bigint;
  minAmountOut: bigint;
  confidenceBps: number;
  usesAgentBalanceStateOverride: boolean;
}

export const NON_AGENT_SPOOF_EOA = "0x000000000000000000000000000000000000dEaD" as Address;

// Storage slot 4 in KestrelTradingDesk.sol holds `agentBaseBalanceWei`.
// Raising it via eth_call stateOverride lets `amountIn = 200e12` pass PositionCapExceeded
// so the EVM reaches `quoteSwap` and triggers `PriceImpactTooHigh` deterministically.
const AGENT_BASE_BALANCE_SLOT =
  "0x0000000000000000000000000000000000000000000000000000000000000004" as Hex;
const OVERRIDE_AGENT_BALANCE_1_HSK = toHex(1_000_000_000_000_000_000n, { size: 32 });

export const REVERT_PROVER_SPECS: readonly RevertProverSpec[] = [
  {
    id: "slippage",
    buttonLabel: "Prove SlippageExceeded",
    expectedError: "SlippageExceeded",
    summary: "Requests minAmountOut = 999,999 against a 46-unit AMM quote",
    account: HSK_TESTNET_META.deployer,
    strategyLabel: "PROVE_SLIPPAGE",
    buyBase: false,
    amountIn: 50_000_000_000_000n,
    minAmountOut: 999_999n,
    confidenceBps: 8500,
    usesAgentBalanceStateOverride: false
  },
  {
    id: "impact",
    buttonLabel: "Prove PriceImpactTooHigh",
    expectedError: "PriceImpactTooHigh",
    summary: "Submits 200e12 wei swap (720 bps impact > 500 bps cap) with slot-4 capital override",
    account: HSK_TESTNET_META.deployer,
    strategyLabel: "PROVE_IMPACT",
    buyBase: false,
    amountIn: 200_000_000_000_000n,
    minAmountOut: 1n,
    confidenceBps: 8500,
    usesAgentBalanceStateOverride: true
  },
  {
    id: "confidence",
    buttonLabel: "Prove ConfidenceBelowFloor",
    expectedError: "ConfidenceBelowFloor",
    summary: "Submits 4,500 bps confidence signal below 7,000 bps on-chain floor",
    account: HSK_TESTNET_META.deployer,
    strategyLabel: "PROVE_CONFIDENCE",
    buyBase: false,
    amountIn: 50_000_000_000_000n,
    minAmountOut: 1n,
    confidenceBps: 4500,
    usesAgentBalanceStateOverride: false
  },
  {
    id: "unauthorized",
    buttonLabel: "Prove UnauthorizedAgent",
    expectedError: "UnauthorizedAgent",
    summary: "Calls executeAgentTrade from non-agent EOA 0x...dEaD",
    account: NON_AGENT_SPOOF_EOA,
    strategyLabel: "PROVE_AUTH",
    buyBase: false,
    amountIn: 50_000_000_000_000n,
    minAmountOut: 1n,
    confidenceBps: 8500,
    usesAgentBalanceStateOverride: false
  }
] as const;

export interface DecodedRevertResult {
  errorName: string;
  args: readonly unknown[];
  formattedArgs: string;
  rawData?: Hex;
}

export interface RevertProverOutcome {
  probeId: RevertProverId;
  expectedError: string;
  matchedExpected: boolean;
  reverted: boolean;
  latencyMs: number;
  account: Address;
  calldata: Hex;
  decoded: DecodedRevertResult;
  note?: string;
}

export function createKestrelPublicClient(rpcUrl = HSK_TESTNET_META.rpcUrl): PublicClient {
  return createPublicClient({
    chain: HSK_TESTNET_CHAIN,
    transport: http(rpcUrl, { timeout: 10_000 })
  });
}

export function decodeStrategyId(strategyIdHex: Hex): string {
  try {
    return hexToString(strategyIdHex, { size: 32 }).replace(/\0+$/, "");
  } catch {
    return strategyIdHex;
  }
}

export function getProverSpec(probeId: RevertProverId): RevertProverSpec {
  const found = REVERT_PROVER_SPECS.find((s) => s.id === probeId);
  if (!found) {
    throw new Error(`Unknown revert prover id: ${probeId}`);
  }
  return found;
}

export function buildRevertProverArgs(
  probeId: RevertProverId,
  deadlineSeconds = BigInt(Math.floor(Date.now() / 1000) + 3600)
): readonly [Hex, boolean, bigint, bigint, number, Hex, bigint] {
  const spec = getProverSpec(probeId);
  const strategyId = stringToHex(spec.strategyLabel, { size: 32 });
  const signalHash = keccak256(toBytes(`kestrel:prover:${spec.id}`));
  return [
    strategyId,
    spec.buyBase,
    spec.amountIn,
    spec.minAmountOut,
    spec.confidenceBps,
    signalHash,
    deadlineSeconds
  ] as const;
}

export function buildRevertProverCalldata(
  probeId: RevertProverId,
  deadlineSeconds = BigInt(Math.floor(Date.now() / 1000) + 3600)
): Hex {
  const args = buildRevertProverArgs(probeId, deadlineSeconds);
  return encodeFunctionData({
    abi: KESTREL_DESK_ABI,
    functionName: "executeAgentTrade",
    args
  });
}

function formatErrorArgs(args: readonly unknown[] | undefined): string {
  if (!args || args.length === 0) return "()";
  const parts = args.map((v) => (typeof v === "bigint" ? v.toString() : String(v)));
  return `(${parts.join(", ")})`;
}

export function decodeContractRevertError(error: unknown): DecodedRevertResult {
  if (error instanceof BaseError) {
    const reverted = error.walk((err) => err instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError) {
      const errorName = reverted.data?.errorName ?? reverted.reason ?? "ContractFunctionRevertedError";
      const args = reverted.data?.args ?? [];
      return {
        errorName,
        args,
        formattedArgs: formatErrorArgs(args),
        rawData: reverted.raw
      };
    }

    const rawMatch = error.details?.match(/0x[0-9a-fA-F]{8,}/)?.[0] as Hex | undefined;
    if (rawMatch) {
      try {
        const decoded = decodeErrorResult({ abi: KESTREL_DESK_ABI, data: rawMatch });
        const args = decoded.args ?? [];
        return {
          errorName: decoded.errorName,
          args,
          formattedArgs: formatErrorArgs(args),
          rawData: rawMatch
        };
      } catch {
        // Fall through to generic message
      }
    }

    return {
      errorName: error.shortMessage || "RpcCallError",
      args: [],
      formattedArgs: "()"
    };
  }

  return {
    errorName: error instanceof Error ? error.message : String(error),
    args: [],
    formattedArgs: "()"
  };
}

export function buildFallbackSnapshot(errorMessage?: string): OnChainSnapshot {
  const m = deployment.vaultMetricsAfter;
  const rc = deployment.initialRiskConfig;
  const trades: DecodedOnChainTrade[] = deployment.liveTrades.map((t) => ({
    tradeId: t.tradeId,
    strategyId: t.strategyId as Hex,
    strategyLabel: t.strategyLabel,
    signalHash: t.signalHash as Hex,
    buyBase: t.buyBase,
    amountIn: BigInt(t.amountIn),
    amountOut: BigInt(t.amountOut),
    executionPriceE6: BigInt(t.executionPriceE6),
    spotPriceAfterE6: BigInt(t.spotPriceAfterE6),
    impactBps: t.impactBps,
    confidenceBps: t.confidenceBps,
    timestamp: t.timestamp,
    executor: t.executor as Address,
    txHash: t.txHash as Hex,
    blockNumber: t.blockNumber,
    gasUsed: t.gasUsed,
    explorerTxUrl: `${deployment.explorerUrl}/tx/${t.txHash}`
  }));

  const lastBlock = BigInt(deployment.transactions[deployment.transactions.length - 1].blockNumber);

  return {
    source: "deployment_cache",
    fetchedAtIso: new Date().toISOString(),
    latencyMs: 0,
    blockNumber: lastBlock,
    bytecodeBytes: 8265,
    bytecodePresent: true,
    owner: deployment.deployer as Address,
    authorizedAgent: deployment.authorizedAgent as Address,
    spotPriceE6: BigInt(m.spotPriceE6),
    totalTrades: m.totalTrades,
    riskConfig: {
      maxSlippageBps: rc.maxSlippageBps,
      maxPriceImpactBps: rc.maxPriceImpactBps,
      minConfidenceBps: rc.minConfidenceBps,
      maxDrawdownBps: rc.maxDrawdownBps,
      maxTradeShareBps: rc.maxTradeShareBps,
      cooldownSeconds: rc.cooldownSeconds,
      active: rc.active
    },
    metrics: {
      reserveBaseWei: BigInt(m.reserveBaseWei),
      reserveQuoteE6: BigInt(m.reserveQuoteE6),
      agentBaseBalanceWei: BigInt(m.agentBaseBalanceWei),
      agentQuoteBalanceE6: BigInt(m.agentQuoteBalanceE6),
      spotPriceE6: BigInt(m.spotPriceE6),
      portfolioValueE6: BigInt(m.portfolioValueE6),
      peakPortfolioValueE6: BigInt(m.peakPortfolioValueE6),
      cumulativePrice: BigInt(m.cumulativePrice),
      totalTrades: m.totalTrades,
      circuitBreakerTripped: m.circuitBreakerTripped
    },
    trades,
    errorMessage
  };
}

export async function fetchOnChainSnapshot(
  client: PublicClient = createKestrelPublicClient()
): Promise<OnChainSnapshot> {
  const started = Date.now();
  const address = HSK_TESTNET_META.contractAddress;

  const [
    blockNumber,
    code,
    owner,
    authorizedAgent,
    spotPriceE6,
    totalTradesRaw,
    metricsRaw,
    riskConfigRaw
  ] = await Promise.all([
    client.getBlockNumber(),
    client.getCode({ address }),
    client.readContract({ address, abi: KESTREL_DESK_ABI, functionName: "owner" }),
    client.readContract({ address, abi: KESTREL_DESK_ABI, functionName: "authorizedAgent" }),
    client.readContract({ address, abi: KESTREL_DESK_ABI, functionName: "spotPriceE6" }),
    client.readContract({ address, abi: KESTREL_DESK_ABI, functionName: "totalTrades" }),
    client.readContract({ address, abi: KESTREL_DESK_ABI, functionName: "getVaultMetrics" }),
    client.readContract({ address, abi: KESTREL_DESK_ABI, functionName: "riskConfig" })
  ]);

  const totalTrades = Number(totalTradesRaw);
  const tradeIndices = Array.from({ length: totalTrades }, (_, i) => BigInt(i));
  const rawTrades = await Promise.all(
    tradeIndices.map((idx) =>
      client.readContract({
        address,
        abi: KESTREL_DESK_ABI,
        functionName: "getTrade",
        args: [idx]
      })
    )
  );

  const cachedById = new Map(deployment.liveTrades.map((t) => [t.tradeId, t]));

  const trades: DecodedOnChainTrade[] = rawTrades.map((rec) => {
    const id = Number(rec.tradeId);
    const cached = cachedById.get(id);
    return {
      tradeId: id,
      strategyId: rec.strategyId,
      strategyLabel: decodeStrategyId(rec.strategyId),
      signalHash: rec.signalHash,
      buyBase: rec.buyBase,
      amountIn: rec.amountIn,
      amountOut: rec.amountOut,
      executionPriceE6: rec.executionPriceE6,
      spotPriceAfterE6: rec.spotPriceAfterE6,
      impactBps: Number(rec.impactBps),
      confidenceBps: Number(rec.confidenceBps),
      timestamp: Number(rec.timestamp),
      executor: rec.executor,
      txHash: cached?.txHash as Hex | undefined,
      blockNumber: cached?.blockNumber,
      gasUsed: cached?.gasUsed,
      explorerTxUrl: cached ? `${deployment.explorerUrl}/tx/${cached.txHash}` : undefined
    };
  });

  const bytecodeHex = code ?? "0x";
  const bytecodeBytes = bytecodeHex.length > 2 ? (bytecodeHex.length - 2) / 2 : 0;

  return {
    source: "live_rpc",
    fetchedAtIso: new Date().toISOString(),
    latencyMs: Math.max(1, Date.now() - started),
    blockNumber,
    bytecodeBytes,
    bytecodePresent: bytecodeBytes > 0,
    owner,
    authorizedAgent,
    spotPriceE6,
    totalTrades,
    riskConfig: {
      maxSlippageBps: Number(riskConfigRaw[0]),
      maxPriceImpactBps: Number(riskConfigRaw[1]),
      minConfidenceBps: Number(riskConfigRaw[2]),
      maxDrawdownBps: Number(riskConfigRaw[3]),
      maxTradeShareBps: Number(riskConfigRaw[4]),
      cooldownSeconds: Number(riskConfigRaw[5]),
      active: Boolean(riskConfigRaw[6])
    },
    metrics: {
      reserveBaseWei: metricsRaw[0],
      reserveQuoteE6: metricsRaw[1],
      agentBaseBalanceWei: metricsRaw[2],
      agentQuoteBalanceE6: metricsRaw[3],
      spotPriceE6: metricsRaw[4],
      portfolioValueE6: metricsRaw[5],
      peakPortfolioValueE6: metricsRaw[6],
      cumulativePrice: metricsRaw[7],
      totalTrades: Number(metricsRaw[8]),
      circuitBreakerTripped: metricsRaw[9]
    },
    trades
  };
}

export async function runRevertProver(
  probeId: RevertProverId,
  client: PublicClient = createKestrelPublicClient()
): Promise<RevertProverOutcome> {
  const spec = getProverSpec(probeId);
  const args = buildRevertProverArgs(probeId);
  const calldata = encodeFunctionData({
    abi: KESTREL_DESK_ABI,
    functionName: "executeAgentTrade",
    args
  });
  const started = Date.now();

  try {
    await client.simulateContract({
      address: HSK_TESTNET_META.contractAddress,
      abi: KESTREL_DESK_ABI,
      functionName: "executeAgentTrade",
      account: spec.account,
      args,
      ...(spec.usesAgentBalanceStateOverride
        ? {
            stateOverride: [
              {
                address: HSK_TESTNET_META.contractAddress,
                stateDiff: [
                  {
                    slot: AGENT_BASE_BALANCE_SLOT,
                    value: OVERRIDE_AGENT_BALANCE_1_HSK
                  }
                ]
              }
            ]
          }
        : {})
    });

    return {
      probeId,
      expectedError: spec.expectedError,
      matchedExpected: false,
      reverted: false,
      latencyMs: Math.max(1, Date.now() - started),
      account: spec.account,
      calldata,
      decoded: {
        errorName: "UnexpectedSuccess",
        args: [],
        formattedArgs: "()"
      }
    };
  } catch (error) {
    const decoded = decodeContractRevertError(error);
    return {
      probeId,
      expectedError: spec.expectedError,
      matchedExpected: decoded.errorName === spec.expectedError,
      reverted: true,
      latencyMs: Math.max(1, Date.now() - started),
      account: spec.account,
      calldata,
      decoded,
      note: spec.usesAgentBalanceStateOverride
        ? "Executed with eth_call slot-4 stateOverride (1.0 HSK agent balance) to isolate PriceImpactTooHigh past PositionCapExceeded"
        : undefined
    };
  }
}
