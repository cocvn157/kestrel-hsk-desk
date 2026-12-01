import React from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import type {
  MarketRegime,
  StrategyFilter,
  StrategySimulationSummary
} from "../engine/strategies";

interface EquitySignalChartProps {
  summary: StrategySimulationSummary;
  filter: StrategyFilter;
  onFilterChange: (next: StrategyFilter) => void;
  activeTick: number;
  onTickChange: (tick: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onResetPlayback: () => void;
}

const FILTER_OPTIONS: ReadonlyArray<{ id: StrategyFilter; label: string }> = [
  { id: "ALL", label: "All agents" },
  { id: "MOMENTUM_EMA", label: "Momentum EMA" },
  { id: "MEAN_REVERSION_ZSCORE", label: "Mean-reversion" },
  { id: "ARB_TWAP_SPREAD", label: "TWAP arb" }
];

const REGIME_LABELS: Record<MarketRegime, string> = {
  TRENDING: "Trending",
  MEAN_REVERTING: "Mean-reverting",
  HIGH_VOLATILITY: "High volatility"
};

function formatUsd(val: number): string {
  return val.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export const EquitySignalChart: React.FC<EquitySignalChartProps> = ({
  summary,
  filter,
  onFilterChange,
  activeTick,
  onTickChange,
  isPlaying,
  onTogglePlay,
  onResetPlayback
}) => {
  const points = summary.points;
  const visiblePoints = points.slice(0, activeTick + 1);
  const currentPoint = points[Math.min(activeTick, points.length - 1)];

  // SVG coordinate space
  const width = 820;
  const topPlotY = 20;
  const topPlotH = 164; // Portfolio Equity panel
  const gapY = 28;
  const botPlotY = topPlotY + topPlotH + gapY;
  const botPlotH = 104; // AMM Spot vs TWAP panel
  const totalHeight = botPlotY + botPlotH + 34;
  const padL = 62;
  const padR = 16;
  const plotW = width - padL - padR;

  const xForTick = (t: number): number =>
    padL + (t / Math.max(1, points.length - 1)) * plotW;

  // Equity Y bounds across full run so axis stays steady during scrubbing
  const equities = points.map((p) => p.equityUsd);
  const eqMinRaw = Math.min(...equities, summary.initialEquityUsd);
  const eqMaxRaw = Math.max(...equities, summary.initialEquityUsd);
  const eqPad = Math.max(180, (eqMaxRaw - eqMinRaw) * 0.16);
  const eqMin = eqMinRaw - eqPad;
  const eqMax = eqMaxRaw + eqPad;
  const yForEquity = (v: number): number =>
    topPlotY + topPlotH - ((v - eqMin) / Math.max(1, eqMax - eqMin)) * topPlotH;

  // Price Y bounds across full run
  const pricesAll = points.flatMap((p) => [p.ammSpotUsd, p.twapUsd]);
  const pMinRaw = Math.min(...pricesAll);
  const pMaxRaw = Math.max(...pricesAll);
  const pPad = Math.max(0.015, (pMaxRaw - pMinRaw) * 0.14);
  const pMin = pMinRaw - pPad;
  const pMax = pMaxRaw + pPad;
  const yForPrice = (v: number): number =>
    botPlotY + botPlotH - ((v - pMin) / Math.max(0.001, pMax - pMin)) * botPlotH;

  const equityPath = visiblePoints
    .map((p, idx) => `${idx === 0 ? "M" : "L"}${xForTick(p.tick).toFixed(1)},${yForEquity(p.equityUsd).toFixed(1)}`)
    .join(" ");

  const equityAreaPath =
    visiblePoints.length > 1
      ? `${equityPath} L${xForTick(visiblePoints[visiblePoints.length - 1].tick).toFixed(1)},${(topPlotY + topPlotH).toFixed(1)} L${xForTick(0).toFixed(1)},${(topPlotY + topPlotH).toFixed(1)} Z`
      : "";

  const spotPath = visiblePoints
    .map((p, idx) => `${idx === 0 ? "M" : "L"}${xForTick(p.tick).toFixed(1)},${yForPrice(p.ammSpotUsd).toFixed(1)}`)
    .join(" ");

  const twapPath = visiblePoints
    .map((p, idx) => `${idx === 0 ? "M" : "L"}${xForTick(p.tick).toFixed(1)},${yForPrice(p.twapUsd).toFixed(1)}`)
    .join(" ");

  const eqGridTicks = [0, 0.5, 1].map((r) => eqMin + (eqMax - eqMin) * r);
  const priceGridTicks = [0, 0.5, 1].map((r) => pMin + (pMax - pMin) * r);

  const cursorX = xForTick(currentPoint.tick);
  const cursorEqY = yForEquity(currentPoint.equityUsd);
  const cursorSpotY = yForPrice(currentPoint.ammSpotUsd);

  return (
    <section className="panel" aria-label="Equity curve and AMM signal chart">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Portfolio equity and pool signals</h2>
          <p className="panel-subtitle">
            Constant-product x * y = k simulator matched to KestrelTradingDesk.sol (30 bps fee)
          </p>
        </div>

        <div className="segmented-group" role="tablist" aria-label="Agent strategy filter">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={filter === opt.id}
              className={`seg-btn ${filter === opt.id ? "seg-btn--active" : ""}`}
              onClick={() => onFilterChange(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="scrubber-bar">
        <button
          type="button"
          className="btn-control"
          onClick={onTogglePlay}
          aria-label={isPlaying ? "Pause playback" : "Play simulation"}
        >
          <span className="icon-box">
            {isPlaying ? <Pause size={16} strokeWidth={1.5} /> : <Play size={16} strokeWidth={1.5} />}
          </span>
          <span>{isPlaying ? "Pause" : "Step play"}</span>
        </button>

        <button
          type="button"
          className="btn-control"
          onClick={onResetPlayback}
          aria-label="Reset tick scrubber to start"
        >
          <span className="icon-box">
            <RotateCcw size={16} strokeWidth={1.5} />
          </span>
        </button>

        <input
          type="range"
          min={0}
          max={points.length - 1}
          value={activeTick}
          onChange={(e) => onTickChange(Number(e.target.value))}
          className="range-slider"
          aria-label="Simulation tick scrubber"
        />

        <span className="keycap">
          Tick {String(currentPoint.tick).padStart(2, "0")}/47 · {REGIME_LABELS[currentPoint.regime]}
        </span>
      </div>

      <div className="chart-surface">
        <div className="chart-legend">
          <div className="legend-items">
            <span className="legend-item">
              <span className="legend-swatch" style={{ backgroundColor: "#38BDF8" }} />
              <span>Agent NAV (USDC)</span>
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ backgroundColor: "#F3F4F6" }} />
              <span>AMM spot (HSK/USDC)</span>
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ backgroundColor: "#E5A93B" }} />
              <span>Cumulative TWAP</span>
            </span>
            <span className="legend-item">
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  backgroundColor: "#10B981",
                  display: "inline-block"
                }}
              />
              <span>Executed</span>
            </span>
            <span className="legend-item">
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  backgroundColor: "#EF4444",
                  display: "inline-block"
                }}
              />
              <span>Blocked by risk gate</span>
            </span>
          </div>

          <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
            Regimes: 0-15 Trending · 16-31 Mean-reverting · 32-47 High vol
          </span>
        </div>

        <svg
          viewBox={`0 0 ${width} ${totalHeight}`}
          style={{ width: "100%", height: "auto", display: "block" }}
          role="img"
          aria-label="Agent equity curve and AMM spot versus TWAP chart"
        >
          <defs>
            <linearGradient id="kestrelEquityFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Subtle regime backdrop bands */}
          <rect
            x={xForTick(0)}
            y={topPlotY}
            width={xForTick(15) - xForTick(0)}
            height={topPlotH + gapY + botPlotH}
            fill="rgba(255,255,255,0.012)"
          />
          <rect
            x={xForTick(16)}
            y={topPlotY}
            width={xForTick(31) - xForTick(16)}
            height={topPlotH + gapY + botPlotH}
            fill="rgba(255,255,255,0.025)"
          />
          <rect
            x={xForTick(32)}
            y={topPlotY}
            width={xForTick(47) - xForTick(32)}
            height={topPlotH + gapY + botPlotH}
            fill="rgba(255,255,255,0.012)"
          />

          {/* Regime divider lines & labels */}
          {[
            { tick: 0, label: "Trending" },
            { tick: 16, label: "Mean-reverting" },
            { tick: 32, label: "High volatility" }
          ].map((seg) => (
            <g key={seg.tick}>
              {seg.tick > 0 && (
                <line
                  x1={xForTick(seg.tick)}
                  x2={xForTick(seg.tick)}
                  y1={topPlotY}
                  y2={botPlotY + botPlotH}
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray="3 3"
                />
              )}
              <text
                x={xForTick(seg.tick) + 6}
                y={topPlotY + 12}
                fill="#6B7280"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {seg.label}
              </text>
            </g>
          ))}

          {/* Top panel horizontal grid & labels */}
          {eqGridTicks.map((val, idx) => {
            const y = yForEquity(val);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  x2={width - padR}
                  y1={y}
                  y2={y}
                  stroke="rgba(255,255,255,0.06)"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#6B7280"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {`$${(val / 1000).toFixed(1)}k`}
                </text>
              </g>
            );
          })}

          {/* Baseline $100k reference */}
          <line
            x1={padL}
            x2={width - padR}
            y1={yForEquity(summary.initialEquityUsd)}
            y2={yForEquity(summary.initialEquityUsd)}
            stroke="rgba(255,255,255,0.14)"
            strokeDasharray="4 4"
          />

          {/* Equity fill + line */}
          {equityAreaPath && <path d={equityAreaPath} fill="url(#kestrelEquityFill)" />}
          {equityPath && (
            <path
              d={equityPath}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          )}

          {/* Trade markers on equity curve */}
          {visiblePoints.map((p) => {
            if (!p.action) return null;
            const cx = xForTick(p.tick);
            const cy = yForEquity(p.equityUsd);
            const fill = p.action.status === "EXECUTED" ? "#10B981" : "#EF4444";
            return (
              <g
                key={p.tick}
                style={{ cursor: "pointer" }}
                onClick={() => onTickChange(p.tick)}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={p.tick === activeTick ? 5.5 : 3.5}
                  fill={fill}
                  stroke="#0B0E11"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}

          {/* Bottom panel horizontal grid & labels */}
          {priceGridTicks.map((val, idx) => {
            const y = yForPrice(val);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  x2={width - padR}
                  y1={y}
                  y2={y}
                  stroke="rgba(255,255,255,0.06)"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#6B7280"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {`$${val.toFixed(3)}`}
                </text>
              </g>
            );
          })}

          {/* TWAP & AMM Spot lines */}
          {twapPath && (
            <path
              d={twapPath}
              fill="none"
              stroke="#E5A93B"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
          )}
          {spotPath && (
            <path
              d={spotPath}
              fill="none"
              stroke="#F3F4F6"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          )}

          {/* X axis tick labels */}
          {[0, 8, 16, 24, 32, 40, 47].map((t) => (
            <text
              key={t}
              x={xForTick(t)}
              y={botPlotY + botPlotH + 20}
              textAnchor="middle"
              fill="#6B7280"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
            >
              {`t${String(t).padStart(2, "0")}`}
            </text>
          ))}

          {/* Interactive Scrubber Cursor */}
          <line
            x1={cursorX}
            x2={cursorX}
            y1={topPlotY}
            y2={botPlotY + botPlotH}
            stroke="rgba(56, 189, 248, 0.45)"
            strokeWidth="1"
          />
          <circle cx={cursorX} cy={cursorEqY} r="4.5" fill="#38BDF8" stroke="#0B0E11" strokeWidth="1.5" />
          <circle cx={cursorX} cy={cursorSpotY} r="4" fill="#F3F4F6" stroke="#0B0E11" strokeWidth="1.5" />
        </svg>

        <div className="chart-summary-row">
          <div className="mini-stat">
            <span className="mini-stat-label">NAV at tick {String(currentPoint.tick).padStart(2, "0")}</span>
            <span className="mini-stat-value">{formatUsd(currentPoint.equityUsd)}</span>
          </div>
          <div className="mini-stat">
            <span className="mini-stat-label">Cumulative PnL</span>
            <span
              className={`mini-stat-value ${
                currentPoint.pnlUsd >= 0 ? "text-positive" : "text-negative"
              }`}
            >
              {currentPoint.pnlUsd >= 0 ? "+" : ""}
              {formatUsd(currentPoint.pnlUsd)}
            </span>
          </div>
          <div className="mini-stat">
            <span className="mini-stat-label">AMM spot vs TWAP</span>
            <span className="mini-stat-value">
              ${currentPoint.ammSpotUsd.toFixed(4)} / ${currentPoint.twapUsd.toFixed(4)}
            </span>
          </div>
          <div className="mini-stat">
            <span className="mini-stat-label">Max drawdown (run)</span>
            <span className="mini-stat-value">{summary.maxDrawdownBps} bps</span>
          </div>
        </div>
      </div>
    </section>
  );
};
