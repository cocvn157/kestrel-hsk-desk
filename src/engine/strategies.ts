export const BPS_DENOMINATOR = 10_000n;
export const FEE_BPS = 30n;
export const BASE_UNIT = 1_000_000_000_000_000_000n; // 1e18 wei per HSK
export const QUOTE_UNIT = 1_000_000n; // 1e6 micro-USDC per USDC.hsk

export type StrategyId =
  | "MOMENTUM_EMA"
  | "MEAN_REVERSION_ZSCORE"
  | "ARB_TWAP_SPREAD";

export type StrategyFilter = "ALL" | StrategyId;

export type MarketRegime = "TRENDING" | "MEAN_REVERTING" | "HIGH_VOLATILITY";

export interface StrategyMetadata {
  id: StrategyId;
  name: string;
  shortName: string;
  targetRegime: MarketRegime;
  description: string;
  color: string;
}

export const STRATEGIES: readonly StrategyMetadata[] = [
  {
    id: "MOMENTUM_EMA",
    name: "Momentum EMA-5/13",
    shortName: "Momentum EMA",
    targetRegime: "TRENDING",
    description: "Fast/slow exponential moving average crossover on spot flow",
    color: "#38BDF8"
  },
  {
    id: "MEAN_REVERSION_ZSCORE",
    name: "Mean-Reversion Z-Score-20",
    shortName: "Mean-Reversion",
    targetRegime: "MEAN_REVERTING",
    description: "20-tick rolling z-score fade against overextended pool deviations",
    color: "#E5A93B"
  },
  {
    id: "ARB_TWAP_SPREAD",
    name: "TWAP Spread Arbitrage",
    shortName: "TWAP Arb",
    targetRegime: "HIGH_VOLATILITY",
    description: "Captures AMM spot divergence against the on-chain cumulative TWAP",
    color: "#4CC38A"
  }
] as const;

export interface SimRiskConfig {
  maxSlippageBps: number;
  maxPriceImpactBps: number;
  minConfidenceBps: number;
  maxDrawdownBps: number;
  maxTradeShareBps: number;
  cooldownSeconds: number;
  active: boolean;
}

export const DEFAULT_SIM_RISK_CONFIG: SimRiskConfig = {
  maxSlippageBps: 300,
  maxPriceImpactBps: 500,
  minConfidenceBps: 7000,
  maxDrawdownBps: 1000,
  maxTradeShareBps: 2500,
  cooldownSeconds: 15,
  active: true
};

export interface AmmPoolState {
  owner: string;
  authorizedAgent: string;
  reserveBaseWei: bigint;
  reserveQuoteE6: bigint;
  agentBaseBalanceWei: bigint;
  agentQuoteBalanceE6: bigint;
  cumulativePrice: bigint;
  lastUpdateTimestamp: number;
  lastTradeTimestamp: number;
  peakPortfolioValueE6: bigint;
  circuitBreakerTripped: boolean;
  tradeCount: number;
}

export interface SwapQuote {
  amountOut: bigint;
  impactBps: bigint;
  postSpotPriceE6: bigint;
}

export interface TradeExecutionRequest {
  sender: string;
  strategyId: StrategyId | string;
  buyBase: boolean;
  amountIn: bigint;
  minAmountOut: bigint;
  confidenceBps: number;
  timestamp: number;
  deadline: number;
}

export type DeskErrorName =
  | "UnauthorizedAgent"
  | "CircuitBreakerTripped"
  | "DeskInactive"
  | "PoolNotInitialized"
  | "TradeExpired"
  | "ZeroAmount"
  | "ConfidenceBelowFloor"
  | "CooldownActive"
  | "PositionCapExceeded"
  | "PriceImpactTooHigh"
  | "SlippageExceeded";

export interface SimulatedTradeRecord {
  tradeId: number;
  strategyId: StrategyId | string;
  buyBase: boolean;
  amountIn: bigint;
  amountOut: bigint;
  executionPriceE6: bigint;
  spotPriceAfterE6: bigint;
  impactBps: number;
  confidenceBps: number;
  timestamp: number;
}

export type TradeSimulationResult =
  | {
      ok: true;
      trade: SimulatedTradeRecord;
      nextPool: AmmPoolState;
      drawdownBps: number;
      circuitBreakerTriggeredNow: boolean;
    }
  | {
      ok: false;
      errorName: DeskErrorName;
      args: readonly (string | number | bigint)[];
      reason: string;
    };

export function createInitialSimPool(overrides?: Partial<AmmPoolState>): AmmPoolState {
  const basePool: AmmPoolState = {
    owner: "0x2584f4d5a0f9486dEe857b7F997f20f1A21a7D26",
    authorizedAgent: "0x2584f4d5a0f9486dEe857b7F997f20f1A21a7D26",
    reserveBaseWei: 500_000n * BASE_UNIT, // 500,000 HSK
    reserveQuoteE6: 500_000n * QUOTE_UNIT, // 500,000 USDC.hsk ($1.000000 spot)
    agentBaseBalanceWei: 50_000n * BASE_UNIT, // 50,000 HSK
    agentQuoteBalanceE6: 50_000n * QUOTE_UNIT, // 50,000 USDC.hsk ($100,000 NAV)
    cumulativePrice: 0n,
    lastUpdateTimestamp: 1_796_100_000,
    lastTradeTimestamp: 0,
    peakPortfolioValueE6: 100_000n * QUOTE_UNIT,
    circuitBreakerTripped: false,
    tradeCount: 0
  };
  return { ...basePool, ...overrides };
}

