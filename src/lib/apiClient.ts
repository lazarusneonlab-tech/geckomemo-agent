import type { AgentConfig, TrendingTokenItem } from './types.ts';

export const GECKOTERMINAL_BASE = 'https://api.geckoterminal.com/api/v2';
export const COINGECKO_PUBLIC_BASE = 'https://api.coingecko.com/api/v3';
export const COINGECKO_PRO_BASE = 'https://pro-api.coingecko.com/api/v3';
export const DEFAULT_SOLANA_RPC_URL = 'https://solana-rpc.publicnode.com';

const CACHE_TTL_MS = 60_000;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const responseCache = new Map<string, CacheEntry<unknown>>();

export function clearApiCache(): void {
  responseCache.clear();
}

function getCached<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCached<T>(key: string, value: T, ttlMs = CACHE_TTL_MS): void {
  responseCache.set(key, {
    expiresAt: Date.now() + ttlMs,
    value,
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchJsonWithRetry<T>(
  url: string,
  init?: RequestInit,
  options?: {
    cacheKey?: string;
    maxRetries?: number;
    baseDelayMs?: number;
    ttlMs?: number;
  }
): Promise<{ data: T; fetchedAt: string; fromCache: boolean }> {
  const cacheKey = options?.cacheKey ?? `${init?.method ?? 'GET'}:${url}:${typeof init?.body === 'string' ? init.body : ''}`;
  const cached = getCached<{ data: T; fetchedAt: string }>(cacheKey);
  if (cached) {
    return { ...cached, fromCache: true };
  }

  const maxRetries = options?.maxRetries ?? 3;
  const baseDelayMs = options?.baseDelayMs ?? 900;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, init);
      if (response.status === 429 || response.status >= 500) {
        const retryAfterRaw = response.headers.get('retry-after');
        const retryAfterSec = retryAfterRaw ? Number(retryAfterRaw) : NaN;
        const delay = Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(retryAfterSec * 1000, 8000)
          : baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 250);

        if (attempt < maxRetries) {
          await sleep(delay);
          continue;
        }
        throw new Error(`HTTP ${response.status} from ${url}`);
      }

      if (!response.ok) {
        const bodySnippet = await response.text().catch(() => '');
        throw new Error(`HTTP ${response.status} from ${url}${bodySnippet ? `: ${bodySnippet.slice(0, 140)}` : ''}`);
      }

      const data = (await response.json()) as T;
      const fetchedAt = new Date().toISOString();
      setCached(cacheKey, { data, fetchedAt }, options?.ttlMs ?? CACHE_TTL_MS);
      return { data, fetchedAt, fromCache: false };
    } catch (err) {
      lastError = err;
      const isNetworkTypeError = err instanceof TypeError;
      if ((isNetworkTypeError || String(err).includes('HTTP 429')) && attempt < maxRetries) {
        const delay = baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
        await sleep(delay);
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export interface GeckoTerminalPoolItem {
  id: string;
  type: string;
  attributes: {
    address: string;
    name: string;
    pool_created_at?: string | null;
    base_token_price_usd?: string | null;
    token_price_usd?: string | null;
    fdv_usd?: string | null;
    market_cap_usd?: string | null;
    reserve_in_usd?: string | null;
    price_change_percentage?: {
      m5?: string;
      h1?: string;
      h6?: string;
      h24?: string;
    };
    transactions?: {
      h24?: { buys?: number; sells?: number; buyers?: number; sellers?: number };
      h1?: { buys?: number; sells?: number };
    };
    volume_usd?: {
      h1?: string;
      h6?: string;
      h24?: string;
    };
  };
  relationships?: {
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
}

export interface GeckoTerminalTokenResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      address: string;
      name: string;
      symbol: string;
      decimals: number;
      image_url?: string | null;
      coingecko_coin_id?: string | null;
      total_supply?: string | null;
      normalized_total_supply?: string | null;
      price_usd?: string | null;
      fdv_usd?: string | null;
      total_reserve_in_usd?: string | null;
      volume_usd?: { h24?: string };
      market_cap_usd?: string | null;
    };
  };
  included?: GeckoTerminalPoolItem[];
}

export interface GeckoTerminalTokenInfoResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      address: string;
      name: string;
      symbol: string;
      decimals: number;
      image_url?: string | null;
      coingecko_coin_id?: string | null;
      websites?: string[];
      discord_url?: string | null;
      telegram_handle?: string | null;
      twitter_handle?: string | null;
      description?: string | null;
      gt_score?: number | null;
      gt_verified?: boolean;
      categories?: string[];
      mint_authority?: string | null;
      freeze_authority?: string | null;
      is_honeypot?: boolean | null;
    };
  };
}

export interface GeckoTerminalOhlcvResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      ohlcv_list: [number, number, number, number, number, number][];
    };
  };
}

export interface GeckoTerminalSearchPoolsResponse {
  data: GeckoTerminalPoolItem[];
}

export interface SolanaRpcAccountResponse {
  jsonrpc: string;
  id: number;
  result?: {
    context?: {
      slot: number;
    };
    value?: {
      owner: string;
      lamports: number;
      data?: {
        program?: string;
        parsed?: {
          type?: string;
          info?: {
            decimals?: number;
            freezeAuthority?: string | null;
            isInitialized?: boolean;
            mintAuthority?: string | null;
            supply?: string;
            extensions?: Array<{ extension?: string; state?: Record<string, unknown> }>;
          };
        };
      };
    } | null;
  };
  error?: {
    code: number;
    message: string;
  };
}

