# DoraHacks Submission — HSK Chain Horizon Hackathon · Seoul

**Track:** Track 1 — AI Agent Trading (`$6,000 USDT` Track Pool)  
**Project Name:** Kestrel Desk  
**Tagline:** Autonomous On-Chain Risk-Bounded AI Trading Desk, Constant-Product `HSK / USDC.hsk` AMM & Drawdown Circuit Breaker on HashKey Chain  
**GitHub Repository:** https://github.com/cocvn157/kestrel-hsk-desk  
**Live Judge Console (GitHub Pages):** https://cocvn157.github.io/kestrel-hsk-desk/  
**Blockscout-Verified Contract (HSK Testnet `133`):** https://testnet-explorer.hskchain.net/address/0xfaf45c5b4239f480c9426a022e5a64e1d73ee749#code (`is_verified: true`)

---

## 1. Problem Statement

Deploying autonomous AI trading agents against on-chain liquidity pools introduces three production safety failures:

1. **Unbounded Strategy Execution:** Off-chain LLM/quant agents can hallucinate low-confidence orders, spam high-frequency swaps, or push oversized market orders that suffer severe AMM price impact and MEV sandwich attacks.
2. **Off-Chain Risk Guardrails Are Bypassable:** When slippage, position sizing, and drawdown checks live only in TypeScript/Python bots, a single prompt-injection or bug bypasses treasury risk limits before hitting the chain.
3. **Opaque Verification for Risk Committees & Judges:** Most hackathon trading bots only show static backtest charts or require connecting a funded MetaMask wallet to inspect contract behavior.

---

## 2. Solution & Live On-Chain Verification (`HSK Testnet 133`)

**Kestrel Desk** moves the risk boundary **inside the EVM settlement contract** (`KestrelTradingDesk.sol`) on **HashKey Chain (`133` Testnet / `177` Mainnet)**:

- **Live Blockscout-Verified Contract (`0xfaf45c5b4239f480c9426a022e5a64e1d73ee749`):**
  - Compiler: `0.8.39+commit.ce47f2c8.Emscripten.clang`, MIT License, Optimizer `200` runs (`is_verified: true` on `testnet-explorer.hskchain.net`).
  - Creation Bytecode SHA-256: `a53dcfbc65018603302d5d8be03e26ca399a7671e7c2c8fd47cf6c654ffa0ecd`
  - Deployed Bytecode SHA-256: `3c024157537538edc315e80e5feab46d975193fbb5b22789a13e656cfad5aa47`
  - Deployer & Authorized Agent EOA: `0x2584f4d5a0f9486dEe857b7F997f20f1A21a7D26`
  - Total Net Testnet Gas/Capital Spent: `0.005955653551303541 HSK` (`0.096284292505988534` → `0.090328638954684993 HSK`, with `0.00065 HSK` returned via `withdrawCapital`).