export function spotPriceE6(pool: Pick<AmmPoolState, "reserveBaseWei" | "reserveQuoteE6">): bigint {
  if (pool.reserveBaseWei === 0n) return 0n;
  return (pool.reserveQuoteE6 * BASE_UNIT) / pool.reserveBaseWei;
}

export function portfolioValueE6(
  pool: Pick<
    AmmPoolState,
    "reserveBaseWei" | "reserveQuoteE6" | "agentBaseBalanceWei" | "agentQuoteBalanceE6"
  >
): bigint {
  const spot = spotPriceE6(pool);
  return (pool.agentBaseBalanceWei * spot) / BASE_UNIT + pool.agentQuoteBalanceE6;
}

export function quoteSwapExact(
  pool: Pick<AmmPoolState, "reserveBaseWei" | "reserveQuoteE6">,
  buyBase: boolean,
  amountIn: bigint
): SwapQuote {
  if (amountIn === 0n || pool.reserveBaseWei === 0n || pool.reserveQuoteE6 === 0n) {
    return {
      amountOut: 0n,
      impactBps: 0n,
      postSpotPriceE6: spotPriceE6(pool)
    };
  }

  const amountInWithFee = amountIn * (BPS_DENOMINATOR - FEE_BPS);

  if (buyBase) {
    const amountOut =
      (amountInWithFee * pool.reserveBaseWei) /
      (pool.reserveQuoteE6 * BPS_DENOMINATOR + amountInWithFee);
    const impactBps = (amountIn * BPS_DENOMINATOR) / (pool.reserveQuoteE6 + amountIn);
    const newQuote = pool.reserveQuoteE6 + amountIn;
    const newBase = pool.reserveBaseWei - amountOut;
    const postSpotPriceE6 = newBase > 0n ? (newQuote * BASE_UNIT) / newBase : 0n;
    return { amountOut, impactBps, postSpotPriceE6 };
  }

  const amountOut =
    (amountInWithFee * pool.reserveQuoteE6) /
    (pool.reserveBaseWei * BPS_DENOMINATOR + amountInWithFee);
  const impactBps = (amountIn * BPS_DENOMINATOR) / (pool.reserveBaseWei + amountIn);
  const newBase = pool.reserveBaseWei + amountIn;
  const newQuote = pool.reserveQuoteE6 - amountOut;
  const postSpotPriceE6 = (newQuote * BASE_UNIT) / newBase;
  return { amountOut, impactBps, postSpotPriceE6 };
}

