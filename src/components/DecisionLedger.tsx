import React from "react";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import type { AgentDecisionLog } from "../engine/strategies";

interface DecisionLedgerProps {
  decisions: AgentDecisionLog[];
  activeTick: number;
  onSelectTick: (tick: number) => void;
  executedCount: number;
  blockedCount: number;
}

const STRATEGY_NAMES: Record<string, string> = {
  MOMENTUM_EMA: "Momentum EMA-5/13",
  MEAN_REVERSION_ZSCORE: "Mean-Reversion Z-20",
  ARB_TWAP_SPREAD: "TWAP Spread Arb"
};

export const DecisionLedger: React.FC<DecisionLedgerProps> = ({
  decisions,
  activeTick,
  onSelectTick,
  executedCount,
  blockedCount
}) => {
  const visibleDecisions = decisions.filter((d) => d.tick <= activeTick).reverse();

  return (
    <aside className="panel" aria-label="Agent decision and risk gate ledger">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Agent decision and risk gate ledger</h2>
          <p className="panel-subtitle">
            Every signal audited before swap settlement
          </p>
        </div>

        <span className="keycap">
          {executedCount} filled · {blockedCount} blocked
        </span>
      </div>

      <div className="ledger-scroll">
        {visibleDecisions.length === 0 ? (
          <div className="ledger-row">
            <span className="ledger-reason">
              No agent signals triggered by tick {String(activeTick).padStart(2, "0")}. Scrub forward to inspect trades.
            </span>
          </div>
        ) : (
          visibleDecisions.map((item, idx) => {
            const isSelected = item.tick === activeTick;
            const isOk = item.status === "EXECUTED";
            return (
              <button
                key={`${item.tick}-${item.strategyId}-${idx}`}
                type="button"
                onClick={() => onSelectTick(item.tick)}
                className={`ledger-row ${isSelected ? "ledger-row--selected" : ""}`}
                style={{ textAlign: "left", width: "100%" }}
              >
                <div className="ledger-row-top">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="icon-box">
                      {isOk ? (
                        <ShieldCheck size={16} strokeWidth={1.5} color="#10B981" />
                      ) : (
                        <ShieldAlert size={16} strokeWidth={1.5} color="#EF4444" />
                      )}
                    </span>
                    <span className="ledger-strategy">
                      {STRATEGY_NAMES[item.strategyId] ?? item.strategyId}
                    </span>
                  </div>

                  <span
                    className={`ledger-status ${
                      isOk ? "ledger-status--ok" : "ledger-status--blocked"
                    }`}
                  >
                    {isOk ? "Executed" : item.blockError ?? "Blocked"}
                  </span>
                </div>

                <div className="ledger-meta mono">
                  <span>
                    t{String(item.tick).padStart(2, "0")} · {item.side === "BUY_HSK" ? "Buy HSK" : "Sell HSK"}
                  </span>
                  <span>
                    {item.amountInDisplay} → {isOk ? item.amountOutDisplay : "Reverted"}
                  </span>
                </div>

                <div className="ledger-meta">
                  <span className="ledger-reason">{item.reason}</span>
                  <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    {item.confidenceBps} bps
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