- **All 8 Verified Live On-Chain Transactions (`chainId: 133`):**
  1. **Deploy `KestrelTradingDesk` (Block `#36457132`):** [`0xa279fb75cbe276e629c3ee251d1f2cb958eee98adb9eb8077ba19ff403fb5cf1`](https://testnet-explorer.hskchain.net/tx/0xa279fb75cbe276e629c3ee251d1f2cb958eee98adb9eb8077ba19ff403fb5cf1) (`gasUsed: 1,957,180`)
  2. **`setup:depositLiquidity(0.0025 HSK)` (Block `#36457134`):** [`0xe718dd4a1904dbcfc72c19c4d9c4248f8c1a4444bcd366260b14f2a2f3be66d7`](https://testnet-explorer.hskchain.net/tx/0xe718dd4a1904dbcfc72c19c4d9c4248f8c1a4444bcd366260b14f2a2f3be66d7) (`gasUsed: 78,257`)
  3. **`setup:depositTradingCapital(0.001 HSK)` (Block `#36457136`):** [`0xbf2b997bb4d43025308125ffb46b8f81b7da972a7288d97c5c967b6183941dc5`](https://testnet-explorer.hskchain.net/tx/0xbf2b997bb4d43025308125ffb46b8f81b7da972a7288d97c5c967b6183941dc5) (`gasUsed: 78,902`)
  4. **`setup:setRiskConfig` (Block `#36457138`):** [`0x32a62d0dec69482612b3356a2c9ab81f3960f11392f800b33a2e9e318488a82c`](https://testnet-explorer.hskchain.net/tx/0x32a62d0dec69482612b3356a2c9ab81f3960f11392f800b33a2e9e318488a82c) (`gasUsed: 33,699`) — `maxSlippageBps: 300`, `maxPriceImpactBps: 500`, `minConfidenceBps: 7000`, `maxDrawdownBps: 1000`, `maxTradeShareBps: 2500`, `cooldownSeconds: 0`, `active: true`
  5. **Trade #0 — `MOMENTUM_EMA` (Block `#36457140`):** [`0x8fa2b826f5d441e0a6c4113e031d6cd11208751175bcd0a8e78bb04398b7084a`](https://testnet-explorer.hskchain.net/tx/0x8fa2b826f5d441e0a6c4113e031d6cd11208751175bcd0a8e78bb04398b7084a) (`gasUsed: 314,888`) — Sell `50,000,000,000,000` wei → `48` E6, exec `$0.960000`, spot after `$0.961568`, impact `196 bps`, confidence `8450 bps`, `signalHash: 0xcb13a9c659065a4813f5782f09bcd73b8022fcbb5d0e0774e718683da80db50a`
  6. **Trade #1 — `MEAN_REVERSION_ZSCORE` (Block `#36457142`):** [`0x9cfc59ea5e537bfcee529b115ea548df168966a4419deb8e32336fbf492add9b`](https://testnet-explorer.hskchain.net/tx/0x9cfc59ea5e537bfcee529b115ea548df168966a4419deb8e32336fbf492add9b) (`gasUsed: 303,520`) — Buy HSK with `12` E6 → `12,381,755,577,597` wei, exec `$0.969167`, spot after `$0.970989`, impact `48 bps`, confidence `7920 bps`, `signalHash: 0xbc13ca5e1e4ba8838dc50d72116cc42a455a45efc4e1760a37216f3eb05adbe5`
  7. **Trade #2 — `ARB_TWAP_SPREAD` (Block `#36457144`):** [`0x1937a7c92d624c7b70d7f866cb062885be3a8463bd3881f16690f643960c27f8`](https://testnet-explorer.hskchain.net/tx/0x1937a7c92d624c7b70d7f866cb062885be3a8463bd3881f16690f643960c27f8) (`gasUsed: 283,514`) — Sell `40,000,000,000,000` wei → `38` E6, exec `$0.950000`, spot after `$0.941178`, impact `155 bps`, confidence `8810 bps`, `signalHash: 0x90ff8cf2650d5b971c7fe98d9eb18ed68f8ff5110da36b7a58e83a08f0b3b246`
  8. **`setup:withdrawCapital(0.00065 HSK)` (Block `#36457185`):** [`0x11000d11d8c6c5a2e86e08668015e785e70bc41d53bdd85bf3ffb32747c7af89`](https://testnet-explorer.hskchain.net/tx/0x11000d11d8c6c5a2e86e08668015e785e70bc41d53bdd85bf3ffb32747c7af89) (`gasUsed: 52,591`)

- **30-Second Judge Console Walkthrough (`unslop` UI, Zero Wallet Required):**
  1. Open https://cocvn157.github.io/kestrel-hsk-desk/ — live RPC polling fetches block height, AMM spot (`$0.941178`), `totalTrades == 3`, and `circuitBreakerTripped == false` directly from `https://testnet.hsk.xyz`.
  2. Switch strategies (`ALL`, `MOMENTUM_EMA`, `MEAN_REVERSION_ZSCORE`, `ARB_TWAP_SPREAD`) and scrub or play the 48-tick equity curve (`+$7,049.93` / `+7.05%` ensemble return on `$100,000` base capital) alongside `6/6` adversarial risk stress tests.
  3. In **Live on-chain verifier and circuit-breaker prover**, click all **4 live zero-gas `eth_call` revert provers** against `0xfaf45c5b4239f480c9426a022e5a64e1d73ee749`:
     - **Prove SlippageExceeded** → `SlippageExceeded`
     - **Prove PriceImpactTooHigh** → `PriceImpactTooHigh` (deterministic slot-4 `agentBaseBalanceWei` state override)
     - **Prove ConfidenceBelowFloor** → `ConfidenceBelowFloor`
     - **Prove UnauthorizedAgent** → `UnauthorizedAgent` (spoof EOA `0x...dEaD`)
  4. Verify independently via the copyable `viem`, `cast`, or `curl` snippets (`totalTrades()` selector `0xe275c997`).

- **Circle Sepolia USDC & HSK Mainnet (`177`) Post-Win Migration Readiness (`$0` Capital):**
  - Quote precision (`E6`) aligns directly with **Circle Sepolia USDC (`0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238`, chainId `11155111`, 6 decimals)**.
  - All testing stays strictly `$0` capital on **HSK Testnet (`133`)**; after winning, the exact same Solidity `^0.8.24` bytecode and `RiskConfig` deploy cleanly to **HSK Mainnet (`177`, `https://mainnet.hsk.xyz`)** using the official organizer gas grant.

---

## 3. Tech Stack & Test Verification (`38/38` Passing)

- **Smart Contract:** `contracts/KestrelTradingDesk.sol` (`solc v0.8.39+commit.ce47f2c8`, MIT, Optimizer `200`), Blockscout verified (`is_verified: true`)
- **Quant & Risk Simulation:** `src/engine/strategies.ts` (`MOMENTUM_EMA`, `MEAN_REVERSION_ZSCORE`, `ARB_TWAP_SPREAD`, 48-tick deterministic regimes, 6 adversarial risk stress tests)
- **Web Console & RPC Client:** React 19, TypeScript, Vite 7, `viem` (`eth_call` live snapshot + custom error revert decoding), Lucide Icons
- **Vitest Suite (`38/38` Passing):**
  - `tests/engine.test.ts` (`23/23` tests): AMM constant-product math, 3 quant strategies, 6 adversarial risk stress tests, drawdown kill-switch
  - `tests/contract.test.ts` (`15/15` tests): `solc` compilation, exact ABI parity with `deskAbi.ts`, creation/deployed SHA-256 bytecode verification, `bytes32` strategy decoding, and calldata/revert decoding for all 4 `eth_call` provers

---

## 4. Ghi chú Hành động cho `@cocvn157` (Tiếng Việt — Checklist Nộp Bài `$0` Vốn)

> [!IMPORTANT]
> **Tóm tắt thể lệ & trạng thái sẵn sàng (HSK Chain Horizon Hackathon · Seoul — Track 1: AI Agent Trading):**
> - **Hạn chót nộp bài:** `2026-12-03 11:00` giờ Việt Nam (`04:00 UTC` / `13:00 KST` / `12:00 SGT`).
> - **Solo & Remote:** Hợp lệ — Demo Day (`2026-12-05`) hỗ trợ slot thuyết trình online (remote).
> - **Quỹ thưởng Track 1:** `$6,000 USDT` (tổng quỹ `$12,000 USDT` chia đều 2 track). Giai đoạn thi chỉ dùng **HSK Testnet (`133`)** + **Circle Sepolia USDC** (`$0` vốn thật); khi thắng giải sẽ nhận gas grant để triển khai lên **HSK Mainnet (`177`)**.
>
> **Checklist 4 bước cuối để nộp lên DoraHacks Track 1:**
> 1. **Kiểm tra Contract Verified (`133`):** [`0xfaf45c5b4239f480c9426a022e5a64e1d73ee749#code`](https://testnet-explorer.hskchain.net/address/0xfaf45c5b4239f480c9426a022e5a64e1d73ee749#code) đã hiển thị `is_verified: true`, đủ 8 giao dịch thật (`deploy` + `depositLiquidity` + `depositTradingCapital` + `setRiskConfig` + 3 lệnh AI `MOMENTUM_EMA` / `MEAN_REVERSION_ZSCORE` / `ARB_TWAP_SPREAD` + `withdrawCapital`), ví testnet còn `~0.09033 HSK`.
> 2. **Kiểm tra Repo & Live Console:**
>    - GitHub (commit ký SSH `Verified`, tuyệt đối không lộ `.env` hay private key): https://github.com/cocvn157/kestrel-hsk-desk
>    - Live Judge Console (GitHub Pages, không cần nối ví): https://cocvn157.github.io/kestrel-hsk-desk/
> 3. **Upload Video Demo HD (`1280×720`):** Tải file `demo/kestrel-hsk-desk-demo.mp4` lên YouTube (Unlisted) hoặc Loom/DoraHacks.
> 4. **Điền form DoraHacks Track 1 trước `11:00 VN ngày 03/12/2026`:** Dán link GitHub, link Live Demo GitHub Pages, link Contract Blockscout, link Video Demo và nội dung mục 1–3 ở trên.