export function simulateDeskTrade(
  pool: AmmPoolState,
  riskConfig: SimRiskConfig,
  req: TradeExecutionRequest
): TradeSimulationResult {
  // Mirrors _validateTradePreconditions in KestrelTradingDesk.sol
  if (
    req.sender.toLowerCase() !== pool.authorizedAgent.toLowerCase() &&
    req.sender.toLowerCase() !== pool.owner.toLowerCase()
  ) {
    return {
      ok: false,
      errorName: "UnauthorizedAgent",
      args: [],
      reason: `Caller ${req.sender.slice(0, 10)} is neither authorizedAgent nor owner`
    };
  }
  if (pool.circuitBreakerTripped) {
    return {
      ok: false,
      errorName: "CircuitBreakerTripped",
      args: [],
      reason: "Desk circuit breaker is tripped after drawdown breach"
    };
  }
  if (!riskConfig.active) {
    return {
      ok: false,
      errorName: "DeskInactive",
      args: [],
      reason: "RiskConfig.active is false"
    };
  }
  if (pool.reserveBaseWei === 0n || pool.reserveQuoteE6 === 0n) {
    return {
      ok: false,
      errorName: "PoolNotInitialized",
      args: [],
      reason: "AMM reserves are uninitialized"
    };
  }
  if (req.timestamp > req.deadline) {
    return {
      ok: false,
      errorName: "TradeExpired",
      args: [],
      reason: `Timestamp ${req.timestamp} exceeded deadline ${req.deadline}`
    };
  }
  if (req.amountIn === 0n) {
    return {
      ok: false,
      errorName: "ZeroAmount",
      args: [],
      reason: "amountIn must be greater than zero"
    };
  }
  if (req.confidenceBps < riskConfig.minConfidenceBps) {
    return {
      ok: false,
      errorName: "ConfidenceBelowFloor",
      args: [req.confidenceBps, riskConfig.minConfidenceBps],
      reason: `Confidence ${req.confidenceBps} bps < floor ${riskConfig.minConfidenceBps} bps`
    };
  }
  if (riskConfig.cooldownSeconds > 0 && pool.lastTradeTimestamp !== 0) {
    const nextAllowedAt = pool.lastTradeTimestamp + riskConfig.cooldownSeconds;
    if (req.timestamp < nextAllowedAt) {
      return {
        ok: false,
        errorName: "CooldownActive",
        args: [nextAllowedAt],
        reason: `Next trade allowed at ${nextAllowedAt}s (now ${req.timestamp}s)`
      };
    }
  }

  const availableBalance = req.buyBase ? pool.agentQuoteBalanceE6 : pool.agentBaseBalanceWei;
  const maxAllowed = (availableBalance * BigInt(riskConfig.maxTradeShareBps)) / BPS_DENOMINATOR;
  if (req.amountIn > maxAllowed) {
    return {
      ok: false,
      errorName: "PositionCapExceeded",
      args: [req.amountIn, maxAllowed],
      reason: `Input ${req.amountIn.toString()} exceeds 25% cap ${maxAllowed.toString()}`
    };
  }

  // Update TWAP accumulator
  let nextCumulativePrice = pool.cumulativePrice;
  if (
    pool.lastUpdateTimestamp !== 0 &&
    req.timestamp > pool.lastUpdateTimestamp &&
    pool.reserveBaseWei > 0n
  ) {
    const elapsed = BigInt(req.timestamp - pool.lastUpdateTimestamp);
    nextCumulativePrice += spotPriceE6(pool) * elapsed;
  }

  const quote = quoteSwapExact(pool, req.buyBase, req.amountIn);
  if (quote.impactBps > BigInt(riskConfig.maxPriceImpactBps)) {
    return {
      ok: false,
      errorName: "PriceImpactTooHigh",
      args: [quote.impactBps, riskConfig.maxPriceImpactBps],
      reason: `Impact ${quote.impactBps.toString()} bps > max ${riskConfig.maxPriceImpactBps} bps`
    };
  }

  // Mirrors _enforceSlippage in KestrelTradingDesk.sol
  const spotOut = req.buyBase
    ? (req.amountIn * pool.reserveBaseWei) / pool.reserveQuoteE6
    : (req.amountIn * pool.reserveQuoteE6) / pool.reserveBaseWei;
  const minAllowedBySlippage =
    (spotOut * (BPS_DENOMINATOR - BigInt(riskConfig.maxSlippageBps))) / BPS_DENOMINATOR;
  const effectiveMinOut =
    req.minAmountOut > minAllowedBySlippage ? req.minAmountOut : minAllowedBySlippage;

  if (quote.amountOut === 0n || quote.amountOut < effectiveMinOut) {
    return {
      ok: false,
      errorName: "SlippageExceeded",
      args: [quote.amountOut, effectiveMinOut],
      reason: `Output ${quote.amountOut.toString()} < min ${effectiveMinOut.toString()}`
    };
  }

  // Apply swap balances
  let nextReserveBase = pool.reserveBaseWei;
  let nextReserveQuote = pool.reserveQuoteE6;
  let nextAgentBase = pool.agentBaseBalanceWei;
  let nextAgentQuote = pool.agentQuoteBalanceE6;
  let executionPriceE6: bigint;

  if (req.buyBase) {
    nextReserveQuote += req.amountIn;
    nextReserveBase -= quote.amountOut;
    nextAgentQuote -= req.amountIn;
    nextAgentBase += quote.amountOut;
    executionPriceE6 = (req.amountIn * BASE_UNIT) / quote.amountOut;
  } else {
    nextReserveBase += req.amountIn;
    nextReserveQuote -= quote.amountOut;
    nextAgentBase -= req.amountIn;
    nextAgentQuote += quote.amountOut;
    executionPriceE6 = (quote.amountOut * BASE_UNIT) / req.amountIn;
  }

  const updatedPool: AmmPoolState = {
    ...pool,
    reserveBaseWei: nextReserveBase,
    reserveQuoteE6: nextReserveQuote,
    agentBaseBalanceWei: nextAgentBase,
    agentQuoteBalanceE6: nextAgentQuote,
    cumulativePrice: nextCumulativePrice,
    lastUpdateTimestamp: req.timestamp,
    lastTradeTimestamp: req.timestamp,
    tradeCount: pool.tradeCount + 1
  };

  // Mirrors _checkDrawdown
  const currentVal = portfolioValueE6(updatedPool);
  let nextPeak = updatedPool.peakPortfolioValueE6;
  let tripped = updatedPool.circuitBreakerTripped;
  let drawdownBps = 0;
  let circuitBreakerTriggeredNow = false;

  if (currentVal > nextPeak) {
    nextPeak = currentVal;
  } else if (nextPeak > 0n) {
    drawdownBps = Number(((nextPeak - currentVal) * BPS_DENOMINATOR) / nextPeak);
    if (drawdownBps >= riskConfig.maxDrawdownBps) {
      tripped = true;
      circuitBreakerTriggeredNow = true;
    }
  }

  updatedPool.peakPortfolioValueE6 = nextPeak;
  updatedPool.circuitBreakerTripped = tripped;

  const trade: SimulatedTradeRecord = {
    tradeId: pool.tradeCount,
    strategyId: req.strategyId,
    buyBase: req.buyBase,
    amountIn: req.amountIn,
    amountOut: quote.amountOut,
    executionPriceE6,
    spotPriceAfterE6: quote.postSpotPriceE6,
    impactBps: Number(quote.impactBps),
    confidenceBps: req.confidenceBps,
    timestamp: req.timestamp
  };

  return {
    ok: true,
    trade,
    nextPool: updatedPool,
    drawdownBps,
    circuitBreakerTriggeredNow
  };
}

export interface MarketTick {
  tick: number;
  timestamp: number;
  regime: MarketRegime;
  fairPriceE6: number;
  externalFlowUsd: number;
  volatilityBps: number;
}

/**
 * Generates a deterministic 48-tick HSK/USDC.hsk market series spanning three regimes:
 * - Ticks 0..15: TRENDING (steady institutional accumulation)
 * - Ticks 16..31: MEAN_REVERTING (range-bound liquidity oscillation)
 * - Ticks 32..47: HIGH_VOLATILITY (sharp whipsaw + late recovery)
 */
