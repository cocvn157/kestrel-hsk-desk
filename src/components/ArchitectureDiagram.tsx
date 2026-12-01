import React from "react";

export const ArchitectureDiagram: React.FC = () => {
  return (
    <section className="panel" aria-label="Execution pipeline architecture">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Autonomous execution pipeline</h2>
          <p className="panel-subtitle">
            Deterministic signal generation bounded by on-chain Solidity risk invariants before pool settlement
          </p>
        </div>
        <span className="keycap">HSK Testnet 133 → Mainnet 177</span>
      </div>

      <div className="chart-surface" style={{ padding: 16 }}>
        <svg
          viewBox="0 0 960 176"
          style={{ width: "100%", height: "auto", display: "block" }}
          role="img"
          aria-label="Architecture flow from market feed to quant agents, risk gate, and KestrelTradingDesk smart contract"
        >
          {/* Connector lines */}
          <line x1="212" y1="88" x2="256" y2="88" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
          <polygon points="256,88 249,84 249,92" fill="rgba(255,255,255,0.35)" />

          <line x1="468" y1="88" x2="512" y2="88" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
          <polygon points="512,88 505,84 505,92" fill="rgba(255,255,255,0.35)" />

          <line x1="724" y1="88" x2="768" y2="88" stroke="#38BDF8" strokeWidth="1.5" />
          <polygon points="768,88 761,84 761,92" fill="#38BDF8" />

          {/* Node 1: Market Feed */}
          <rect x="12" y="24" width="200" height="128" rx="12" fill="#12161C" stroke="rgba(255,255,255,0.10)" />
          <text x="28" y="50" fill="#9CA3AF" fontSize="12" fontFamily="Inter, sans-serif">
            1. Market feed
          </text>
          <text x="28" y="76" fill="#F3F4F6" fontSize="14" fontWeight="500" fontFamily="Inter, sans-serif">
            HSK / USDC.hsk
          </text>
          <text x="28" y="102" fill="#6B7280" fontSize="11" fontFamily="JetBrains Mono, monospace">
            48 ticks · 3 regimes
          </text>
          <text x="28" y="122" fill="#6B7280" fontSize="11" fontFamily="JetBrains Mono, monospace">
            Spot + TWAP accumulator
          </text>

          {/* Node 2: Quant Agents */}
          <rect x="256" y="24" width="212" height="128" rx="12" fill="#12161C" stroke="rgba(255,255,255,0.10)" />
          <text x="272" y="50" fill="#9CA3AF" fontSize="12" fontFamily="Inter, sans-serif">
            2. Quant agents
          </text>
          <text x="272" y="76" fill="#38BDF8" fontSize="13" fontWeight="500" fontFamily="JetBrains Mono, monospace">
            MOMENTUM_EMA
          </text>
          <text x="272" y="98" fill="#E5A93B" fontSize="13" fontWeight="500" fontFamily="JetBrains Mono, monospace">
            MEAN_REVERSION_ZSCORE
          </text>
          <text x="272" y="120" fill="#4CC38A" fontSize="13" fontWeight="500" fontFamily="JetBrains Mono, monospace">
            ARB_TWAP_SPREAD
          </text>

          {/* Node 3: On-Chain Risk Gate */}
          <rect x="512" y="24" width="212" height="128" rx="12" fill="#181E27" stroke="rgba(255,255,255,0.14)" />
          <text x="528" y="50" fill="#9CA3AF" fontSize="12" fontFamily="Inter, sans-serif">
            3. On-chain risk gate
          </text>
          <text x="528" y="76" fill="#F3F4F6" fontSize="13" fontWeight="500" fontFamily="Inter, sans-serif">
            6 EVM safety checks
          </text>
          <text x="528" y="102" fill="#9CA3AF" fontSize="11" fontFamily="JetBrains Mono, monospace">
            Auth · Confidence · Cooldown
          </text>
          <text x="528" y="122" fill="#9CA3AF" fontSize="11" fontFamily="JetBrains Mono, monospace">
            Cap · Impact · Slippage
          </text>

          {/* Node 4: KestrelTradingDesk.sol AMM */}
          <rect x="768" y="24" width="180" height="128" rx="12" fill="#12161C" stroke="rgba(56,189,248,0.40)" />
          <text x="784" y="50" fill="#38BDF8" fontSize="12" fontFamily="Inter, sans-serif">
            4. Settlement AMM
          </text>
          <text x="784" y="76" fill="#F3F4F6" fontSize="13" fontWeight="500" fontFamily="JetBrains Mono, monospace">
            KestrelTradingDesk
          </text>
          <text x="784" y="102" fill="#10B981" fontSize="11" fontFamily="JetBrains Mono, monospace">
            x * y = k · 30 bps fee
          </text>
          <text x="784" y="122" fill="#6B7280" fontSize="11" fontFamily="JetBrains Mono, monospace">
            Drawdown kill-switch
          </text>
        </svg>
      </div>
    </section>
  );
};
