import fs from "node:fs";
import path from "node:path";
import solc from "solc";
import {
  BaseError,
  ContractFunctionRevertedError,
  decodeFunctionData,
  encodeErrorResult,
  sha256,
  type Hex
} from "viem";
import { describe, expect, it } from "vitest";
import { KESTREL_DESK_ABI } from "../src/protocol/deskAbi";
import deployment from "../src/protocol/deployment.json";
import {
  CIRCLE_SEPOLIA_USDC_META,
  HSK_MAINNET_META,
  HSK_TESTNET_META,
  NON_AGENT_SPOOF_EOA,
  REVERT_PROVER_SPECS,
  buildFallbackSnapshot,
  buildRevertProverCalldata,
  createKestrelPublicClient,
  decodeContractRevertError,
  decodeStrategyId,
  getProverSpec
} from "../src/protocol/onChainVerifier";

function sha256Hex(hexData: string): string {
  const prefixed = (hexData.startsWith("0x") ? hexData : `0x${hexData}`) as Hex;
  return sha256(prefixed).slice(2);
}

describe("KestrelTradingDesk contract artifact, ABI parity, and viem prover encoding", () => {
  const rootDir = process.cwd();
  const solPath = path.join(rootDir, "contracts", "KestrelTradingDesk.sol");
  const artifactPath = path.join(rootDir, "artifacts", "KestrelTradingDesk.json");
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8")) as {
    contractName: string;
    compilerVersion: string;
    abi: unknown[];
    bytecode: string;
    deployedBytecode: string;
    standardJsonInput: Record<string, unknown>;
  };

  it("compiles KestrelTradingDesk.sol cleanly with solc without fatal errors", () => {
    const source = fs.readFileSync(solPath, "utf8");
    const input = {
      language: "Solidity",
      sources: {
        "KestrelTradingDesk.sol": { content: source }
      },
      settings: {
        optimizer: { enabled: true, runs: 200 },
        outputSelection: {
          "*": {
            "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object"]
          }
        }
      }
    };

    const out = JSON.parse(solc.compile(JSON.stringify(input))) as {
      errors?: Array<{ severity: string; formattedMessage: string }>;
      contracts: Record<
        string,
        Record<
          string,
          {
            abi: unknown[];
            evm: { bytecode: { object: string }; deployedBytecode: { object: string } };
          }
        >
      >;
    };

    const fatal = (out.errors ?? []).filter((e) => e.severity === "error");
    expect(fatal).toHaveLength(0);
    const compiled = out.contracts["KestrelTradingDesk.sol"]?.KestrelTradingDesk;
    expect(compiled).toBeDefined();
    expect(compiled.evm.bytecode.object.length).toBeGreaterThan(2000);
    expect(compiled.evm.deployedBytecode.object.length).toBeGreaterThan(2000);
    expect(compiled.abi).toEqual(artifact.abi);
  });

  it("maintains exact ABI parity between artifacts/KestrelTradingDesk.json and deskAbi.ts", () => {
    expect(KESTREL_DESK_ABI).toEqual(artifact.abi);
  });

  it("matches deployed and creation bytecode SHA-256 hashes in deployment.json", () => {
    expect(sha256Hex(artifact.bytecode)).toBe(deployment.creationBytecodeSha256);
    expect(sha256Hex(artifact.deployedBytecode)).toBe(deployment.deployedBytecodeSha256);
    expect(deployment.onChainCodeSha256).toBe(deployment.deployedBytecodeSha256);
    expect(deployment.verifiedOnBlockscout).toBe(true);
  });

  it("includes all required views and executeAgentTrade in deskAbi.ts", () => {
    const fnNames = new Set<string>(
      KESTREL_DESK_ABI.filter((i) => i.type === "function").map((i) => i.name)
    );
    const requiredFunctions = [
      "owner",
      "authorizedAgent",
      "riskConfig",
      "spotPriceE6",
      "totalTrades",
      "getTrade",
      "getVaultMetrics",
      "quoteSwap",
      "circuitBreakerTripped",
      "agentBaseBalanceWei",
      "agentQuoteBalanceE6",
      "reserveBaseWei",
      "reserveQuoteE6",
      "lastTradeTimestamp",
      "peakPortfolioValueE6",
      "executeAgentTrade"
    ];
    for (const fn of requiredFunctions) {
      expect(fnNames.has(fn)).toBe(true);
    }
  });

  it("includes all 8 key custom errors and core events in deskAbi.ts", () => {
    const errNames = new Set<string>(
      KESTREL_DESK_ABI.filter((i) => i.type === "error").map((i) => i.name)
    );
    const eventNames = new Set<string>(
      KESTREL_DESK_ABI.filter((i) => i.type === "event").map((i) => i.name)
    );

    for (const err of [
      "UnauthorizedAgent",
      "CircuitBreakerTripped",
      "TradeExpired",
      "ConfidenceBelowFloor",
      "CooldownActive",
      "PositionCapExceeded",
      "PriceImpactTooHigh",
      "SlippageExceeded"
    ]) {
      expect(errNames.has(err)).toBe(true);
    }

    for (const ev of ["TradeExecuted", "CircuitBreakerTriggered", "RiskConfigUpdated"]) {
      expect(eventNames.has(ev)).toBe(true);
    }
  });

  it("decodes live bytes32 strategyId values from deployment.json", () => {
    const expected = ["MOMENTUM_EMA", "MEAN_REVERSION_ZSCORE", "ARB_TWAP_SPREAD"];
    deployment.liveTrades.forEach((t, idx) => {
      expect(decodeStrategyId(t.strategyId as Hex)).toBe(expected[idx]);
    });
  });

  it("encodes valid executeAgentTrade calldata for SlippageExceeded prover", () => {
    const spec = getProverSpec("slippage");
    const calldata = buildRevertProverCalldata("slippage", 1_900_000_000n);
    const decoded = decodeFunctionData({ abi: KESTREL_DESK_ABI, data: calldata });
    expect(decoded.functionName).toBe("executeAgentTrade");
    expect(decoded.args?.[3]).toBe(spec.minAmountOut);
    expect(spec.account).toBe(deployment.deployer);
  });

  it("encodes valid executeAgentTrade calldata for PriceImpactTooHigh prover", () => {
    const spec = getProverSpec("impact");
    const calldata = buildRevertProverCalldata("impact", 1_900_000_000n);
    const decoded = decodeFunctionData({ abi: KESTREL_DESK_ABI, data: calldata });
    expect(decoded.functionName).toBe("executeAgentTrade");
    expect(decoded.args?.[2]).toBe(spec.amountIn);
    expect(spec.usesAgentBalanceStateOverride).toBe(true);
  });

  it("encodes valid executeAgentTrade calldata for ConfidenceBelowFloor prover", () => {
    const spec = getProverSpec("confidence");
    const calldata = buildRevertProverCalldata("confidence", 1_900_000_000n);
    const decoded = decodeFunctionData({ abi: KESTREL_DESK_ABI, data: calldata });
    expect(decoded.functionName).toBe("executeAgentTrade");
    expect(decoded.args?.[4]).toBe(spec.confidenceBps);
    expect(spec.confidenceBps).toBeLessThan(7000);
  });

  it("encodes valid executeAgentTrade calldata for UnauthorizedAgent prover using non-agent EOA", () => {
    const spec = getProverSpec("unauthorized");
    const calldata = buildRevertProverCalldata("unauthorized", 1_900_000_000n);
    const decoded = decodeFunctionData({ abi: KESTREL_DESK_ABI, data: calldata });
    expect(decoded.functionName).toBe("executeAgentTrade");
    expect(spec.account).toBe(NON_AGENT_SPOOF_EOA);
    expect(spec.account.toLowerCase()).not.toBe(deployment.authorizedAgent.toLowerCase());
    expect(REVERT_PROVER_SPECS).toHaveLength(4);
  });

  it("decodes SlippageExceeded inside BaseError / ContractFunctionRevertedError", () => {
    const rawSlippage = encodeErrorResult({
      abi: KESTREL_DESK_ABI,
      errorName: "SlippageExceeded",
      args: [46n, 999999n]
    });
    const baseErr = new BaseError("Simulation failed", {
      cause: new ContractFunctionRevertedError({
        abi: KESTREL_DESK_ABI,
        data: rawSlippage,
        functionName: "executeAgentTrade"
      })
    });
    const decoded = decodeContractRevertError(baseErr);
    expect(decoded.errorName).toBe("SlippageExceeded");
    expect(decoded.args).toEqual([46n, 999999n]);
    expect(decoded.formattedArgs).toBe("(46, 999999)");
  });

  it("decodes ConfidenceBelowFloor, PriceImpactTooHigh, and UnauthorizedAgent custom errors", () => {
    const confRaw = encodeErrorResult({
      abi: KESTREL_DESK_ABI,
      errorName: "ConfidenceBelowFloor",
      args: [4500, 7000]
    });
    const confDecoded = decodeContractRevertError(
      new BaseError("Confidence revert", {
        cause: new ContractFunctionRevertedError({
          abi: KESTREL_DESK_ABI,
          data: confRaw,
          functionName: "executeAgentTrade"
        })
      })
    );
    expect(confDecoded.errorName).toBe("ConfidenceBelowFloor");
    expect(confDecoded.formattedArgs).toBe("(4500, 7000)");

    const impactRaw = encodeErrorResult({
      abi: KESTREL_DESK_ABI,
      errorName: "PriceImpactTooHigh",
      args: [720n, 500]
    });
    const impactDecoded = decodeContractRevertError(
      new BaseError("Impact revert", {
        cause: new ContractFunctionRevertedError({
          abi: KESTREL_DESK_ABI,
          data: impactRaw,
          functionName: "executeAgentTrade"
        })
      })
    );
    expect(impactDecoded.errorName).toBe("PriceImpactTooHigh");
    expect(impactDecoded.formattedArgs).toBe("(720, 500)");

    const authRaw = encodeErrorResult({
      abi: KESTREL_DESK_ABI,
      errorName: "UnauthorizedAgent"
    });
    const authDecoded = decodeContractRevertError(
      new BaseError("Auth revert", {
        cause: new ContractFunctionRevertedError({
          abi: KESTREL_DESK_ABI,
          data: authRaw,
          functionName: "executeAgentTrade"
        })
      })
    );
    expect(authDecoded.errorName).toBe("UnauthorizedAgent");
    expect(authDecoded.formattedArgs).toBe("()");
  });

  it("decodes raw hex revert data from BaseError details fallback", () => {
    const raw = encodeErrorResult({
      abi: KESTREL_DESK_ABI,
      errorName: "CooldownActive",
      args: [1796100999n]
    });
    const err = new BaseError("RPC error", { details: `execution reverted: ${raw}` });
    const decoded = decodeContractRevertError(err);
    expect(decoded.errorName).toBe("CooldownActive");
    expect(decoded.formattedArgs).toBe("(1796100999)");
  });

  it("builds valid read-only viem PublicClient and fallback snapshot", () => {
    const client = createKestrelPublicClient();
    expect(client.chain?.id).toBe(133);

    const snap = buildFallbackSnapshot();
    expect(snap.source).toBe("deployment_cache");
    expect(snap.totalTrades).toBe(3);
    expect(snap.trades).toHaveLength(3);
    expect(snap.trades[0].strategyLabel).toBe("MOMENTUM_EMA");
    expect(snap.trades[1].strategyLabel).toBe("MEAN_REVERSION_ZSCORE");
    expect(snap.trades[2].strategyLabel).toBe("ARB_TWAP_SPREAD");
  });

  it("exposes valid Circle Sepolia USDC and HSK Mainnet 177 metadata", () => {
    expect(HSK_TESTNET_META.chainId).toBe(133);
    expect(HSK_MAINNET_META.chainId).toBe(177);
    expect(CIRCLE_SEPOLIA_USDC_META.chainId).toBe(11155111);
    expect(CIRCLE_SEPOLIA_USDC_META.decimals).toBe(6);
    expect(CIRCLE_SEPOLIA_USDC_META.tokenAddress).toBe(
      "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238"
    );
  });
});