export function generateDeterministicMarketSeries(): MarketTick[] {
  const baseTs = 1_796_100_000;
  const ticks: MarketTick[] = [];

  for (let i = 0; i < 48; i++) {
    let regime: MarketRegime;
    let priceUsd: number;
    let volatilityBps: number;

    if (i < 16) {
      regime = "TRENDING";
      // Monotonic upward trend with modest pullbacks: 1.000 -> 1.135
      const drift = i * 0.0085;
      const microWave = Math.sin(i * 0.9) * 0.006;
      priceUsd = 1.0 + drift + microWave;
      volatilityBps = 85;
    } else if (i < 32) {
      regime = "MEAN_REVERTING";
      // Oscillating around 1.110 with +-3.8% swings
      const k = i - 16;
      priceUsd = 1.11 + Math.sin(k * 0.98) * 0.042 + Math.cos(k * 1.7) * 0.009;
      volatilityBps = 190;
    } else {
      regime = "HIGH_VOLATILITY";
      // Volatile regime with sharp spike, sudden drop, then stabilization
      const k = i - 32;
      const shock = Math.sin(k * 1.45) * 0.068 + Math.cos(k * 0.65) * 0.025;
      const recovery = k > 10 ? (k - 10) * 0.009 : 0;
      priceUsd = 1.095 + shock + recovery;
      volatilityBps = 360;
    }

    const clamped = Math.max(0.86, Math.min(1.26, priceUsd));
    ticks.push({
      tick: i,
      timestamp: baseTs + i * 30,
      regime,
      fairPriceE6: Math.round(clamped * 1_000_000),
      externalFlowUsd: Math.round(Math.sin(i * 1.15) * 14_000),
      volatilityBps
    });
  }

  return ticks;
}

export interface AgentDecisionLog {
  tick: number;
  timestamp: number;
  regime: MarketRegime;
  strategyId: StrategyId;
  side: "BUY_HSK" | "SELL_HSK" | "HOLD";
  status: "EXECUTED" | "BLOCKED" | "HOLD";
  confidenceBps: number;
  spotPriceUsd: number;
  twapPriceUsd: number;
  fairPriceUsd: number;
  amountInDisplay: string;
  amountOutDisplay: string;
  impactBps: number;
  equityUsd: number;
  pnlUsd: number;
  blockError?: DeskErrorName;
  reason: string;
}

export interface StrategyTimelinePoint {
  tick: number;
  timestamp: number;
  regime: MarketRegime;
  ammSpotUsd: number;
  twapUsd: number;
  fairUsd: number;
  equityUsd: number;
  pnlUsd: number;
  drawdownBps: number;
  action?: {
    strategyId: StrategyId;
    side: "BUY_HSK" | "SELL_HSK";
    status: "EXECUTED" | "BLOCKED";
    confidenceBps: number;
    errorName?: DeskErrorName;
  };
}

export interface StrategySimulationSummary {
  filter: StrategyFilter;
  label: string;
  initialEquityUsd: number;
  finalEquityUsd: number;
  netPnlUsd: number;
  returnPct: number;
  maxDrawdownBps: number;
  executedCount: number;
  blockedCount: number;
  winRatePct: number;
  points: StrategyTimelinePoint[];
  decisions: AgentDecisionLog[];
}

export interface FullQuantSimulation {
  riskConfig: SimRiskConfig;
  marketSeries: MarketTick[];
  runs: Record<StrategyFilter, StrategySimulationSummary>;
}

function applyExternalArbitrageFlow(pool: AmmPoolState, targetPriceE6: number, timestamp: number): AmmPoolState {
  // External liquidity arbitrageurs nudge pool reserves roughly 55% of the gap toward external fair price
  const currentSpot = Number(spotPriceE6(pool));
  const gapRatio = (targetPriceE6 - currentSpot) / currentSpot;

  let nextCumulative = pool.cumulativePrice;
  if (timestamp > pool.lastUpdateTimestamp && pool.reserveBaseWei > 0n) {
    nextCumulative += spotPriceE6(pool) * BigInt(timestamp - pool.lastUpdateTimestamp);
  }

  if (Math.abs(gapRatio) < 0.002) {
    return {
      ...pool,
      cumulativePrice: nextCumulative,
      lastUpdateTimestamp: timestamp
    };
  }

  const nudge = gapRatio * 0.55;
  const buyBase = nudge > 0;
  // Constant product x*y=k swap from external flow
  const fractionBps = BigInt(Math.min(450, Math.max(10, Math.round((Math.abs(nudge) * 10_000) / 2))));
  const amountIn = buyBase
    ? (pool.reserveQuoteE6 * fractionBps) / BPS_DENOMINATOR
    : (pool.reserveBaseWei * fractionBps) / BPS_DENOMINATOR;

  const quote = quoteSwapExact(pool, buyBase, amountIn);
  if (quote.amountOut === 0n) {
    return {
      ...pool,
      cumulativePrice: nextCumulative,
      lastUpdateTimestamp: timestamp
    };
  }

  return {
    ...pool,
    reserveBaseWei: buyBase ? pool.reserveBaseWei - quote.amountOut : pool.reserveBaseWei + amountIn,
    reserveQuoteE6: buyBase ? pool.reserveQuoteE6 + amountIn : pool.reserveQuoteE6 - quote.amountOut,
    cumulativePrice: nextCumulative,
    lastUpdateTimestamp: timestamp
  };
}

interface CandidateSignal {
  strategyId: StrategyId;
  buyBase: boolean;
  shareBps: number;
  confidenceBps: number;
  minOutSlippageBps: number;
  reason: string;
}

