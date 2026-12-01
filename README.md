# Kestrel Desk

**Autonomous Risk-Bounded AI Trading Desk & Constant-Product AMM Execution Engine on HashKey Chain**

Built for **HSK Chain Horizon Hackathon · Seoul (Track 1: AI Agent Trading)**.

- **Live Judge Console (GitHub Pages):** https://cocvn157.github.io/kestrel-hsk-desk/
- **GitHub Repository:** https://github.com/cocvn157/kestrel-hsk-desk
- **Verified Contract (Blockscout · HSK Testnet `133`):** [`0xfaf45c5b4239f480c9426a022e5a64e1d73ee749`](https://testnet-explorer.hskchain.net/address/0xfaf45c5b4239f480c9426a022e5a64e1d73ee749#code) (`is_verified: true`)

---

## Live On-Chain Verification (HashKey Chain Testnet `133`)

> Consistent with official HSK Chain Horizon organizer (BTC) rules, hackathon testing runs on **HSK Testnet (`133`)** alongside **Circle Sepolia USDC (`11155111`)** reference precision, while post-win deployment targets **HSK Mainnet (`177`)** using the official organizer gas grant (`$0` capital exposure during testing). Every on-chain state and revert invariant below is verified live and reproducible read-only directly from the browser UI with **zero wallet connection**.

- **Blockscout-Verified Contract (`KestrelTradingDesk.sol`, `solc v0.8.39+commit.ce47f2c8`, MIT, Optimizer 200):** [`0xfaf45c5b4239f480c9426a022e5a64e1d73ee749`](https://testnet-explorer.hskchain.net/address/0xfaf45c5b4239f480c9426a022e5a64e1d73ee749#code)
  - Creation Bytecode SHA-256: `a53dcfbc65018603302d5d8be03e26ca399a7671e7c2c8fd47cf6c654ffa0ecd`
  - Deployed Bytecode SHA-256: `3c024157537538edc315e80e5feab46d975193fbb5b22789a13e656cfad5aa47`
- **Deployer & Authorized Agent EOA:** `0x2584f4d5a0f9486dEe857b7F997f20f1A21a7D26`
- **Gas & Capital Accounting:** `0.096284292505988534 HSK` before → `0.090328638954684993 HSK` after (`0.005955653551303541 HSK` total net spend across 8 transactions, including `0.00065 HSK` withdrawn back to treasury).

### Verified HSK Testnet (`133`) Transaction Ledger (All 8 Transactions)

| Step | Action | Block | Gas Used | Verified Tx Hash |
| :--- | :--- | :---: | :---: | :--- |
| **1. Deploy** | `deploy:KestrelTradingDesk` | `#36457132` | `1,957,180` | [`0xa279fb75...3fb5cf1`](https://testnet-explorer.hskchain.net/tx/0xa279fb75cbe276e629c3ee251d1f2cb958eee98adb9eb8077ba19ff403fb5cf1) |
| **2. Pool Liquidity** | `setup:depositLiquidity(0.0025 HSK)` | `#36457134` | `78,257` | [`0xe718dd4a...3be66d7`](https://testnet-explorer.hskchain.net/tx/0xe718dd4a1904dbcfc72c19c4d9c4248f8c1a4444bcd366260b14f2a2f3be66d7) |
| **3. Agent Capital** | `setup:depositTradingCapital(0.001 HSK)` | `#36457136` | `78,902` | [`0xbf2b997b...3941dc5`](https://testnet-explorer.hskchain.net/tx/0xbf2b997bb4d43025308125ffb46b8f81b7da972a7288d97c5c967b6183941dc5) |
| **4. Risk Policy** | `setup:setRiskConfig` (`300`/`500`/`7000`/`1000`/`2500` bps) | `#36457138` | `33,699` | [`0x32a62d0d...488a82c`](https://testnet-explorer.hskchain.net/tx/0x32a62d0dec69482612b3356a2c9ab81f3960f11392f800b33a2e9e318488a82c) |
| **5. Live Trade #0** | `trade:0:MOMENTUM_EMA` (Sell `50e12` wei → `48` E6) | `#36457140` | `314,888` | [`0x8fa2b826...8b7084a`](https://testnet-explorer.hskchain.net/tx/0x8fa2b826f5d441e0a6c4113e031d6cd11208751175bcd0a8e78bb04398b7084a) |
| **6. Live Trade #1** | `trade:1:MEAN_REVERSION_ZSCORE` (Buy `12` E6 → `12.38e12` wei) | `#36457142` | `303,520` | [`0x9cfc59ea...92add9b`](https://testnet-explorer.hskchain.net/tx/0x9cfc59ea5e537bfcee529b115ea548df168966a4419deb8e32336fbf492add9b) |
| **7. Live Trade #2** | `trade:2:ARB_TWAP_SPREAD` (Sell `40e12` wei → `38` E6) | `#36457144` | `283,514` | [`0x1937a7c9...60c27f8`](https://testnet-explorer.hskchain.net/tx/0x1937a7c92d624c7b70d7f866cb062885be3a8463bd3881f16690f643960c27f8) |
| **8. Capital Return** | `setup:withdrawCapital(0.00065 HSK)` | `#36457185` | `52,591` | [`0x11000d11...c7af89`](https://testnet-explorer.hskchain.net/tx/0x11000d11d8c6c5a2e86e08668015e785e70bc41d53bdd85bf3ffb32747c7af89) |

### 3 Live On-Chain AI Agent Trades (`getTrade(0..2)`)

| Trade ID | Strategy (`bytes32`) | Direction | Amount In | Amount Out | Exec Price (`E6`) | Spot After (`E6`) | Impact / Confidence | Signal Hash |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **#0** | `MOMENTUM_EMA` | Sell HSK (`buyBase: false`) | `50,000,000,000,000` wei | `48` | `960000` (`$0.960000`) | `961568` (`$0.961568`) | `196 bps` / `8450 bps` | `0xcb13a9c6...80db50a` |
| **#1** | `MEAN_REVERSION_ZSCORE` | Buy HSK (`buyBase: true`) | `12` | `12,381,755,577,597` wei | `969167` (`$0.969167`) | `970989` (`$0.970989`) | `48 bps` / `7920 bps` | `0xbc13ca5e...05adbe5` |
| **#2** | `ARB_TWAP_SPREAD` | Sell HSK (`buyBase: false`) | `40,000,000,000,000` wei | `38` | `950000` (`$0.950000`) | `941178` (`$0.941178`) | `155 bps` / `8810 bps` | `0x90ff8cf2...0b3b246` |

- **Post-Execution Vault State (`getVaultMetrics()`):**
  - `reserveBaseWei`: `2577618244422403` (`0.002578 HSK`) · `reserveQuoteE6`: `2426` (`0.002426 USDC.hsk`)
  - `agentBaseBalanceWei`: `272381755577597` (`0.000272 HSK`) · `agentQuoteBalanceE6`: `74`
  - `spotPriceE6`: `941178` (`$0.941178`) · `portfolioValueE6`: `330` · `peakPortfolioValueE6`: `330`
  - `cumulativePrice`: `19730228` · `totalTrades`: `3` · `circuitBreakerTripped`: `false`

---

## Judge Walkthrough (30-Second Zero-Wallet Console Verification)

1. Open the live `unslop` trading terminal: https://cocvn157.github.io/kestrel-hsk-desk/ (**no wallet connection required**).
2. In the top bar and 4-metric strip, confirm the live RPC dot (`HSK Testnet 133 · Block #...`), AMM spot price (`$0.941178`), `3` settled on-chain trades, and `Armed` circuit breaker status (`1000 bps` drawdown ceiling).
3. Scrub or press **Step play** on **Portfolio equity and pool signals**, toggle strategies (**All agents**, **Momentum EMA**, **Mean-reversion**, **TWAP arb**), and inspect how the risk gate blocks low-confidence or over-impact ticks in the **Agent decision and risk gate ledger**.
4. Review **Strategy performance by model** and **Adversarial risk stress tests** (`6/6 passed` against exact Solidity risk gate logic: `SlippageExceeded`, `PriceImpactTooHigh`, `ConfidenceBelowFloor`, `CooldownActive`, `CircuitBreakerTripped`, `UnauthorizedAgent`).
5. Scroll to **Live on-chain verifier and circuit-breaker prover**:
   - Inspect the Blockscout-verified contract proof (`8,265` bytes, SHA-256 `3c024157537538...`), active `RiskConfig` bounds, and all 3 decoded on-chain trades (`MOMENTUM_EMA`, `MEAN_REVERSION_ZSCORE`, `ARB_TWAP_SPREAD`) with Blockscout tx links.
   - Click all **4 live zero-gas `eth_call` revert provers**:
     1. **Prove SlippageExceeded** → `revert SlippageExceeded(46, 999999)`
     2. **Prove PriceImpactTooHigh** → `revert PriceImpactTooHigh(720, 500)` (uses `eth_call` slot-4 `agentBaseBalanceWei` state override so `PositionCapExceeded` passes and the EVM reaches `quoteSwap` impact check)
     3. **Prove ConfidenceBelowFloor** → `revert ConfidenceBelowFloor(4500, 7000)`
     4. **Prove UnauthorizedAgent** → `revert UnauthorizedAgent()` from spoof EOA `0x...dEaD`
   - Switch between `viem`, `cast`, and `curl` snippets (`totalTrades()` selector `0xe275c997`) to verify independently from any terminal.

---

## Quantitative Engine & Risk Guardrails

### Deterministic 48-Tick Multi-Regime Simulation (`$100,000` Base Capital)

| Strategy View | Target Regime | Net PnL | Return | Max Drawdown | Fills / Blocked |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **All Agents (Desk Ensemble)** | Trending + Mean-Reverting + High-Volatility | `+$7,049.93` | `+7.05%` | `1,177 bps` | `32 / 10` |
| **Momentum EMA-5/13** | Trending | `+$7,524.40` | `+7.52%` | `1,276 bps` | `29 / 9` |
| **Mean-Reversion Z-Score-20** | Mean-Reverting | `+$5,118.69` | `+5.12%` | `541 bps` | `27 / 0` |
| **TWAP Spread Arbitrage** | High-Volatility | `+$6,509.73` | `+6.51%` | `699 bps` | `15 / 0` |

### Six On-Chain Solidity Risk Gates (`KestrelTradingDesk.sol`)

Every `executeAgentTrade` call must pass all six deterministic EVM checks before the constant-product `HSK / USDC.hsk` pool (`x * y = k`, `30 bps` fee) updates reserves:

1. **Agent Authorization (`UnauthorizedAgent`):** Only `authorizedAgent` may submit trades; owner-only controls (`setRiskConfig`, `setAuthorizedAgent`, `resetCircuitBreaker`, `withdrawCapital`) remain isolated.
2. **Confidence Floor (`ConfidenceBelowFloor`):** Rejects signals below `minConfidenceBps` (`7000 bps` / `70.00%`).
3. **Cooldown Window (`CooldownActive`):** Enforces minimum `cooldownSeconds` between agent executions (`15s` in simulation stress gate, `0s` in testnet batch demo).
4. **Position Share Cap (`PositionCapExceeded`):** Bounds each trade's `amountIn` to `<= maxTradeShareBps` (`2500 bps` / `25%`) of the agent's current base or quote vault balance.
5. **AMM Price Impact Ceiling (`PriceImpactTooHigh`):** Rejects trades whose `dx / (reserveIn + dx)` impact exceeds `maxPriceImpactBps` (`500 bps` / `5.00%`).
6. **Minimum Output Slippage (`SlippageExceeded`):** Enforces strict `amountOut >= minAmountOut`, protecting against sandwich fills.
7. **Post-Trade Drawdown Kill-Switch (`CircuitBreakerTripped`):** Updates `peakPortfolioValueE6` and automatically trips `circuitBreakerTripped = true` if `(peak - portfolioValue) * 10_000 / peak >= maxDrawdownBps` (`1000 bps` / `10.00%`).

---

## Network Coverage, Circle Sepolia USDC & Mainnet `177` Readiness

| Network / Reference Rail | Chain ID | Public RPC | Block Explorer | Role & Status |
| :--- | :---: | :--- | :--- | :--- |
| **HashKey Chain Testnet** | `133` (`0x85`) | `https://testnet.hsk.xyz` | `https://testnet-explorer.hskchain.net` | Live & Blockscout Verified (`0xfaf45c5b...3ee749`) |
| **Circle Sepolia USDC** | `11155111` | `https://ethereum-sepolia-rpc.publicnode.com` | `https://sepolia.etherscan.io/token/0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` | Canonical 6-decimal USDC reference (`E6` quote parity) |
| **HashKey Chain Mainnet** | `177` (`0xb1`) | `https://mainnet.hsk.xyz` | `https://explorer.hsk.xyz` | Post-Win Migration (Organizer Gas Grant · `$0` testnet phase) |

---

## Repository Structure & Test Verification (`38/38` Passing)

```text
contracts/
  KestrelTradingDesk.sol        # Solidity ^0.8.24 AMM + TWAP oracle + 6 risk gates + drawdown breaker
artifacts/
  KestrelTradingDesk.json       # Compiled ABI, bytecode, deployedBytecode & standardJsonInput
scripts/
  compile.mjs                   # Deterministic solc v0.8.39 compiler script
  deploy-and-trade.ts           # Safe HSK Testnet (133) deploy, liquidity/capital setup & 3 live AI trades
  verify-blockscout.ts          # Blockscout v2 standard-input / flattened verification script
src/
  engine/strategies.ts          # 3 quant strategies (EMA, Z-Score, TWAP Arb), 48-tick engine & 6 stress tests
  protocol/
    deployment.json             # Canonical verified deployment & all 8 HSK Testnet (133) transactions
    deskAbi.ts                  # Strongly-typed ABI synchronized 1:1 with artifacts/KestrelTradingDesk.json
    onChainVerifier.ts          # Zero-wallet viem RPC snapshot fetcher & 4 live eth_call revert provers
  components/
    EquitySignalChart.tsx       # Interactive 48-tick SVG equity/regime chart & playback controls
    DecisionLedger.tsx          # Filterable trade & risk-block decision log
    OnChainVerifierSection.tsx  # Live HSK Testnet 133 proof cards, 4 revert provers & viem/cast/curl snippets
    ArchitectureDiagram.tsx     # Inline SVG pipeline diagram (Market Feed -> Quant Agents -> Risk Gate -> AMM)
tests/
  engine.test.ts                # 23 deterministic strategy, AMM math & 6 stress-test suite tests
  contract.test.ts              # 15 Solidity compile, ABI parity, SHA-256 bytecode & viem prover tests
```

### Quick Start (Windows PowerShell uses `npm.cmd`)

```bash
# 1. Install dependencies
npm.cmd install

# 2. Compile KestrelTradingDesk.sol -> artifacts/KestrelTradingDesk.json
npm.cmd run compile:contracts

# 3. Run full test suite (38/38 passing: 23 engine + 15 contract tests)
npm.cmd test

# 4. Type-check and build production web bundle
npm.cmd run build

# 5. Launch local production preview console
npm.cmd run preview
```

---

## License

[MIT](./LICENSE)