export interface CoingeckoCoinApiResponse {
  id: string;
  symbol: string;
  name: string;
  market_cap_rank?: number | null;
  sentiment_votes_up_percentage?: number | null;
  sentiment_votes_down_percentage?: number | null;
  categories?: string[];
  description?: { en?: string };
  links?: { homepage?: string[] };
  market_data?: {
    price_change_percentage_7d?: number | null;
    price_change_percentage_30d?: number | null;
    ath?: { usd?: number | null };
    ath_change_percentage?: { usd?: number | null };
  };
}

export function extractMintFromRelationshipId(relId?: string): string | null {
  if (!relId) return null;
  const parts = relId.split('_');
  return parts.length >= 2 ? parts.slice(1).join('_') : relId;
}

export async function fetchTrendingSolanaPools(): Promise<{
  items: TrendingTokenItem[];
  url: string;
  fetchedAt: string;
}> {
  const url = `${GECKOTERMINAL_BASE}/networks/solana/trending_pools?page=1`;
  const { data, fetchedAt } = await fetchJsonWithRetry<GeckoTerminalSearchPoolsResponse>(url, {
    headers: { Accept: 'application/json' },
  });

  const seen = new Set<string>();
  const items: TrendingTokenItem[] = [];

  for (const pool of data.data ?? []) {
    const mint = extractMintFromRelationshipId(pool.relationships?.base_token?.data?.id);
    if (!mint || seen.has(mint)) continue;
    seen.add(mint);

    const rawName = pool.attributes.name || 'Unknown / SOL';
    const symbol = rawName.split('/')[0]?.trim() || 'TOKEN';
    items.push({
      mint,
      symbol,
      name: rawName,
      poolAddress: pool.attributes.address,
      priceUsd: Number(pool.attributes.base_token_price_usd ?? 0) || 0,
      priceChange24h: Number(pool.attributes.price_change_percentage?.h24 ?? 0) || 0,
      volume24hUsd: Number(pool.attributes.volume_usd?.h24 ?? 0) || 0,
      reserveUsd: Number(pool.attributes.reserve_in_usd ?? 0) || 0,
    });
    if (items.length >= 10) break;
  }

  return { items, url, fetchedAt };
}

export async function searchSolanaPools(query: string): Promise<{
  pools: GeckoTerminalPoolItem[];
  url: string;
  fetchedAt: string;
}> {
  const url = `${GECKOTERMINAL_BASE}/search/pools?query=${encodeURIComponent(query)}&network=solana`;
  const { data, fetchedAt } = await fetchJsonWithRetry<GeckoTerminalSearchPoolsResponse>(url, {
    headers: { Accept: 'application/json' },
  });
  return { pools: data.data ?? [], url, fetchedAt };
}

export async function fetchTokenWithTopPools(mint: string): Promise<{
  payload: GeckoTerminalTokenResponse;
  url: string;
  fetchedAt: string;
}> {
  const url = `${GECKOTERMINAL_BASE}/networks/solana/tokens/${encodeURIComponent(mint)}?include=top_pools`;
  const { data, fetchedAt } = await fetchJsonWithRetry<GeckoTerminalTokenResponse>(url, {
    headers: { Accept: 'application/json' },
  });
  return { payload: data, url, fetchedAt };
}

export async function fetchTokenInfo(mint: string): Promise<{
  payload: GeckoTerminalTokenInfoResponse;
  url: string;
  fetchedAt: string;
}> {
  const url = `${GECKOTERMINAL_BASE}/networks/solana/tokens/${encodeURIComponent(mint)}/info`;
  const { data, fetchedAt } = await fetchJsonWithRetry<GeckoTerminalTokenInfoResponse>(url, {
    headers: { Accept: 'application/json' },
  });
  return { payload: data, url, fetchedAt };
}

export async function fetchPoolOhlcv48h(poolAddress: string): Promise<{
  payload: GeckoTerminalOhlcvResponse;
  url: string;
  fetchedAt: string;
}> {
  const url = `${GECKOTERMINAL_BASE}/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/hour?aggregate=1&limit=48`;
  const { data, fetchedAt } = await fetchJsonWithRetry<GeckoTerminalOhlcvResponse>(url, {
    headers: { Accept: 'application/json' },
  });
  return { payload: data, url, fetchedAt };
}

export async function fetchSolanaMintAccount(
  mint: string,
  rpcUrl = DEFAULT_SOLANA_RPC_URL
): Promise<{
  payload: SolanaRpcAccountResponse;
  url: string;
  fetchedAt: string;
}> {
  const targetUrl = rpcUrl.trim() || DEFAULT_SOLANA_RPC_URL;
  const { data, fetchedAt } = await fetchJsonWithRetry<SolanaRpcAccountResponse>(
    targetUrl,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getAccountInfo',
        params: [mint, { encoding: 'jsonParsed' }],
      }),
    },
    { cacheKey: `solana-rpc:${targetUrl}:getAccountInfo:${mint}` }
  );
  return { payload: data, url: targetUrl, fetchedAt };
}

export async function fetchCoingeckoCoin(
  coinId: string,
  config?: AgentConfig
): Promise<{
  payload: CoingeckoCoinApiResponse;
  url: string;
  fetchedAt: string;
}> {
  const apiKey = config?.coingeckoApiKey?.trim();
  const tier = config?.coingeckoApiTier === 'pro' ? 'pro' : 'demo';
  const baseUrl = apiKey && tier === 'pro' ? COINGECKO_PRO_BASE : COINGECKO_PUBLIC_BASE;
  const url = `${baseUrl}/coins/${encodeURIComponent(coinId)}?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false`;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey) {
    headers[tier === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = apiKey;
  }

  const { data, fetchedAt } = await fetchJsonWithRetry<CoingeckoCoinApiResponse>(
    url,
    { headers },
    { maxRetries: 2, baseDelayMs: 1000 }
  );
  return { payload: data, url, fetchedAt };
}