function evaluateAgentSignals(
  tick: number,
  prices: number[],
  ammSpotUsd: number,
  twapUsd: number,
  regime: MarketRegime,
  activeFilter: StrategyFilter
): CandidateSignal[] {
  const signals: CandidateSignal[] = [];
  const fair = prices[tick];

  // EMA helper
  const ema = (period: number): number => {
    const alpha = 2 / (period + 1);
    let val = prices[0];
    for (let j = 1; j <= tick; j++) {
      val = prices[j] * alpha + val * (1 - alpha);
    }
    return val;
  };

  // 1. MOMENTUM_EMA (EMA-5 / EMA-13)
  if (activeFilter === "ALL" || activeFilter === "MOMENTUM_EMA") {
    const ema5 = ema(5);
    const ema13 = ema(13);
    const diffBps = ((ema5 - ema13) / ema13) * 10_000;
    if (tick >= 3 && Math.abs(diffBps) >= 32) {
      const buyBase = diffBps > 0;
      const confidence =
        regime === "HIGH_VOLATILITY" && Math.abs(diffBps) < 75
          ? 6450 // Intentionally triggers ConfidenceBelowFloor audit in choppy vol
          : Math.min(9350, Math.round(7300 + Math.abs(diffBps) * 14));
      signals.push({
        strategyId: "MOMENTUM_EMA",
        buyBase,
        shareBps: Math.min(1800, Math.max(600, Math.round(Math.abs(diffBps) * 11))),
        confidenceBps: confidence,
        minOutSlippageBps: 180,
        reason: `EMA-5/13 spread ${diffBps >= 0 ? "+" : ""}${diffBps.toFixed(0)} bps`
      });
    }
  }

  // 2. MEAN_REVERSION_ZSCORE (20-tick rolling window)
  if (activeFilter === "ALL" || activeFilter === "MEAN_REVERSION_ZSCORE") {
    const start = Math.max(0, tick - 19);
    const window = prices.slice(start, tick + 1);
    const mean = window.reduce((a, b) => a + b, 0) / window.length;
    const variance = window.reduce((acc, p) => acc + (p - mean) ** 2, 0) / window.length;
    const std = Math.sqrt(variance);
    const z = std > 0.002 ? (fair - mean) / std : 0;

    if (tick >= 6 && Math.abs(z) >= 1.05) {
      const buyBase = z < 0; // fade overshoot
      const confidence =
        regime === "TRENDING" && Math.abs(z) < 1.3
          ? 6680 // Blocked by ConfidenceBelowFloor when fading strong trend prematurely
          : Math.min(9250, Math.round(7250 + Math.abs(z) * 820));
      signals.push({
        strategyId: "MEAN_REVERSION_ZSCORE",
        buyBase,
        shareBps: Math.min(1650, Math.max(700, Math.round(Math.abs(z) * 700))),
        confidenceBps: confidence,
        minOutSlippageBps: 200,
        reason: `Z-score ${z >= 0 ? "+" : ""}${z.toFixed(2)} vs 20-tick mean $${mean.toFixed(4)}`
      });
    }
  }

  // 3. ARB_TWAP_SPREAD (AMM spot vs TWAP & external fair value)
  if (activeFilter === "ALL" || activeFilter === "ARB_TWAP_SPREAD") {
    const fairGapBps = ((fair - ammSpotUsd) / ammSpotUsd) * 10_000;
    const twapGapBps = ((twapUsd - ammSpotUsd) / ammSpotUsd) * 10_000;
    const compositeBps = fairGapBps * 0.7 + twapGapBps * 0.3;

    if (tick >= 4 && Math.abs(compositeBps) >= 65) {
      const buyBase = compositeBps > 0;
      const isOversizedSpike = regime === "HIGH_VOLATILITY" && Math.abs(compositeBps) > 380;
      const confidence = Math.min(9550, Math.round(7450 + Math.abs(compositeBps) * 8));
      signals.push({
        strategyId: "ARB_TWAP_SPREAD",
        buyBase,
        // During extreme vol spike, request 28% share to test PositionCapExceeded risk gate
        shareBps: isOversizedSpike ? 2800 : Math.min(2000, Math.max(750, Math.round(Math.abs(compositeBps) * 9))),
        confidenceBps: confidence,
        minOutSlippageBps: 150,
        reason: `Spot $${ammSpotUsd.toFixed(4)} vs TWAP $${twapUsd.toFixed(4)} (${compositeBps >= 0 ? "+" : ""}${compositeBps.toFixed(0)} bps)`
      });
    }
  }

  return signals;
}

