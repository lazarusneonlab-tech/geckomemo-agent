export type AgentStepId =
  | 'resolve_mint'
  | 'inspect_onchain'
  | 'fetch_market_data'
  | 'detect_catalysts'
  | 'synthesize_memo';

export type AgentStepStatus = 'pending' | 'running' | 'completed' | 'warning' | 'error';

export interface AgentStepTrace {
  id: AgentStepId;
  stepNumber: number;
  title: string;
  status: AgentStepStatus;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  summary: string;
  endpoint?: string;
  detail?: string;
}

export type CitationSourceKind =
  | 'solana_rpc'
  | 'geckoterminal_token'
  | 'geckoterminal_info'
  | 'geckoterminal_pool'
  | 'geckoterminal_ohlcv'
  | 'coingecko_market';

export interface CitationRecord {
  id: string;
  badge: string;
  kind: CitationSourceKind;
  title: string;
  url: string;
  fetchedAt: string;
  slot?: number;
  summary: string;
  rawSnapshot: Record<string, unknown>;
}

export interface CitedMetric {
  label: string;
  value: string;
  rawValue: number | string | boolean | null;
  citationId: string;
  sentiment?: 'positive' | 'neutral' | 'warning' | 'danger';
}

export interface CitedClaim {
  id: string;
  title: string;
  body: string;
  citationIds: string[];
  severity: 'info' | 'positive' | 'warning' | 'critical';
}

export interface OhlcvCandle {
  timestamp: number;
  isoTime: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volumeUsd: number;
  changePct: number;
}

export type CatalystType =
  | 'volume_spike'
  | 'price_surge'
  | 'price_drawdown'
  | 'buy_sell_imbalance'
  | 'liquidity_stress'
  | 'authority_risk'
  | 'volatility_regime';

export interface CatalystEvent {
  id: string;
  type: CatalystType;
  severity: 'low' | 'medium' | 'high' | 'critical';
  headline: string;
  explanation: string;
  timestampIso?: string;
  metricValue: string;
  citationIds: string[];
}

export interface OnChainAuthorityReport {
  mint: string;
  slot: number;
  ownerProgram: string;
  tokenStandard: 'SPL Token' | 'Token-2022' | 'Unknown';
  decimals: number;
  supplyRaw: string;
  supplyNormalized: number;
  isInitialized: boolean;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  extensions: string[];
  riskLevel: 'low' | 'medium' | 'high';
  riskNotes: string[];
}

export interface PoolSummary {
  address: string;
  name: string;
  dex: string;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange1h: number;
  priceChange24h: number;
  buys24h: number;
  sells24h: number;
  buyRatioPct: number;
  createdAt: string | null;
}

export interface CoingeckoCoinSnapshot {
  id: string;
  name: string;
  symbol: string;
  marketCapRank: number | null;
  sentimentVotesUpPct: number | null;
  sentimentVotesDownPct: number | null;
  priceChange7dPct: number | null;
  priceChange30dPct: number | null;
  athUsd: number | null;
  athChangePct: number | null;
  categories: string[];
  description: string | null;
  homepage: string | null;
}

export interface TrendingTokenItem {
  mint: string;
  symbol: string;
  name: string;
  poolAddress: string;
  priceUsd: number;
  priceChange24h: number;
  volume24hUsd: number;
  reserveUsd: number;
}

export interface TokenOverview {
  mint: string;
  name: string;
  symbol: string;
  decimals: number;
  imageUrl: string | null;
  coingeckoId: string | null;
  priceUsd: number;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  totalReserveUsd: number;
  volume24hUsd: number;
  gtScore: number | null;
  gtVerified: boolean;
  websites: string[];
  twitterHandle: string | null;
  telegramHandle: string | null;
  description: string | null;
}

export interface WhyItMovedReport {
  headline: string;
  summary: string;
  catalysts: CatalystEvent[];
  priceChange24hPct: number;
  peakHourIso: string | null;
  peakHourVolumeUsd: number;
  medianHourVolumeUsd: number;
  volumeSpikeMultiple: number;
  maxHourlySurgePct: number;
  maxHourlySurgeIso: string | null;
  maxHourlyDrawdownPct: number;
  maxHourlyDrawdownIso: string | null;
  buySellRatio24h: number;
  buys24h: number;
  sells24h: number;
  citationIds: string[];
}

export interface MemoVerdict {
  stance: 'CONSTRUCTIVE' | 'NEUTRAL / WATCH' | 'ELEVATED RISK' | 'HIGH RISK';
  riskScore: number;
  confidenceScore: number;
  oneLiner: string;
  citationIds: string[];
}

export interface MemoSection {
  id: string;
  heading: string;
  claims: CitedClaim[];
}

export interface MemoReport {
  schemaVersion: '1.0.0';
  generatedAt: string;
  query: string;
  token: TokenOverview;
  verdict: MemoVerdict;
  whyItMoved: WhyItMovedReport;
  onChain: OnChainAuthorityReport;
  topPools: PoolSummary[];
  ohlcv48h: OhlcvCandle[];
  coingecko: CoingeckoCoinSnapshot | null;
  keyMetrics: CitedMetric[];
  memoSections: MemoSection[];
  citations: Record<string, CitationRecord>;
  trace: AgentStepTrace[];
  attribution: {
    coingeckoUrl: string;
    geckoterminalUrl: string;
    solanaRpcUrl: string;
    notice: string;
  };
  markdown: string;
}

export interface AgentConfig {
  coingeckoApiKey?: string;
  coingeckoApiTier?: 'demo' | 'pro';
  solanaRpcUrl?: string;
}
