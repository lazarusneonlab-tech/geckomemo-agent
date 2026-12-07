import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  Flame,
  Play,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { runAutonomousResearch } from './lib/agentPipeline.ts';
import { fetchTrendingSolanaPools } from './lib/apiClient.ts';
import { formatCompactNumber, formatPct, formatUsd, shortenAddress } from './lib/memoEngine.ts';
import type {
  AgentConfig,
  AgentStepTrace,
  CitationRecord,
  MemoReport,
  TrendingTokenItem,
} from './lib/types.ts';
import { AgentTracePanel } from './components/AgentTracePanel.tsx';
import { CitationBadge } from './components/CitationBadge.tsx';
import { OhlcvChart } from './components/OhlcvChart.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';

const STORAGE_KEY = 'geckomemo_agent_config_v1';

const QUICK_PICKS = [
  { label: 'BONK', query: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { label: 'JUP', query: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { label: 'WIF', query: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' },
  { label: 'POPCAT', query: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr' },
];

function loadConfig(): AgentConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as AgentConfig;
  } catch {
    return {};
  }
}

export default function App() {
  const [config, setConfig] = useState<AgentConfig>(() => loadConfig());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [query, setQuery] = useState('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263');
  const [trending, setTrending] = useState<TrendingTokenItem[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(true);

  const [isRunning, setIsRunning] = useState(false);
  const [trace, setTrace] = useState<AgentStepTrace[]>([]);
  const [report, setReport] = useState<MemoReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<CitationRecord | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);

  const evidenceRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchTrendingSolanaPools()
      .then((res) => {
        if (!cancelled) setTrending(res.items.slice(0, 6));
      })
      .catch(() => {
        // Non-blocking: quick picks remain available
      })
      .finally(() => {
        if (!cancelled) setTrendingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveConfig = (next: AgentConfig) => {
    setConfig(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleRunAgent = async (targetQuery?: string) => {
    const q = (targetQuery ?? query).trim();
    if (!q || isRunning) return;
    if (targetQuery) setQuery(targetQuery);

    setIsRunning(true);
    setError(null);
    setActiveCitation(null);

    try {
      const result = await runAutonomousResearch(q, {
        config,
        onTraceUpdate: (nextTrace) => setTrace(nextTrace),
      });
      setReport(result);
      const firstCitation = Object.values(result.citations)[0] ?? null;
      setActiveCitation(firstCitation);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRunning(false);
    }
  };

  const handleSelectCitation = (citation: CitationRecord) => {
    setActiveCitation(citation);
    evidenceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleCopyMarkdown = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report.markdown);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      // fallback
    }
  };

  const handleDownloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `geckomemo-${report.token.symbol.toLowerCase()}-${report.generatedAt.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const verdictStyle =
    report?.verdict.stance === 'CONSTRUCTIVE'
      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
      : report?.verdict.stance === 'NEUTRAL / WATCH'
        ? 'border-sky-500/40 bg-sky-500/10 text-sky-300'
        : report?.verdict.stance === 'ELEVATED RISK'
          ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
          : 'border-rose-500/40 bg-rose-500/10 text-rose-300';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-50">GeckoMemo</h1>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  AUTONOMOUS SOLANA AGENT
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Token Due-Diligence &amp; &ldquo;Why Did It Move?&rdquo; Forensics · 100% Grounded Citations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300 transition"
            >
              Powered by CoinGecko API
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-700 hover:bg-slate-800 transition cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5 text-slate-400" />
              <span>{config.coingeckoApiKey ? 'BYO Key Active' : 'API Settings'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {/* Search & Autonomous Launcher */}
        <section className="rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-900/90 to-slate-900/40 p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-50">
                Launch Autonomous Token Investigation
              </h2>
              <p className="text-xs text-slate-400">
                Enter any Solana mint address or symbol. The agent resolves the mint, audits Solana RPC authorities, pulls 48h OHLCV &amp; CoinGecko market data, detects catalysts, and synthesizes a cited memo.
              </p>
            </div>
            <div className="font-mono text-[11px] text-slate-400">
              CLI: <code className="rounded bg-slate-950 px-1.5 py-0.5 text-emerald-300">npm run agent -- BONK</code>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRunAgent();
            }}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Paste Solana mint address or symbol (e.g. BONK, JUP, WIF, DezX...B263)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pl-10 pr-4 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isRunning || !query.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/15 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 transition cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              {isRunning ? 'Investigating…' : 'Run Research Agent'}
            </button>
          </form>

          {/* Quick Picks + Live Trending Solana Tokens */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Quick Audit:
            </span>
            {QUICK_PICKS.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={isRunning}
                onClick={() => handleRunAgent(item.query)}
                className="rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-1 font-mono text-xs text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300 transition cursor-pointer disabled:opacity-50"
              >
                ${item.label}
              </button>
            ))}

            <span className="ml-2 inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-amber-400/90">
              <Flame className="h-3.5 w-3.5" />
              Trending on GeckoTerminal:
            </span>
            {trendingLoading ? (
              <span className="text-xs text-slate-500">Loading live Solana pools…</span>
            ) : (
              trending.map((t) => (
                <button
                  key={t.mint}
                  type="button"
                  disabled={isRunning}
                  onClick={() => handleRunAgent(t.mint)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-1 font-mono text-xs text-slate-300 hover:border-amber-500/40 hover:text-amber-200 transition cursor-pointer disabled:opacity-50"
                >
                  <span>{t.symbol}</span>
                  <span className={t.priceChange24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    {formatPct(t.priceChange24h)}
                  </span>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Error Banner */}
        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
            <div>
              <p className="font-semibold text-rose-100">Agent Pipeline Error</p>
              <p className="mt-0.5 text-xs text-rose-200/80">{error}</p>
            </div>
          </div>
        )}

        {/* Live Agent Execution Trace */}
        <AgentTracePanel trace={trace} isRunning={isRunning} />

        {/* Synthesized Grounded Memo */}
        {report && (
          <div className="space-y-6">
            {/* Verdict & Export Header */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {report.token.imageUrl && (
                      <img
                        src={report.token.imageUrl}
                        alt={report.token.symbol}
                        className="h-9 w-9 rounded-full border border-slate-700 bg-slate-950 object-cover"
                      />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-bold text-slate-50">
                          {report.token.name}{' '}
                          <span className="font-mono text-emerald-400">({report.token.symbol})</span>
                        </h2>
                        <span className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${verdictStyle}`}>
                          {report.verdict.stance} · RISK {report.verdict.riskScore}/100
                        </span>
                      </div>
                      <p className="font-mono text-xs text-slate-400">
                        Mint: {report.token.mint} · Confidence: {report.verdict.confidenceScore}% · Generated {report.generatedAt.slice(0, 19).replace('T', ' ')} UTC
                      </p>
                    </div>
                  </div>
                  <p className="max-w-3xl text-sm text-slate-200 leading-relaxed">
                    {report.verdict.oneLiner}{' '}
                    <span className="inline-flex flex-wrap gap-1 ml-1">
                      {report.verdict.citationIds.map((cid) => (
                        <CitationBadge
                          key={cid}
                          citationId={cid}
                          citations={report.citations}
                          onSelect={handleSelectCitation}
                          active={activeCitation?.id === cid}
                        />
                      ))}
                    </span>
                  </p>
                </div>

                {/* Export Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 transition cursor-pointer"
                  >
                    {copiedMd ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedMd ? 'Copied Markdown' : 'Copy Markdown Memo'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download JSON Evidence
                  </button>
                </div>
              </div>

              {/* Mandatory Visible Attribution Next to Data/Memo */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-400">
                <span>
                  Market, pool &amp; OHLCV data provided by{' '}
                  <a
                    href="https://www.coingecko.com/en/api"
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-400 underline decoration-emerald-500/40 hover:text-emerald-300"
                  >
                    CoinGecko API
                  </a>{' '}
                  &amp;{' '}
                  <a
                    href="https://www.geckoterminal.com"
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-400 underline decoration-emerald-500/40 hover:text-emerald-300"
                  >
                    GeckoTerminal
                  </a>
                  . On-chain authorities verified live via Solana Mainnet RPC.
                </span>
                <span className="font-mono text-emerald-300/90">
                  100% Grounded · {Object.keys(report.citations).length} Evidence Sources
                </span>
              </div>
            </section>

            {/* Key Grounded Metrics Grid */}
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {report.keyMetrics.map((metric) => (
                <div
                  key={metric.label}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 flex flex-col justify-between gap-2"
                >
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    {metric.label}
                  </span>
                  <div
                    className={`font-mono text-lg font-bold ${
                      metric.sentiment === 'positive'
                        ? 'text-emerald-400'
                        : metric.sentiment === 'danger'
                          ? 'text-rose-400'
                          : metric.sentiment === 'warning'
                            ? 'text-amber-300'
                            : 'text-slate-100'
                    }`}
                  >
                    {metric.value}
                  </div>
                  <div>
                    <CitationBadge
                      citationId={metric.citationId}
                      citations={report.citations}
                      onSelect={handleSelectCitation}
                      active={activeCitation?.id === metric.citationId}
                    />
                  </div>
                </div>
              ))}
            </section>

            {/* Why Did It Move? + 48h OHLCV Chart */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-100">
                    Why Did It Move? — 48h Quantitative Catalyst Breakdown
                  </h3>
                </div>
                <div className="flex flex-wrap gap-1">
                  {report.whyItMoved.citationIds.map((cid) => (
                    <CitationBadge
                      key={cid}
                      citationId={cid}
                      citations={report.citations}
                      onSelect={handleSelectCitation}
                      active={activeCitation?.id === cid}
                    />
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                <p className="text-sm font-semibold text-emerald-200">{report.whyItMoved.headline}</p>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">{report.whyItMoved.summary}</p>
              </div>

              <OhlcvChart
                candles={report.ohlcv48h}
                peakHourIso={report.whyItMoved.peakHourIso}
                maxSurgeIso={report.whyItMoved.maxHourlySurgeIso}
                maxDrawdownIso={report.whyItMoved.maxHourlyDrawdownIso}
                citations={report.citations}
                onSelectCitation={handleSelectCitation}
              />

              <div className="grid gap-3 md:grid-cols-2">
                {report.whyItMoved.catalysts.map((cat) => (
                  <div
                    key={cat.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100">{cat.headline}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                          cat.severity === 'critical'
                            ? 'bg-rose-500/15 text-rose-300'
                            : cat.severity === 'high'
                              ? 'bg-amber-500/15 text-amber-300'
                              : cat.severity === 'medium'
                                ? 'bg-sky-500/15 text-sky-300'
                                : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {cat.metricValue}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{cat.explanation}</p>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {cat.citationIds.map((cid) => (
                        <CitationBadge
                          key={cid}
                          citationId={cid}
                          citations={report.citations}
                          onSelect={handleSelectCitation}
                          active={activeCitation?.id === cid}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Full Grounded Investment / Risk Memo + On-Chain & Pools */}
            <div className="grid gap-6 lg:grid-cols-3">
              {/* Left 2 cols: Synthesized Memo Sections */}
              <div className="space-y-4 lg:col-span-2">
                <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6 space-y-5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-emerald-400" />
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-100">
                      Grounded Due-Diligence Memo
                    </h3>
                  </div>

                  {report.memoSections.map((section) => (
                    <div key={section.id} className="space-y-2.5 border-t border-slate-800/80 pt-4 first:border-t-0 first:pt-0">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                        {section.heading}
                      </h4>
                      <div className="space-y-2.5">
                        {section.claims.map((claim) => (
                          <div
                            key={claim.id}
                            className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5"
                          >
                            <p className="text-xs font-semibold text-slate-100">{claim.title}</p>
                            <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                              {claim.body}{' '}
                              <span className="inline-flex flex-wrap gap-1 ml-1">
                                {claim.citationIds.map((cid) => (
                                  <CitationBadge
                                    key={cid}
                                    citationId={cid}
                                    citations={report.citations}
                                    onSelect={handleSelectCitation}
                                    active={activeCitation?.id === cid}
                                  />
                                ))}
                              </span>
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </section>

                {/* Top Solana Pools Table */}
                {report.topPools.length > 0 && (
                  <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Top Solana DEX Pools
                      </h3>
                      <CitationBadge
                        citationId="src-gt-pool"
                        citations={report.citations}
                        onSelect={handleSelectCitation}
                      />
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left font-mono text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                            <th className="pb-2 pr-3">Pool</th>
                            <th className="pb-2 pr-3">Reserve</th>
                            <th className="pb-2 pr-3">24h Vol</th>
                            <th className="pb-2 pr-3">24h Chg</th>
                            <th className="pb-2">24h Buys / Sells</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {report.topPools.slice(0, 5).map((pool) => (
                            <tr key={pool.address} className="text-slate-200">
                              <td className="py-2.5 pr-3">
                                <a
                                  href={`https://www.geckoterminal.com/solana/pools/${pool.address}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-emerald-300 hover:underline"
                                >
                                  {pool.name}
                                </a>
                                <div className="text-[10px] text-slate-500">{pool.dex}</div>
                              </td>
                              <td className="py-2.5 pr-3">{formatUsd(pool.reserveUsd)}</td>
                              <td className="py-2.5 pr-3">{formatUsd(pool.volume24hUsd)}</td>
                              <td
                                className={`py-2.5 pr-3 ${
                                  pool.priceChange24h >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {formatPct(pool.priceChange24h)}
                              </td>
                              <td className="py-2.5">
                                <span className="text-emerald-400">{formatCompactNumber(pool.buys24h)}</span>
                                {' / '}
                                <span className="text-rose-400">{formatCompactNumber(pool.sells24h)}</span>
                                <span className="ml-1.5 text-[10px] text-slate-400">
                                  ({pool.buyRatioPct.toFixed(0)}% B)
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
              </div>

              {/* Right Col: On-Chain Audit + Interactive Evidence Inspector */}
              <div className="space-y-4">
                <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {report.onChain.riskLevel === 'low' ? (
                        <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <ShieldAlert className="h-4 w-4 text-rose-400" />
                      )}
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                        Solana On-Chain Audit
                      </h3>
                    </div>
                    <CitationBadge
                      citationId="src-solana-rpc"
                      citations={report.citations}
                      onSelect={handleSelectCitation}
                    />
                  </div>

                  <dl className="space-y-2 font-mono text-xs">
                    <div className="flex justify-between gap-2 border-b border-slate-800/70 pb-1.5">
                      <dt className="text-slate-400">Standard</dt>
                      <dd className="text-slate-100">{report.onChain.tokenStandard}</dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-slate-800/70 pb-1.5">
                      <dt className="text-slate-400">Verified Slot</dt>
                      <dd className="text-violet-300">#{report.onChain.slot}</dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-slate-800/70 pb-1.5">
                      <dt className="text-slate-400">Mint Authority</dt>
                      <dd className={report.onChain.mintAuthority ? 'text-rose-400' : 'text-emerald-400'}>
                        {shortenAddress(report.onChain.mintAuthority)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-slate-800/70 pb-1.5">
                      <dt className="text-slate-400">Freeze Authority</dt>
                      <dd className={report.onChain.freezeAuthority ? 'text-rose-400' : 'text-emerald-400'}>
                        {shortenAddress(report.onChain.freezeAuthority)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-slate-800/70 pb-1.5">
                      <dt className="text-slate-400">On-Chain Supply</dt>
                      <dd className="text-slate-100">{formatCompactNumber(report.onChain.supplyNormalized)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Extensions</dt>
                      <dd className="text-slate-200 text-right">
                        {report.onChain.extensions.length > 0 ? report.onChain.extensions.join(', ') : 'None'}
                      </dd>
                    </div>
                  </dl>
                </section>

                {/* Interactive Citation / Evidence Inspector */}
                <section
                  ref={evidenceRef}
                  className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-emerald-400" />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                      Evidence &amp; Citation Inspector
                    </h3>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {Object.values(report.citations).map((cit) => (
                      <CitationBadge
                        key={cit.id}
                        citationId={cit.id}
                        citations={report.citations}
                        onSelect={setActiveCitation}
                        active={activeCitation?.id === cit.id}
                      />
                    ))}
                  </div>

                  {activeCitation && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-slate-100">{activeCitation.title}</p>
                          <p className="font-mono text-[10px] text-slate-400">
                            Fetched: {activeCitation.fetchedAt}
                          </p>
                        </div>
                        <a
                          href={activeCitation.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[10px] text-emerald-300 hover:bg-slate-800"
                        >
                          Source
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                      <p className="text-[11px] text-slate-300">{activeCitation.summary}</p>
                      <pre className="max-h-56 overflow-auto rounded-lg border border-slate-800/80 bg-slate-900/80 p-2.5 font-mono text-[10px] text-slate-300">
                        {JSON.stringify(activeCitation.rawSnapshot, null, 2)}
                      </pre>
                    </div>
                  )}
                </section>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer with Mandatory CoinGecko & GeckoTerminal Attribution */}
      <footer className="mt-12 border-t border-slate-800/80 bg-slate-950/90 py-5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-slate-400 sm:flex-row sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-200">GeckoMemo</span>
            <span>·</span>
            <span>
              Market &amp; DEX data powered by{' '}
              <a
                href="https://www.coingecko.com/en/api"
                target="_blank"
                rel="noreferrer"
                className="text-emerald-400 hover:underline"
              >
                CoinGecko API
              </a>{' '}
              &amp;{' '}
              <a
                href="https://www.geckoterminal.com"
                target="_blank"
                rel="noreferrer"
                className="text-emerald-400 hover:underline"
              >
                GeckoTerminal
              </a>
            </span>
          </div>
          <div className="font-mono text-[11px] text-slate-500">
            Solana RPC: solana-rpc.publicnode.com · Zero hallucinated figures
          </div>
        </div>
      </footer>

      <SettingsModal
        open={settingsOpen}
        config={config}
        onSave={handleSaveConfig}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
