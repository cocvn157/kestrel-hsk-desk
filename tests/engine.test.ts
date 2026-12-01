import { describe, expect, it } from "vitest";
import {
  BASE_UNIT,
  DEFAULT_SIM_RISK_CONFIG,
  QUOTE_UNIT,
  STRATEGIES,
  createInitialSimPool,
  generateDeterministicMarketSeries,
  portfolioValueE6,
  quoteSwapExact,
  runQuantSimulation,
  runStressTests,
  simulateDeskTrade,
  spotPriceE6
} from "../src/engine/strategies";
import deployment from "../src/protocol/deployment.json";

describe("Constant-product AMM math parity with KestrelTradingDesk.sol", () => {
  it("computes initial spot price and portfolio value in E6 precision", () => {
    const pool = createInitialSimPool();
    expect(spotPriceE6(pool)).toBe(1_000_000n);
    expect(portfolioValueE6(pool)).toBe(100_000_000_000n); // $100,000.000000
  });

  it("returns zero swap output when amountIn or reserves are zero", () => {
    const pool = createInitialSimPool();
    const zeroAmt = quoteSwapExact(pool, false, 0n);
    expect(zeroAmt.amountOut).toBe(0n);
    expect(zeroAmt.impactBps).toBe(0n);
    expect(zeroAmt.postSpotPriceE6).toBe(1_000_000n);

    const zeroPool = createInitialSimPool({ reserveBaseWei: 0n });
    expect(spotPriceE6(zeroPool)).toBe(0n);
    expect(quoteSwapExact(zeroPool, true, 100n).amountOut).toBe(0n);
  });

  it("preserves constant-product invariant k_after >= k_before across sell and buy swaps (30 bps fee)", () => {
    const pool = createInitialSimPool();
    const kBefore = pool.reserveBaseWei * pool.reserveQuoteE6;

    const sellAmt = 10_000n * BASE_UNIT;
    const sellRes = simulateDeskTrade(pool, DEFAULT_SIM_RISK_CONFIG, {
      sender: pool.authorizedAgent,
      strategyId: "MOMENTUM_EMA",
      buyBase: false,
      amountIn: sellAmt,
      minAmountOut: 1n,
      confidenceBps: 8500,
      timestamp: pool.lastUpdateTimestamp + 30,
      deadline: pool.lastUpdateTimestamp + 300
    });
    expect(sellRes.ok).toBe(true);
    if (!sellRes.ok) return;

    const kAfterSell =
      sellRes.nextPool.reserveBaseWei * sellRes.nextPool.reserveQuoteE6;
    expect(kAfterSell).toBeGreaterThanOrEqual(kBefore);
    expect(sellRes.trade.spotPriceAfterE6).toBeLessThan(1_000_000n);

    const buyAmt = 8_000n * QUOTE_UNIT;
    const buyRes = simulateDeskTrade(sellRes.nextPool, DEFAULT_SIM_RISK_CONFIG, {
      sender: sellRes.nextPool.authorizedAgent,
      strategyId: "MEAN_REVERSION_ZSCORE",
      buyBase: true,
      amountIn: buyAmt,
      minAmountOut: 1n,
      confidenceBps: 8200,
      timestamp: sellRes.nextPool.lastUpdateTimestamp + 30,
      deadline: sellRes.nextPool.lastUpdateTimestamp + 300
    });
    expect(buyRes.ok).toBe(true);
    if (!buyRes.ok) return;

    const kAfterBuy =
      buyRes.nextPool.reserveBaseWei * buyRes.nextPool.reserveQuoteE6;
    expect(kAfterBuy).toBeGreaterThanOrEqual(kAfterSell);
    expect(buyRes.trade.spotPriceAfterE6).toBeGreaterThan(sellRes.trade.spotPriceAfterE6);
  });

  it("matches exact live on-chain Trade #0, #1, #2 and post-withdraw vault metrics in deployment.json", () => {
    // Reconstruct exact on-chain initial reserves after depositLiquidity(0.0025 HSK) + depositTradingCapital(0.001 HSK)
    let onChainSimPool = createInitialSimPool({
      owner: deployment.deployer,
      authorizedAgent: deployment.authorizedAgent,
      reserveBaseWei: 2_500_000_000_000_000n,
      reserveQuoteE6: 2_500n,
      agentBaseBalanceWei: 1_000_000_000_000_000n,
      agentQuoteBalanceE6: 0n,
      peakPortfolioValueE6: 1_000n
    });

    const onChainRisk = {
      ...deployment.initialRiskConfig,
      cooldownSeconds: 0
    };

    for (const live of deployment.liveTrades) {
      const res = simulateDeskTrade(onChainSimPool, onChainRisk, {
        sender: deployment.authorizedAgent,
        strategyId: live.strategyLabel,
        buyBase: live.buyBase,
        amountIn: BigInt(live.amountIn),
        minAmountOut: 1n,
        confidenceBps: live.confidenceBps,
        timestamp: live.timestamp,
        deadline: live.timestamp + 900
      });

      expect(res.ok).toBe(true);
      if (!res.ok) return;

      expect(res.trade.amountOut.toString()).toBe(live.amountOut);
      expect(res.trade.executionPriceE6.toString()).toBe(live.executionPriceE6);
      expect(res.trade.spotPriceAfterE6.toString()).toBe(live.spotPriceAfterE6);
      expect(res.trade.impactBps).toBe(live.impactBps);

      onChainSimPool = res.nextPool;
    }

    expect(onChainSimPool.reserveBaseWei.toString()).toBe(
      deployment.vaultMetricsAfter.reserveBaseWei
    );
    expect(onChainSimPool.reserveQuoteE6.toString()).toBe(
      deployment.vaultMetricsAfter.reserveQuoteE6
    );
    // Deployment script also executed withdrawCapital(0.00065 HSK) after Trade #2
    const afterWithdrawBase = onChainSimPool.agentBaseBalanceWei - 650_000_000_000_000n;
    expect(afterWithdrawBase.toString()).toBe(
      deployment.vaultMetricsAfter.agentBaseBalanceWei
    );
    expect(onChainSimPool.agentQuoteBalanceE6.toString()).toBe(
      deployment.vaultMetricsAfter.agentQuoteBalanceE6
    );
  });

  it("accumulates TWAP cumulativePrice proportionally to elapsed seconds", () => {
    const pool = createInitialSimPool();
    const t1 = pool.lastUpdateTimestamp + 60;
    const res = simulateDeskTrade(pool, DEFAULT_SIM_RISK_CONFIG, {
      sender: pool.authorizedAgent,
      strategyId: "ARB_TWAP_SPREAD",
      buyBase: false,
      amountIn: 1_000n * BASE_UNIT,
      minAmountOut: 1n,
      confidenceBps: 8500,
      timestamp: t1,
      deadline: t1 + 100
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.nextPool.cumulativePrice).toBe(1_000_000n * 60n);
  });

  it("allows owner address as valid caller alongside authorizedAgent", () => {
    const pool = createInitialSimPool({
      authorizedAgent: "0x1111111111111111111111111111111111111111"
    });
    const res = simulateDeskTrade(pool, DEFAULT_SIM_RISK_CONFIG, {
      sender: pool.owner,
      strategyId: "MOMENTUM_EMA",
      buyBase: false,
      amountIn: 1_000n * BASE_UNIT,
      minAmountOut: 1n,
      confidenceBps: 8200,
      timestamp: pool.lastUpdateTimestamp + 30,
      deadline: pool.lastUpdateTimestamp + 300
    });
    expect(res.ok).toBe(true);
  });
});

describe("On-chain risk precondition guards", () => {
  it("blocks expired trade deadlines with TradeExpired", () => {
    const pool = createInitialSimPool();
    const ts = pool.lastUpdateTimestamp + 500;
    const res = simulateDeskTrade(pool, DEFAULT_SIM_RISK_CONFIG, {
      sender: pool.authorizedAgent,
      strategyId: "MOMENTUM_EMA",
      buyBase: false,
      amountIn: 1_000n * BASE_UNIT,
      minAmountOut: 1n,
      confidenceBps: 8500,
      timestamp: ts,
      deadline: ts - 1
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errorName).toBe("TradeExpired");
  });

  it("blocks zero-amount trades with ZeroAmount", () => {
    const pool = createInitialSimPool();
    const res = simulateDeskTrade(pool, DEFAULT_SIM_RISK_CONFIG, {
      sender: pool.authorizedAgent,
      strategyId: "MOMENTUM_EMA",
      buyBase: false,
      amountIn: 0n,
      minAmountOut: 1n,
      confidenceBps: 8500,
      timestamp: pool.lastUpdateTimestamp + 30,
      deadline: pool.lastUpdateTimestamp + 300
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errorName).toBe("ZeroAmount");
  });

  it("blocks trades exceeding 25% balance share with PositionCapExceeded", () => {
    const pool = createInitialSimPool();
    const res = simulateDeskTrade(pool, DEFAULT_SIM_RISK_CONFIG, {
      sender: pool.authorizedAgent,
      strategyId: "MOMENTUM_EMA",
      buyBase: false,
      amountIn: 20_000n * BASE_UNIT,
      minAmountOut: 1n,
      confidenceBps: 8500,
      timestamp: pool.lastUpdateTimestamp + 30,
      deadline: pool.lastUpdateTimestamp + 300
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errorName).toBe("PositionCapExceeded");
  });

  it("blocks inactive desk with DeskInactive", () => {
    const pool = createInitialSimPool();
    const res = simulateDeskTrade(
      pool,
      { ...DEFAULT_SIM_RISK_CONFIG, active: false },
      {
        sender: pool.authorizedAgent,
        strategyId: "MOMENTUM_EMA",
        buyBase: false,
        amountIn: 1_000n * BASE_UNIT,
        minAmountOut: 1n,
        confidenceBps: 8500,
        timestamp: pool.lastUpdateTimestamp + 30,
        deadline: pool.lastUpdateTimestamp + 300
      }
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errorName).toBe("DeskInactive");
  });

  it("blocks uninitialized pool with PoolNotInitialized", () => {
    const emptyPool = createInitialSimPool({ reserveBaseWei: 0n });
    const res = simulateDeskTrade(emptyPool, DEFAULT_SIM_RISK_CONFIG, {
      sender: emptyPool.authorizedAgent,
      strategyId: "MOMENTUM_EMA",
      buyBase: false,
      amountIn: 1_000n * BASE_UNIT,
      minAmountOut: 1n,
      confidenceBps: 8500,
      timestamp: emptyPool.lastUpdateTimestamp + 30,
      deadline: emptyPool.lastUpdateTimestamp + 300
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errorName).toBe("PoolNotInitialized");
  });

  it("enforces maxSlippageBps floor even when caller passes minAmountOut = 1", () => {
    const pool = createInitialSimPool();
    const strictSlippageRisk = { ...DEFAULT_SIM_RISK_CONFIG, maxSlippageBps: 10 }; // 0.1%
    const res = simulateDeskTrade(pool, strictSlippageRisk, {
      sender: pool.authorizedAgent,
      strategyId: "ARB_TWAP_SPREAD",
      buyBase: false,
      amountIn: 5_000n * BASE_UNIT, // ~1% impact + 0.3% fee > 0.1% slippage
      minAmountOut: 1n,
      confidenceBps: 9000,
      timestamp: pool.lastUpdateTimestamp + 30,
      deadline: pool.lastUpdateTimestamp + 300
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errorName).toBe("SlippageExceeded");
  });
});

describe("Deterministic multi-regime quant strategies", () => {
  it("generates deterministic 48-tick market series covering all 3 regimes", () => {
    const s1 = generateDeterministicMarketSeries();
    const s2 = generateDeterministicMarketSeries();
    expect(s1).toEqual(s2);
    expect(s1).toHaveLength(48);

    const regimes = new Set(s1.map((t) => t.regime));
    expect(regimes).toEqual(new Set(["TRENDING", "MEAN_REVERTING", "HIGH_VOLATILITY"]));
    expect(s1[0].regime).toBe("TRENDING");
    expect(s1[16].regime).toBe("MEAN_REVERTING");
    expect(s1[32].regime).toBe("HIGH_VOLATILITY");
  });

  it("simulates MOMENTUM_EMA strategy across 48 ticks", () => {
    const sim = runQuantSimulation();
    const run = sim.runs.MOMENTUM_EMA;
    expect(STRATEGIES).toHaveLength(3);
    expect(run.points).toHaveLength(48);
    expect(run.executedCount).toBeGreaterThan(0);
    expect(run.decisions.every((d) => d.strategyId === "MOMENTUM_EMA")).toBe(true);
  });

  it("simulates MEAN_REVERSION_ZSCORE strategy across 48 ticks", () => {
    const sim = runQuantSimulation();
    const run = sim.runs.MEAN_REVERSION_ZSCORE;
    expect(run.points).toHaveLength(48);
    expect(run.executedCount).toBeGreaterThan(0);
    expect(run.decisions.every((d) => d.strategyId === "MEAN_REVERSION_ZSCORE")).toBe(true);
  });

  it("simulates ARB_TWAP_SPREAD strategy across 48 ticks", () => {
    const sim = runQuantSimulation();
    const run = sim.runs.ARB_TWAP_SPREAD;
    expect(run.points).toHaveLength(48);
    expect(run.executedCount).toBeGreaterThan(0);
    expect(run.decisions.every((d) => d.strategyId === "ARB_TWAP_SPREAD")).toBe(true);
  });

  it("combines strategies in ALL ensemble mode with both executed fills and blocked audits", () => {
    const sim = runQuantSimulation();
    const run = sim.runs.ALL;
    expect(run.points).toHaveLength(48);
    expect(run.initialEquityUsd).toBe(100_000);
    expect(run.executedCount).toBeGreaterThan(0);
    expect(run.blockedCount).toBeGreaterThan(0);
    expect(Number.isFinite(run.finalEquityUsd)).toBe(true);
  });
});

describe("6 Adversarial risk stress tests", () => {
  const results = runStressTests();

  it("Stress Test 1: catches Slippage Sandwiched Fill with SlippageExceeded", () => {
    const item = results.find((r) => r.id === "stress-slippage");
    expect(item?.passed).toBe(true);
    expect(item?.actualError).toBe("SlippageExceeded");
  });

  it("Stress Test 2: catches MEV Oversized Trade Impact with PriceImpactTooHigh", () => {
    const item = results.find((r) => r.id === "stress-impact");
    expect(item?.passed).toBe(true);
    expect(item?.actualError).toBe("PriceImpactTooHigh");
  });

  it("Stress Test 3: catches Low-Confidence Hallucinated Signal with ConfidenceBelowFloor", () => {
    const item = results.find((r) => r.id === "stress-confidence");
    expect(item?.passed).toBe(true);
    expect(item?.actualError).toBe("ConfidenceBelowFloor");
  });

  it("Stress Test 4: catches High-Frequency Cooldown Spam with CooldownActive", () => {
    const item = results.find((r) => r.id === "stress-cooldown");
    expect(item?.passed).toBe(true);
    expect(item?.actualError).toBe("CooldownActive");
  });

  it("Stress Test 5: trips Portfolio Drawdown Kill-Switch and blocks with CircuitBreakerTripped", () => {
    const item = results.find((r) => r.id === "stress-drawdown");
    expect(item?.passed).toBe(true);
    expect(item?.actualError).toBe("CircuitBreakerTripped");
  });

  it("Stress Test 6: blocks Unauthorized Signer Spoof with UnauthorizedAgent", () => {
    const item = results.find((r) => r.id === "stress-unauthorized");
    expect(item?.passed).toBe(true);
    expect(item?.actualError).toBe("UnauthorizedAgent");
  });
});