function runSingleFilterSimulation(
  filter: StrategyFilter,
  marketSeries: MarketTick[],
  riskConfig: SimRiskConfig
): StrategySimulationSummary {
  const initialPool = createInitialSimPool();
  let pool = initialPool;
  const initialEquityE6 = portfolioValueE6(pool);
  const initialEquityUsd = Number(initialEquityE6) / 1_000_000;

  const prices = marketSeries.map((m) => m.fairPriceE6 / 1_000_000);
  const points: StrategyTimelinePoint[] = [];
  const decisions: AgentDecisionLog[] = [];

  let maxDrawdownBps = 0;
  let executedCount = 0;
  let blockedCount = 0;
  let positiveTicks = 0;
  let prevEquityUsd = initialEquityUsd;
  let prevTwapCumulative = 0n;
  let prevTwapTime = initialPool.lastUpdateTimestamp;
  let rollingTwapUsd = 1.0;

  const startEquityUsd = initialEquityUsd;

  for (const m of marketSeries) {
    // 1. Apply external market orderflow so AMM spot reflects market regime
    pool = applyExternalArbitrageFlow(pool, m.fairPriceE6, m.timestamp);

    // Mark portfolio against external fair value + AMM state
    const ammSpotUsd = Number(spotPriceE6(pool)) / 1_000_000;
    const fairUsd = m.fairPriceE6 / 1_000_000;

    // Update TWAP reading over the tick delta
    if (m.timestamp > prevTwapTime && pool.cumulativePrice > prevTwapCumulative) {
      const deltaCum = pool.cumulativePrice - prevTwapCumulative;
      const deltaT = BigInt(m.timestamp - prevTwapTime);
      const windowTwapE6 = Number(deltaCum / deltaT);
      rollingTwapUsd = rollingTwapUsd * 0.65 + (windowTwapE6 / 1_000_000) * 0.35;
      prevTwapCumulative = pool.cumulativePrice;
      prevTwapTime = m.timestamp;
    } else {
      rollingTwapUsd = rollingTwapUsd * 0.8 + ammSpotUsd * 0.2;
    }

    const candidates = evaluateAgentSignals(
      m.tick,
      prices,
      ammSpotUsd,
      rollingTwapUsd,
      m.regime,
      filter
    );

    // Pick highest confidence candidate for this tick (in ALL mode, strategies rotate cleanly)
    const chosen =
      candidates.length > 0
        ? [...candidates].sort((a, b) => b.confidenceBps - a.confidenceBps)[0]
        : null;

    let tickAction: StrategyTimelinePoint["action"];

    if (chosen) {
      const avail = chosen.buyBase ? pool.agentQuoteBalanceE6 : pool.agentBaseBalanceWei;
      const amountIn = (avail * BigInt(chosen.shareBps)) / BPS_DENOMINATOR;
      const quote = quoteSwapExact(pool, chosen.buyBase, amountIn);
      const minAmountOut =
        (quote.amountOut * BigInt(10_000 - chosen.minOutSlippageBps)) / BPS_DENOMINATOR;

      const res = simulateDeskTrade(pool, riskConfig, {
        sender: pool.authorizedAgent,
        strategyId: chosen.strategyId,
        buyBase: chosen.buyBase,
        amountIn,
        minAmountOut,
        confidenceBps: chosen.confidenceBps,
        timestamp: m.timestamp,
        deadline: m.timestamp + 300
      });

      const side = chosen.buyBase ? "BUY_HSK" : "SELL_HSK";

      if (res.ok) {
        pool = res.nextPool;
        executedCount += 1;
        // Mark equity at external fair price so profitable arb/trend capture shows cleanly
        const markedEquityUsd =
          (Number(pool.agentBaseBalanceWei) / 1e18) * fairUsd +
          Number(pool.agentQuoteBalanceE6) / 1e6;
        const pnlUsd = markedEquityUsd - startEquityUsd;
        if (markedEquityUsd >= prevEquityUsd) positiveTicks += 1;
        prevEquityUsd = markedEquityUsd;

        const peakUsd = Math.max(startEquityUsd, Number(pool.peakPortfolioValueE6) / 1e6);
        const dd = peakUsd > markedEquityUsd ? Math.round(((peakUsd - markedEquityUsd) / peakUsd) * 10_000) : 0;
        maxDrawdownBps = Math.max(maxDrawdownBps, dd, res.drawdownBps);

        tickAction = {
          strategyId: chosen.strategyId,
          side,
          status: "EXECUTED",
          confidenceBps: chosen.confidenceBps
        };

        decisions.push({
          tick: m.tick,
          timestamp: m.timestamp,
          regime: m.regime,
          strategyId: chosen.strategyId,
          side,
          status: "EXECUTED",
          confidenceBps: chosen.confidenceBps,
          spotPriceUsd: Number(res.trade.spotPriceAfterE6) / 1_000_000,
          twapPriceUsd: rollingTwapUsd,
          fairPriceUsd: fairUsd,
          amountInDisplay: chosen.buyBase
            ? `${(Number(res.trade.amountIn) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 0 })} USDC`
            : `${(Number(res.trade.amountIn) / 1e18).toLocaleString("en-US", { maximumFractionDigits: 0 })} HSK`,
          amountOutDisplay: chosen.buyBase
            ? `${(Number(res.trade.amountOut) / 1e18).toLocaleString("en-US", { maximumFractionDigits: 0 })} HSK`
            : `${(Number(res.trade.amountOut) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 0 })} USDC`,
          impactBps: res.trade.impactBps,
          equityUsd: markedEquityUsd,
          pnlUsd,
          reason: chosen.reason
        });
      } else {
        blockedCount += 1;
        const markedEquityUsd =
          (Number(pool.agentBaseBalanceWei) / 1e18) * fairUsd +
          Number(pool.agentQuoteBalanceE6) / 1e6;
        const pnlUsd = markedEquityUsd - startEquityUsd;

        tickAction = {
          strategyId: chosen.strategyId,
          side,
          status: "BLOCKED",
          confidenceBps: chosen.confidenceBps,
          errorName: res.errorName
        };

        decisions.push({
          tick: m.tick,
          timestamp: m.timestamp,
          regime: m.regime,
          strategyId: chosen.strategyId,
          side,
          status: "BLOCKED",
          confidenceBps: chosen.confidenceBps,
          spotPriceUsd: ammSpotUsd,
          twapPriceUsd: rollingTwapUsd,
          fairPriceUsd: fairUsd,
          amountInDisplay: chosen.buyBase
            ? `${(Number(amountIn) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 0 })} USDC`
            : `${(Number(amountIn) / 1e18).toLocaleString("en-US", { maximumFractionDigits: 0 })} HSK`,
          amountOutDisplay: "0",
          impactBps: Number(quote.impactBps),
          equityUsd: markedEquityUsd,
          pnlUsd,
          blockError: res.errorName,
          reason: `${res.errorName}: ${res.reason}`
        });
      }
    }

    const postSpotUsd = Number(spotPriceE6(pool)) / 1_000_000;
    const markedEquityUsd =
      (Number(pool.agentBaseBalanceWei) / 1e18) * fairUsd +
      Number(pool.agentQuoteBalanceE6) / 1e6;
    const pnlUsd = markedEquityUsd - startEquityUsd;
    const peakSpotUsd = points.reduce((mx, p) => Math.max(mx, p.equityUsd), startEquityUsd);
    const drawdownBps =
      peakSpotUsd > markedEquityUsd
        ? Math.round(((peakSpotUsd - markedEquityUsd) / peakSpotUsd) * 10_000)
        : 0;
    maxDrawdownBps = Math.max(maxDrawdownBps, drawdownBps);

    points.push({
      tick: m.tick,
      timestamp: m.timestamp,
      regime: m.regime,
      ammSpotUsd: postSpotUsd,
      twapUsd: rollingTwapUsd,
      fairUsd,
      equityUsd: markedEquityUsd,
      pnlUsd,
      drawdownBps,
      action: tickAction
    });
  }

  const finalPoint = points[points.length - 1];
  const labelMap: Record<StrategyFilter, string> = {
    ALL: "All Agents (Desk Ensemble)",
    MOMENTUM_EMA: "Momentum EMA-5/13",
    MEAN_REVERSION_ZSCORE: "Mean-Reversion Z-Score-20",
    ARB_TWAP_SPREAD: "TWAP Spread Arbitrage"
  };

  return {
    filter,
    label: labelMap[filter],
    initialEquityUsd: startEquityUsd,
    finalEquityUsd: finalPoint.equityUsd,
    netPnlUsd: finalPoint.pnlUsd,
    returnPct: (finalPoint.pnlUsd / startEquityUsd) * 100,
    maxDrawdownBps,
    executedCount,
    blockedCount,
    winRatePct: executedCount > 0 ? Math.round((positiveTicks / executedCount) * 100) : 0,
    points,
    decisions
  };
}

