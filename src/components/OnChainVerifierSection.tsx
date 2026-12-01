import React, { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  Terminal
} from "lucide-react";
import { formatEther } from "viem";
import {
  CIRCLE_SEPOLIA_USDC_META,
  HSK_MAINNET_META,
  HSK_TESTNET_META,
  REVERT_PROVER_SPECS,
  type OnChainSnapshot,
  type RevertProverId,
  type RevertProverOutcome
} from "../protocol/onChainVerifier";

interface OnChainVerifierSectionProps {
  snapshot: OnChainSnapshot;
  isRefreshing: boolean;
  onRefresh: () => void;
  proverOutcomes: Partial<Record<RevertProverId, RevertProverOutcome>>;
  activeProverId: RevertProverId | null;
  runningProverId: RevertProverId | null;
  onRunProver: (id: RevertProverId) => void;
}

type SnippetKind = "viem" | "cast" | "curl";

function formatPriceE6(val: bigint): string {
  return `$${(Number(val) / 1_000_000).toFixed(6)}`;
}

function formatTradeAmount(val: bigint, isBase: boolean): string {
  if (isBase) {
    return `${Number(formatEther(val)).toFixed(6)} HSK`;
  }
  return `${(Number(val) / 1_000_000).toFixed(6)} USDC.hsk`;
}

