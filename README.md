# GeckoMemo — Autonomous Solana Token Due-Diligence & "Why Did It Move?" Research Agent

**GeckoMemo** is an autonomous, 100%-grounded Solana token due-diligence research agent built for the **CoinGecko × Superteam "Long Tail" Hackathon (AI Agents Track)**.

It runs as both an interactive **Web Agent Console** (Vite + React + TypeScript + Tailwind CSS) and a **zero-dependency Node CLI agent** (`npm run agent -- <solana-mint-or-symbol>`) sharing the exact same 5-step autonomous research pipeline. Every single number, catalyst, and risk claim in the synthesized memo carries a clickable inline citation badge (`[Solana Slot #...]`, `[GeckoTerminal Pool]`, `[GeckoTerminal 48h OHLCV]`, `[Coingecko Market]`) backed by raw fetched JSON evidence and UTC timestamps — zero hallucinated figures.

- **Live Web Console:** https://lazarusneonlab-tech.github.io/geckomemo-agent/
- **Demo Video (1:23):** https://youtu.be/uq3aUbiFTAg
- **Data Attribution:** Powered by [CoinGecko API](https://www.coingecko.com/en/api) & [GeckoTerminal](https://www.geckoterminal.com)

---

## Screenshots

### 1. Autonomous 5-Step Agent Execution Trace & Verdict
![GeckoMemo Autonomous 5-Step Agent Execution Trace](docs/screenshots/geckomemo-trace.png)

### 2. "Why Did It Move?" — 48h OHLCV Anomaly Tape & Catalyst Forensics
![GeckoMemo 48h OHLCV Catalysts and Breakdown](docs/screenshots/geckomemo-catalysts-memo.png)

### 3. Grounded Due-Diligence Memo, Solana On-Chain Audit & Evidence Inspector
![GeckoMemo Grounded Cited Memo and On-Chain Audit](docs/screenshots/geckomemo-onchain-evidence.png)

---

## Autonomous 5-Step Agent Pipeline

1. **Resolve Solana Mint** — Accepts either a raw Base58 Solana mint address or a ticker/symbol (resolved via GeckoTerminal Solana pool search, weighted by real 24h trading volume to avoid illiquid spoof pools).
2. **Inspect On-Chain Authority** — Queries Solana Mainnet RPC (`getAccountInfo` with `jsonParsed`) to inspect live SPL Token vs. Token-2022 program ownership, mint authority, freeze authority, privileged extensions, supply, decimals, and exact slot number.
3. **Fetch CoinGecko / GeckoTerminal Pools & 48h OHLCV** — Pulls token metrics, top Solana DEX pools, verification/social metadata, 48-hour hourly OHLCV candles, and CoinGecko market/sentiment context.
4. **Detect Price / Volume Catalysts ("Why Did It Move?")** — Runs deterministic quantitative anomaly detection over the 48h OHLCV tape and 24h order flow: hourly volume spike multiples vs. median, peak single-hour surge & drawdown with exact UTC timestamps, buy/sell transaction skew, reserve-to-FDV liquidity stress, and on-chain authority flags.
5. **Synthesize Grounded Investment / Risk Memo** — Produces a structured due-diligence report with risk score (0–100), evidence confidence score, 100% citation completeness audit, 1-click Copy Markdown Memo, and downloadable JSON Evidence Bundle.

---

## How Coingecko API is used

GeckoMemo integrates both the **GeckoTerminal Solana DEX API** and the **CoinGecko REST API** with a 60-second TTL cache and exponential retry backoff for HTTP `429` / transient network errors:

- **GeckoTerminal Solana API (`https://api.geckoterminal.com/api/v2/networks/solana/...`):**
  - `GET /networks/solana/trending_pools?page=1` — Powers the live Trending on Solana quick-audit bar.
  - `GET /search/pools?query={q}&network=solana` — Resolves arbitrary Solana token symbols to canonical high-volume Solana mints.
  - `GET /networks/solana/tokens/{mint}?include=top_pools` — Retrieves live spot price, FDV, total pool reserves, 24h volume, and top Solana DEX pools (including 24h buy/sell transaction counts).
  - `GET /networks/solana/tokens/{mint}/info` — Retrieves GeckoTerminal verification status, GT score, categories, and official social links.
  - `GET /networks/solana/pools/{pool}/ohlcv/hour?aggregate=1&limit=48` — Retrieves 48 hourly OHLCV candles used by the catalyst forensics engine to pinpoint exact spike/drawdown hours and volume anomalies.
- **CoinGecko REST API (`https://api.coingecko.com/api/v3/coins/{id}`):**
  - When a token links to a `coingecko_coin_id`, GeckoMemo enriches the memo with CoinGecko market cap rank, 7d/30d performance, ATH distance, categories, and community sentiment.
  - Supports an optional BYO CoinGecko Demo (`x-cg-demo-api-key`) or Pro (`x-cg-pro-api-key`) API key via the in-app **API Settings** modal (stored strictly in browser `localStorage`) or `COINGECKO_API_KEY` environment variable in the CLI.

Data provided by [CoinGecko API](https://www.coingecko.com/en/api) and [GeckoTerminal](https://www.geckoterminal.com).

---

## How Solana is used

GeckoMemo directly queries **Solana Mainnet** via JSON-RPC (`https://solana-rpc.publicnode.com`, CORS-enabled for static browser hosting) using `getAccountInfo` with `encoding: "jsonParsed"` on the resolved SPL / Token-2022 mint account:

- Detects **SPL Token** (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) vs. **Token-2022** (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`).
- Audits whether **Mint Authority** and **Freeze Authority** are revoked (`null`) or still active.
- Flags privileged **Token-2022 extensions** (`permanentDelegate`, `transferFeeConfig`, `transferHook`, `defaultAccountState`).
- Records the exact **Solana Slot (`context.slot`)** and attaches it as a verifiable `[Solana Slot #...]` citation badge on every on-chain claim in the memo.

---

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Run the Web Agent Console locally

```bash
npm run dev
```

Open the local Vite URL, paste any Solana mint address or symbol (or click a live trending Solana token), and click **Run Research Agent**.

### 3. Run the Autonomous Node CLI Agent

```bash
# Output a cited Markdown due-diligence memo to stdout
npm run agent -- BONK

# Output a full JSON Evidence Bundle (including raw fetched snapshots & trace)
npm run agent -- DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 --json

# Save the memo directly to a file
npm run agent -- JUP --out memo-jup.md
```

Optional environment variables (see `.env.example`):

```bash
COINGECKO_API_KEY=
COINGECKO_API_TIER=demo
SOLANA_RPC_URL=
```

### 4. Run Tests & Production Build

```bash
npm test
npm run build
```