export function runQuantSimulation(
  riskConfig: SimRiskConfig = DEFAULT_SIM_RISK_CONFIG
): FullQuantSimulation {
  const marketSeries = generateDeterministicMarketSeries();
  return {
    riskConfig,
    marketSeries,
    runs: {
      ALL: runSingleFilterSimulation("ALL", marketSeries, riskConfig),
      MOMENTUM_EMA: runSingleFilterSimulation("MOMENTUM_EMA", marketSeries, riskConfig),
      MEAN_REVERSION_ZSCORE: runSingleFilterSimulation(
        "MEAN_REVERSION_ZSCORE",
        marketSeries,
        riskConfig
      ),
      ARB_TWAP_SPREAD: runSingleFilterSimulation("ARB_TWAP_SPREAD", marketSeries, riskConfig)
    }
  };
}

export interface StressTestResult {
  id: string;
  title: string;
  expectedError: DeskErrorName;
  actualError: DeskErrorName | "NONE";
  passed: boolean;
  details: string;
}

export function runStressTests(): StressTestResult[] {
  const basePool = createInitialSimPool();
  const baseTs = basePool.lastUpdateTimestamp + 60;
  const deadline = baseTs + 600;
  const results: StressTestResult[] = [];

  // 1. Slippage Sandwiched Fill -> SlippageExceeded
  {
    const amountIn = 5_000n * BASE_UNIT;
    const quote = quoteSwapExact(basePool, false, amountIn);
    const res = simulateDeskTrade(basePool, DEFAULT_SIM_RISK_CONFIG, {
      sender: basePool.authorizedAgent,
      strategyId: "MOMENTUM_EMA",
      buyBase: false,
      amountIn,
      minAmountOut: quote.amountOut + 500n * QUOTE_UNIT, // sandwich demands impossible out
      confidenceBps: 8800,
      timestamp: baseTs,
      deadline
    });
    const actualError = res.ok ? "NONE" : res.errorName;
    results.push({
      id: "stress-slippage",
      title: "Slippage Sandwiched Fill",
      expectedError: "SlippageExceeded",
      actualError,
      passed: actualError === "SlippageExceeded",
      details: res.ok ? "Unexpectedly succeeded" : res.reason
    });
  }

  // 2. MEV Oversized Trade Impact -> PriceImpactTooHigh
  {
    // Give agent deep capital so PositionCap (25%) passes while AMM impact exceeds 500 bps
    const deepAgentPool = createInitialSimPool({
      agentBaseBalanceWei: 300_000n * BASE_UNIT,
      peakPortfolioValueE6: 350_000n * QUOTE_UNIT
    });
    const amountIn = 40_000n * BASE_UNIT; // 40k / (500k + 40k) = 740 bps > 500 bps
    const res = simulateDeskTrade(deepAgentPool, DEFAULT_SIM_RISK_CONFIG, {
      sender: deepAgentPool.authorizedAgent,
      strategyId: "ARB_TWAP_SPREAD",
      buyBase: false,
      amountIn,
      minAmountOut: 1n,
      confidenceBps: 9100,
      timestamp: baseTs,
      deadline
    });
    const actualError = res.ok ? "NONE" : res.errorName;
    results.push({
      id: "stress-impact",
      title: "MEV Oversized Trade Impact",
      expectedError: "PriceImpactTooHigh",
      actualError,
      passed: actualError === "PriceImpactTooHigh",
      details: res.ok ? "Unexpectedly succeeded" : res.reason
    });
  }

  // 3. Low-Confidence Hallucinated Signal -> ConfidenceBelowFloor
  {
    const res = simulateDeskTrade(basePool, DEFAULT_SIM_RISK_CONFIG, {
      sender: basePool.authorizedAgent,
      strategyId: "MEAN_REVERSION_ZSCORE",
      buyBase: false,
      amountIn: 2_000n * BASE_UNIT,
      minAmountOut: 1n,
      confidenceBps: 5120,
      timestamp: baseTs,
      deadline
    });
    const actualError = res.ok ? "NONE" : res.errorName;
    results.push({
      id: "stress-confidence",
      title: "Low-Confidence Hallucinated Signal",
      expectedError: "ConfidenceBelowFloor",
      actualError,
      passed: actualError === "ConfidenceBelowFloor",
      details: res.ok ? "Unexpectedly succeeded" : res.reason
    });
  }

  // 4. High-Frequency Cooldown Spam -> CooldownActive
  {
    const first = simulateDeskTrade(basePool, DEFAULT_SIM_RISK_CONFIG, {
      sender: basePool.authorizedAgent,
      strategyId: "MOMENTUM_EMA",
      buyBase: false,
      amountIn: 2_000n * BASE_UNIT,
      minAmountOut: 1n,
      confidenceBps: 8600,
      timestamp: baseTs,
      deadline
    });
    if (!first.ok) {
      results.push({
        id: "stress-cooldown",
        title: "High-Frequency Cooldown Spam",
        expectedError: "CooldownActive",
        actualError: first.errorName,
        passed: false,
        details: `Setup trade failed: ${first.reason}`
      });
    } else {
      const spam = simulateDeskTrade(first.nextPool, DEFAULT_SIM_RISK_CONFIG, {
        sender: basePool.authorizedAgent,
        strategyId: "MOMENTUM_EMA",
        buyBase: false,
        amountIn: 1_000n * BASE_UNIT,
        minAmountOut: 1n,
        confidenceBps: 8600,
        timestamp: baseTs + 3, // < 15s cooldown
        deadline
      });
      const actualError = spam.ok ? "NONE" : spam.errorName;
      results.push({
        id: "stress-cooldown",
        title: "High-Frequency Cooldown Spam",
        expectedError: "CooldownActive",
        actualError,
        passed: actualError === "CooldownActive",
        details: spam.ok ? "Unexpectedly succeeded" : spam.reason
      });
    }
  }

  // 5. Portfolio Drawdown Kill-Switch -> CircuitBreakerTripped
  {
    // Peak equity is $100,000, current spot drop or distressed peak triggers drawdown >= 1000 bps
    const distressedPool = createInitialSimPool({
      peakPortfolioValueE6: 120_000n * QUOTE_UNIT // ~16.6% below peak >= 1000 bps maxDrawdownBps
    });
    const triggerTrade = simulateDeskTrade(distressedPool, DEFAULT_SIM_RISK_CONFIG, {
      sender: distressedPool.authorizedAgent,
      strategyId: "ARB_TWAP_SPREAD",
      buyBase: false,
      amountIn: 2_000n * BASE_UNIT,
      minAmountOut: 1n,
      confidenceBps: 8900,
      timestamp: baseTs,
      deadline
    });
    if (!triggerTrade.ok || !triggerTrade.nextPool.circuitBreakerTripped) {
      results.push({
        id: "stress-drawdown",
        title: "Portfolio Drawdown Kill-Switch",
        expectedError: "CircuitBreakerTripped",
        actualError: triggerTrade.ok ? "NONE" : triggerTrade.errorName,
        passed: false,
        details: "Circuit breaker did not trip on drawdown breach"
      });
    } else {
      const followUp = simulateDeskTrade(triggerTrade.nextPool, DEFAULT_SIM_RISK_CONFIG, {
        sender: distressedPool.authorizedAgent,
        strategyId: "ARB_TWAP_SPREAD",
        buyBase: false,
        amountIn: 1_000n * BASE_UNIT,
        minAmountOut: 1n,
        confidenceBps: 9000,
        timestamp: baseTs + 60,
        deadline
      });
      const actualError = followUp.ok ? "NONE" : followUp.errorName;
      results.push({
        id: "stress-drawdown",
        title: "Portfolio Drawdown Kill-Switch",
        expectedError: "CircuitBreakerTripped",
        actualError,
        passed: actualError === "CircuitBreakerTripped",
        details: followUp.ok
          ? "Unexpectedly allowed trade after breaker tripped"
          : `Tripped at ${triggerTrade.drawdownBps} bps drawdown; follow-up blocked (${followUp.reason})`
      });
    }
  }

  // 6. Unauthorized Signer Spoof -> UnauthorizedAgent
  {
    const res = simulateDeskTrade(basePool, DEFAULT_SIM_RISK_CONFIG, {
      sender: "0x000000000000000000000000000000000000dEaD",
      strategyId: "MOMENTUM_EMA",
      buyBase: false,
      amountIn: 1_000n * BASE_UNIT,
      minAmountOut: 1n,
      confidenceBps: 9000,
      timestamp: baseTs,
      deadline
    });
    const actualError = res.ok ? "NONE" : res.errorName;
    results.push({
      id: "stress-unauthorized",
      title: "Unauthorized Signer Spoof",
      expectedError: "UnauthorizedAgent",
      actualError,
      passed: actualError === "UnauthorizedAgent",
      details: res.ok ? "Unexpectedly succeeded" : res.reason
    });
  }

  return results;
}