export const OnChainVerifierSection: React.FC<OnChainVerifierSectionProps> = ({
  snapshot,
  isRefreshing,
  onRefresh,
  proverOutcomes,
  activeProverId,
  runningProverId,
  onRunProver
}) => {
  const [snippetTab, setSnippetTab] = useState<SnippetKind>("viem");
  const [copied, setCopied] = useState(false);

  const selectedOutcome = activeProverId ? proverOutcomes[activeProverId] : undefined;

  const snippets: Record<SnippetKind, string> = {
    viem: `import { createPublicClient, http } from "viem";
import { KESTREL_DESK_ABI } from "./src/protocol/deskAbi";

const client = createPublicClient({ transport: http("${HSK_TESTNET_META.rpcUrl}") });
const metrics = await client.readContract({
  address: "${HSK_TESTNET_META.contractAddress}",
  abi: KESTREL_DESK_ABI,
  functionName: "getVaultMetrics"
});`,
    cast: `cast call ${HSK_TESTNET_META.contractAddress} \\
  "getVaultMetrics()(uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,bool)" \\
  --rpc-url ${HSK_TESTNET_META.rpcUrl}`,
    curl: `curl -s -X POST ${HSK_TESTNET_META.rpcUrl} \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":"${HSK_TESTNET_META.contractAddress}","data":"0xa9059cbb"},"latest"]}'`
  };

  // Correct selector for totalTrades() = 0xe275c997 in curl example
  const curlExact = `curl -s -X POST ${HSK_TESTNET_META.rpcUrl} \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":"${HSK_TESTNET_META.contractAddress}","data":"0xe275c997"},"latest"]}'`;
  snippets.curl = curlExact;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippets[snippetTab]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <section className="panel" aria-label="Live on-chain verifier and circuit-breaker prover">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Live on-chain verifier and circuit-breaker prover</h2>
          <p className="panel-subtitle">
            Zero-wallet read-only viem RPC inspection against verified bytecode on HashKey Chain Testnet
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="keycap">
            {snapshot.source === "live_rpc"
              ? `Live RPC · ${snapshot.latencyMs} ms`
              : "Cached deployment state"}
          </span>
          <button
            type="button"
            className="btn-control"
            onClick={onRefresh}
            disabled={isRefreshing}
          >
            <span className="icon-box">
              <RefreshCw size={16} strokeWidth={1.5} />
            </span>
            <span>{isRefreshing ? "Probing RPC" : "Refresh live state"}</span>
          </button>
        </div>
      </div>

      {/* Contract & Vault Snapshot Strip */}
      <div className="meta-split">
        <div className="meta-box">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 500 }}>Contract and bytecode proof</span>
            <a
              href={HSK_TESTNET_META.contractExplorerUrl}
              target="_blank"
              rel="noreferrer"
              className="mono"
              style={{
                fontSize: 12,
                color: "var(--accent)",
                display: "inline-flex",
                alignItems: "center",
                gap: 4
              }}
            >
              <span>Blockscout</span>
              <ExternalLink size={14} strokeWidth={1.5} />
            </a>
          </div>
          <div className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            Address: {HSK_TESTNET_META.contractAddress}
          </div>
          <div className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
            Block #{snapshot.blockNumber.toString()} · Bytecode {snapshot.bytecodeBytes} bytes · SHA-256{" "}
            {HSK_TESTNET_META.deployedBytecodeSha256.slice(0, 14)}...
          </div>
        </div>

        <div className="meta-box">
          <span style={{ fontSize: 13, fontWeight: 500 }}>On-chain RiskConfig bounds</span>
          <div className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            Slippage {snapshot.riskConfig.maxSlippageBps} bps · Impact {snapshot.riskConfig.maxPriceImpactBps} bps · Confidence floor {snapshot.riskConfig.minConfidenceBps} bps
          </div>
          <div className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
            Max trade share {snapshot.riskConfig.maxTradeShareBps} bps · Drawdown cap {snapshot.riskConfig.maxDrawdownBps} bps · Pool {Number(formatEther(snapshot.metrics.reserveBaseWei)).toFixed(6)} HSK / {(Number(snapshot.metrics.reserveQuoteE6) / 1e6).toFixed(6)} USDC.hsk
          </div>
        </div>
      </div>

      <div className="verifier-grid">
        {/* Left: Live On-Chain Trades */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 14, fontWeight: 500 }}>
              Verified on-chain trade records ({snapshot.trades.length})
            </span>
            <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
              getTrade(0..{Math.max(0, snapshot.trades.length - 1)})
            </span>
          </div>

          <div className="trade-cards">
            {snapshot.trades.map((t) => (
              <div key={t.tradeId} className="trade-card">
                <div className="trade-card-head">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="keycap">Trade #{t.tradeId}</span>
                    <span className="mono" style={{ fontSize: 13, fontWeight: 500 }}>
                      {t.strategyLabel}
                    </span>
                  </div>

                  {t.explorerTxUrl ? (
                    <a
                      href={t.explorerTxUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mono"
                      style={{
                        fontSize: 12,
                        color: "var(--accent)",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4
                      }}
                    >
                      <span>{t.txHash?.slice(0, 10)}...</span>
                      <ExternalLink size={14} strokeWidth={1.5} />
                    </a>
                  ) : null}
                </div>

                <div className="trade-card-metrics mono">
                  <div>
                    <div style={{ color: "var(--text-muted)" }}>Direction</div>
                    <div className={t.buyBase ? "text-positive" : "text-accent"}>
                      {t.buyBase ? "Buy HSK" : "Sell HSK"}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: "var(--text-muted)" }}>Amount in</div>
                    <div style={{ color: "var(--text-primary)" }}>
                      {formatTradeAmount(t.amountIn, !t.buyBase)}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: "var(--text-muted)" }}>Exec / Spot</div>
                    <div style={{ color: "var(--text-primary)" }}>
                      {formatPriceE6(t.executionPriceE6)}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: "var(--text-muted)" }}>Impact / Conf</div>
                    <div style={{ color: "var(--text-primary)" }}>
                      {t.impactBps} bps / {t.confidenceBps}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: 4 Live Zero-Gas eth_call EVM Revert Provers */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 14, fontWeight: 500 }}>
              Live zero-gas eth_call revert provers
            </span>
            <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
              No wallet required
            </span>
          </div>

          <div className="prover-grid">
            {REVERT_PROVER_SPECS.map((spec) => {
              const outcome = proverOutcomes[spec.id];
              const isRunning = runningProverId === spec.id;
              const isSelected = activeProverId === spec.id;
              return (
                <button
                  key={spec.id}
                  type="button"
                  onClick={() => onRunProver(spec.id)}
                  disabled={isRunning}
                  className={`prover-btn ${isSelected ? "prover-btn--active" : ""}`}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", gap: 8 }}>
                    <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text-primary)" }}>
                      {isRunning ? "Running probe..." : spec.buttonLabel}
                    </span>
                    <span className="icon-box">
                      <ShieldAlert size={16} strokeWidth={1.5} />
                    </span>
                  </div>
                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{spec.summary}</span>
                  {outcome && (
                    <span
                      className={`mono ${
                        outcome.matchedExpected ? "text-positive" : "text-negative"
                      }`}
                      style={{ fontSize: 11, marginTop: 2 }}
                    >
                      {outcome.matchedExpected ? "Verified" : "Mismatch"}: {outcome.decoded.errorName}
                      {outcome.decoded.formattedArgs} ({outcome.latencyMs} ms)
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="prover-output">
            {selectedOutcome ? (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 500, color: selectedOutcome.matchedExpected ? "var(--positive)" : "var(--negative)" }}>
                    revert {selectedOutcome.decoded.errorName}
                    {selectedOutcome.decoded.formattedArgs}
                  </span>
                  <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    {selectedOutcome.latencyMs} ms · caller {selectedOutcome.account.slice(0, 8)}...
                  </span>
                </div>
                <div className="mono" style={{ fontSize: 11, color: "var(--text-secondary)", wordBreak: "break-all" }}>
                  Calldata: {selectedOutcome.calldata.slice(0, 74)}...
                </div>
                {selectedOutcome.note && (
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    {selectedOutcome.note}
                  </div>
                )}
              </>
            ) : (
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Select any prover above to execute a live eth_call against {HSK_TESTNET_META.contractAddress} and decode the Solidity custom error
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Circle Sepolia USDC + HSK Mainnet 177 + CLI Verification */}
      <div className="meta-split">
        <div className="meta-box">
          <span style={{ fontSize: 13, fontWeight: 500 }}>
            Circle Sepolia USDC and Mainnet 177 readiness
          </span>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            Sepolia USDC (Chain {CIRCLE_SEPOLIA_USDC_META.chainId}):{" "}
            <a
              href={CIRCLE_SEPOLIA_USDC_META.explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="mono text-accent"
            >
              {CIRCLE_SEPOLIA_USDC_META.tokenAddress}
            </a>
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
            {HSK_MAINNET_META.readinessNote}
          </div>
        </div>

        <div className="meta-box">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="icon-box">
                <Terminal size={16} strokeWidth={1.5} />
              </span>
              <span style={{ fontSize: 13, fontWeight: 500 }}>Independent RPC verification</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div className="segmented-group">
                {(["viem", "cast", "curl"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`seg-btn ${snippetTab === k ? "seg-btn--active" : ""}`}
                    onClick={() => setSnippetTab(k)}
                  >
                    {k}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn-control"
                onClick={handleCopy}
                aria-label="Copy verification snippet"
                style={{ height: 28, padding: "0 8px" }}
              >
                <span className="icon-box">
                  {copied ? <Check size={14} strokeWidth={1.5} /> : <Copy size={14} strokeWidth={1.5} />}
                </span>
              </button>
            </div>
          </div>
          <pre className="code-block">{snippets[snippetTab]}</pre>
        </div>
      </div>
    </section>
  );
};
