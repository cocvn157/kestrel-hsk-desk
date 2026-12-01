import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, CheckCircle2, ExternalLink, GitBranch, ShieldCheck } from "lucide-react";
import {
  STRATEGIES,
  runQuantSimulation,
  runStressTests,
  type StrategyFilter
} from "./engine/strategies";
import {
  HSK_TESTNET_META,
  buildFallbackSnapshot,
  fetchOnChainSnapshot,
  runRevertProver,
  type OnChainSnapshot,
  type RevertProverId,
  type RevertProverOutcome
} from "./protocol/onChainVerifier";
import { EquitySignalChart } from "./components/EquitySignalChart";
import { DecisionLedger } from "./components/DecisionLedger";
import { OnChainVerifierSection } from "./components/OnChainVerifierSection";
import { ArchitectureDiagram } from "./components/ArchitectureDiagram";

function formatUsd(val: number): string {
  return val.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export const App: React.FC = () => {
  const simulation = useMemo(() => runQuantSimulation(), []);
  const stressResults = useMemo(() => runStressTests(), []);

  const [filter, setFilter] = useState<StrategyFilter>("ALL");
  const [activeTick, setActiveTick] = useState<number>(47);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [snapshot, setSnapshot] = useState<OnChainSnapshot>(() => buildFallbackSnapshot());
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [proverOutcomes, setProverOutcomes] = useState<
    Partial<Record<RevertProverId, RevertProverOutcome>>
  >({});
  const [activeProverId, setActiveProverId] = useState<RevertProverId | null>(null);
  const [runningProverId, setRunningProverId] = useState<RevertProverId | null>(null);

  const refreshOnChain = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const live = await fetchOnChainSnapshot();
      setSnapshot(live);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSnapshot((prev) => ({
        ...prev,
        source: "deployment_cache",
        errorMessage: msg
      }));
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refreshOnChain();
  }, [refreshOnChain]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveTick((prev) => {
        if (prev >= 47) {
          setIsPlaying(false);
          return 47;
        }
        return prev + 1;
      });
    }, 240);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const handleTogglePlay = () => {
    if (!isPlaying && activeTick >= 47) {
      setActiveTick(0);
    }
    setIsPlaying((prev) => !prev);
  };

  const handleResetPlayback = () => {
    setIsPlaying(false);
    setActiveTick(0);
  };

  const handleFilterChange = (next: StrategyFilter) => {
    setFilter(next);
  };

  const handleRunProver = async (probeId: RevertProverId) => {
    setRunningProverId(probeId);
    setActiveProverId(probeId);
    try {
      const outcome = await runRevertProver(probeId);
      setProverOutcomes((prev) => ({ ...prev, [probeId]: outcome }));
    } finally {
      setRunningProverId(null);
    }
  };

  const activeRun = simulation.runs[filter];
  const liveSpotUsd = Number(snapshot.spotPriceE6) / 1_000_000;
  const stressPassedCount = stressResults.filter((s) => s.passed).length;

  return (
    <div className="desk-shell">
      {/* Quiet Top Bar */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <div className="brand-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path
                  d="M3 12L7.5 3.5L10.5 8.5L13 5"
                  stroke="#38BDF8"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="13" cy="5" r="1.5" fill="#F3F4F6" />
              </svg>
            </div>
            <span className="brand-title">Kestrel Desk</span>
            <span className="brand-divider" />
            <div className="status-signature mono">
              <span
                className={`status-dot ${
                  snapshot.source === "live_rpc" ? "status-dot--live" : "status-dot--cached"
                }`}
              />
              <span>
                HSK Testnet 133 · Block #{snapshot.blockNumber.toString()}
              </span>
            </div>
          </div>

          <nav className="topbar-actions" aria-label="External links">
            <a
              href={HSK_TESTNET_META.contractExplorerUrl}
              target="_blank"
              rel="noreferrer"
              className="nav-link"
            >
              <span className="icon-box">
                <ExternalLink size={16} strokeWidth={1.5} />
              </span>
              <span>Blockscout</span>
            </a>
            <a
              href="https://github.com/cocvn157/kestrel-hsk-desk"
              target="_blank"
              rel="noreferrer"
              className="nav-link"
            >
              <span className="icon-box">
                <GitBranch size={16} strokeWidth={1.5} />
              </span>
              <span>GitHub</span>
            </a>
          </nav>
        </div>
      </header>

      <main className="main-container">
        {/* Header Context */}
        <div className="context-row">
          <div>
            <h1 className="page-heading">Autonomous risk-bounded trading desk</h1>
            <p className="page-subhead">
              Multi-agent execution over a constant-product HSK / USDC.hsk AMM with on-chain drawdown circuit breakers
            </p>
          </div>
          <div className="context-meta">
            <span className="keycap">
              <span className="icon-box">
                <Activity size={14} strokeWidth={1.5} />
              </span>
              <span>Verified Solidity 0.8.39</span>
            </span>
          </div>
        </div>

        {/* 4-Metric Strip (Pure clean numbers) */}
        <section className="metrics-strip" aria-label="Desk summary metrics">
          <div className="metric-card">
            <span className="metric-label">AMM spot price</span>
            <span className="metric-value">${liveSpotUsd.toFixed(6)}</span>
            <span className="metric-delta">HSK / USDC.hsk · 30 bps pool fee</span>
          </div>

          <div className="metric-card">
            <span className="metric-label">Live on-chain trades</span>
            <span className="metric-value">{snapshot.totalTrades}</span>
            <span className="metric-delta">Settled on HashKey Chain Testnet 133</span>
          </div>

          <div className="metric-card">
            <span className="metric-label">Simulated net PnL</span>
            <span
              className={`metric-value ${
                activeRun.netPnlUsd >= 0 ? "text-positive" : "text-negative"
              }`}
            >
              {activeRun.netPnlUsd >= 0 ? "+" : ""}
              {formatUsd(activeRun.netPnlUsd)}
            </span>
            <span className="metric-delta">
              {activeRun.returnPct >= 0 ? "+" : ""}
              {activeRun.returnPct.toFixed(2)}% vs $100,000 initial NAV ({activeRun.label})
            </span>
          </div>

          <div className="metric-card">
            <span className="metric-label">Circuit breaker status</span>
            <span
              className={`metric-value ${
                snapshot.metrics.circuitBreakerTripped ? "text-negative" : "text-positive"
              }`}
            >
              {snapshot.metrics.circuitBreakerTripped ? "Tripped" : "Armed"}
            </span>
            <span className="metric-delta">
              {snapshot.riskConfig.maxDrawdownBps} bps drawdown ceiling · {stressPassedCount}/6 stress gates proved
            </span>
          </div>
        </section>

        {/* Crafted Moment 1: Asymmetric Chart + Decision Ledger */}
        <div className="primary-split">
          <EquitySignalChart
            summary={activeRun}
            filter={filter}
            onFilterChange={handleFilterChange}
            activeTick={activeTick}
            onTickChange={(t) => {
              setIsPlaying(false);
              setActiveTick(t);
            }}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            onResetPlayback={handleResetPlayback}
          />

          <DecisionLedger
            decisions={activeRun.decisions}
            activeTick={activeTick}
            onSelectTick={(t) => {
              setIsPlaying(false);
              setActiveTick(t);
            }}
            executedCount={activeRun.executedCount}
            blockedCount={activeRun.blockedCount}
          />
        </div>

        {/* Secondary Split: Strategy Comparison + 6 Adversarial Risk Stress Tests */}
        <div className="secondary-split">
          <section className="panel" aria-label="Strategy regime comparison">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Strategy performance by model</h2>
                <p className="panel-subtitle">
                  Isolated 48-tick simulations across trending, mean-reverting, and volatile regimes
                </p>
              </div>
              <span className="keycap">$100,000 base capital</span>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Strategy</th>
                    <th className="num">Net PnL</th>
                    <th className="num">Return</th>
                    <th className="num">Max DD</th>
                    <th className="num">Fills / Blocked</th>
                  </tr>
                </thead>
                <tbody>
                  {(["ALL", ...STRATEGIES.map((s) => s.id)] as StrategyFilter[]).map((key) => {
                    const row = simulation.runs[key];
                    const isSelected = filter === key;
                    return (
                      <tr
                        key={key}
                        onClick={() => handleFilterChange(key)}
                        style={{
                          cursor: "pointer",
                          backgroundColor: isSelected ? "rgba(56, 189, 248, 0.06)" : "transparent"
                        }}
                      >
                        <td style={{ color: "var(--text-primary)", fontWeight: isSelected ? 500 : 400 }}>
                          {row.label}
                        </td>
                        <td className={`num ${row.netPnlUsd >= 0 ? "text-positive" : "text-negative"}`}>
                          {row.netPnlUsd >= 0 ? "+" : ""}
                          {formatUsd(row.netPnlUsd)}
                        </td>
                        <td className="num">
                          {row.returnPct >= 0 ? "+" : ""}
                          {row.returnPct.toFixed(2)}%
                        </td>
                        <td className="num">{row.maxDrawdownBps} bps</td>
                        <td className="num">
                          {row.executedCount} / {row.blockedCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel" aria-label="Adversarial risk stress tests">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Adversarial risk stress tests</h2>
                <p className="panel-subtitle">
                  Six fault scenarios verified against exact Solidity risk gate logic
                </p>
              </div>
              <span className="keycap">
                <span className="icon-box">
                  <ShieldCheck size={14} strokeWidth={1.5} color="#10B981" />
                </span>
                <span>
                  {stressPassedCount}/{stressResults.length} passed
                </span>
              </span>
            </div>

            <div className="stress-list">
              {stressResults.map((item) => (
                <div key={item.id} className="stress-row">
                  <div style={{ minWidth: 0 }}>
                    <div className="stress-title">{item.title}</div>
                    <div className="stress-detail">{item.details}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                    <span className="mono" style={{ fontSize: 12, color: item.passed ? "var(--positive)" : "var(--negative)" }}>
                      {item.actualError}
                    </span>
                    <span className="icon-box">
                      <CheckCircle2
                        size={16}
                        strokeWidth={1.5}
                        color={item.passed ? "#10B981" : "#EF4444"}
                      />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Crafted Moment 2: Live On-Chain Verifier & Circuit-Breaker Prover */}
        <OnChainVerifierSection
          snapshot={snapshot}
          isRefreshing={isRefreshing}
          onRefresh={() => void refreshOnChain()}
          proverOutcomes={proverOutcomes}
          activeProverId={activeProverId}
          runningProverId={runningProverId}
          onRunProver={(id) => void handleRunProver(id)}
        />

        {/* Architecture Diagram */}
        <ArchitectureDiagram />
      </main>

      <footer className="footer-bar">
        <span>Kestrel Desk · HSK Chain Horizon Hackathon</span>
        <span className="mono">
          Contract {HSK_TESTNET_META.contractAddress} · Chain ID 133
        </span>
      </footer>
    </div>
  );
};

export default App;
