import {
  DEFAULT_SOLANA_RPC_URL,
  extractMintFromRelationshipId,
  fetchCoingeckoCoin,
  fetchPoolOhlcv48h,
  fetchSolanaMintAccount,
  fetchTokenInfo,
  fetchTokenWithTopPools,
  searchSolanaPools,
  type GeckoTerminalPoolItem,
} from './apiClient.ts';
import {
  detectCatalysts,
  parseOhlcvCandles,
  parseSolanaAccountInfo,
  shortenAddress,
  synthesizeMemo,
  validateMemoCitations,
} from './memoEngine.ts';
import type {
  AgentConfig,
  AgentStepId,
  AgentStepTrace,
  CitationRecord,
  CoingeckoCoinSnapshot,
  MemoReport,
  PoolSummary,
  TokenOverview,
} from './types.ts';

const SOLANA_MINT_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isLikelySolanaAddress(input: string): boolean {
  return SOLANA_MINT_REGEX.test(input.trim());
}

function createInitialTrace(): AgentStepTrace[] {
  return [
    {
      id: 'resolve_mint',
      stepNumber: 1,
      title: 'Resolve Solana Mint',
      status: 'pending',
      startedAt: null,
      completedAt: null,
      durationMs: null,
      summary: 'Validate Base58 mint address or resolve symbol via GeckoTerminal Solana search.',
    },
    {
      id: 'inspect_onchain',
      stepNumber: 2,
      title: 'Inspect On-Chain Authority',
      status: 'pending',
      startedAt: null,
      completedAt: null,
      durationMs: null,
      summary: 'Query Solana Mainnet RPC getAccountInfo (jsonParsed) for mint/freeze authority & extensions.',
    },
    {
      id: 'fetch_market_data',
      stepNumber: 3,
      title: 'Fetch CoinGecko / GeckoTerminal Pools & 48h OHLCV',
      status: 'pending',
      startedAt: null,
      completedAt: null,
      durationMs: null,
      summary: 'Retrieve top Solana pools, token metadata, 48h hourly OHLCV candles, and CoinGecko market context.',
    },
    {
      id: 'detect_catalysts',
      stepNumber: 4,
      title: 'Detect Price / Volume Catalysts',
      status: 'pending',
      startedAt: null,
      completedAt: null,
      durationMs: null,
      summary: 'Run quantitative anomaly detection for hourly volume spikes, surges/drawdowns, and buy/sell skew.',
    },
    {
      id: 'synthesize_memo',
      stepNumber: 5,
      title: 'Synthesize Grounded Investment / Risk Memo',
      status: 'pending',
      startedAt: null,
      completedAt: null,
      durationMs: null,
      summary: 'Compile cited due-diligence memo, verify 100% citation completeness, and build exportable bundle.',
    },
  ];
}

function mapPoolSummary(pool: GeckoTerminalPoolItem): PoolSummary {
  const buys24h = Number(pool.attributes.transactions?.h24?.buys ?? 0) || 0;
  const sells24h = Number(pool.attributes.transactions?.h24?.sells ?? 0) || 0;
  const totalTx = buys24h + sells24h;
  return {
    address: pool.attributes.address,
    name: pool.attributes.name || 'Solana Pool',
    dex: pool.relationships?.dex?.data?.id || 'solana-dex',
    priceUsd: Number(pool.attributes.base_token_price_usd ?? pool.attributes.token_price_usd ?? 0) || 0,
    reserveUsd: Number(pool.attributes.reserve_in_usd ?? 0) || 0,
    volume24hUsd: Number(pool.attributes.volume_usd?.h24 ?? 0) || 0,
    priceChange1h: Number(pool.attributes.price_change_percentage?.h1 ?? 0) || 0,
    priceChange24h: Number(pool.attributes.price_change_percentage?.h24 ?? 0) || 0,
    buys24h,
    sells24h,
    buyRatioPct: totalTx > 0 ? (buys24h / totalTx) * 100 : 50,
    createdAt: pool.attributes.pool_created_at ?? null,
  };
}

export interface RunAgentOptions {
  config?: AgentConfig;
  onTraceUpdate?: (trace: AgentStepTrace[]) => void;
}

export async function runAutonomousResearch(
  rawQuery: string,
  options?: RunAgentOptions
): Promise<MemoReport> {
  const query = rawQuery.trim();
  if (!query) {
    throw new Error('Please enter a Solana mint address or token symbol.');
  }

  const rpcUrl = options?.config?.solanaRpcUrl?.trim() || DEFAULT_SOLANA_RPC_URL;
  const trace = createInitialTrace();
  const emitTrace = () => options?.onTraceUpdate?.(trace.map((s) => ({ ...s })));

  const startStep = (id: AgentStepId, detail?: string) => {
    const step = trace.find((s) => s.id === id)!;
    step.status = 'running';
    step.startedAt = new Date().toISOString();
    if (detail) step.detail = detail;
    emitTrace();
  };

  const finishStep = (
    id: AgentStepId,
    status: 'completed' | 'warning' | 'error',
    summary: string,
    endpoint?: string,
    detail?: string
  ) => {
    const step = trace.find((s) => s.id === id)!;
    step.status = status;
    step.completedAt = new Date().toISOString();
    step.durationMs = step.startedAt ? Date.now() - new Date(step.startedAt).getTime() : 0;
    step.summary = summary;
    if (endpoint) step.endpoint = endpoint;
    if (detail) step.detail = detail;
    emitTrace();
  };

  emitTrace();
  const citations: Record<string, CitationRecord> = {};

  // STEP 1: Resolve Solana Mint
  startStep('resolve_mint', `Input: ${query}`);
  let mint = query;
  let fallbackPoolAddress: string | null = null;

  if (!isLikelySolanaAddress(query)) {
    const searchRes = await searchSolanaPools(query);
    if (!searchRes.pools.length) {
      finishStep('resolve_mint', 'error', `No Solana pools found matching "${query}".`, searchRes.url);
      throw new Error(`Could not resolve "${query}" to a Solana token mint.`);
    }

    const normalizedQ = query.toLowerCase();
    const ranked = [...searchRes.pools].sort((a, b) => {
      const aReserve = Number(a.attributes.reserve_in_usd ?? 0) || 0;
      const bReserve = Number(b.attributes.reserve_in_usd ?? 0) || 0;
      const aVol = Number(a.attributes.volume_usd?.h24 ?? 0) || 0;
      const bVol = Number(b.attributes.volume_usd?.h24 ?? 0) || 0;
      const aBase = (a.attributes.name || '').split('/')[0]?.trim().toLowerCase() ?? '';
      const bBase = (b.attributes.name || '').split('/')[0]?.trim().toLowerCase() ?? '';
      const aExact = aBase === normalizedQ ? 1 : 0;
      const bExact = bBase === normalizedQ ? 1 : 0;
      // Weight real 24h trading volume heavily and cap reserve contribution to prevent illiquid spoof pools
      const aScore = (aVol * 3 + Math.min(aReserve, Math.max(aVol * 10, 50_000))) * (aExact && aVol >= 500 ? 4 : 1);
      const bScore = (bVol * 3 + Math.min(bReserve, Math.max(bVol * 10, 50_000))) * (bExact && bVol >= 500 ? 4 : 1);
      return bScore - aScore;
    });

    const bestPool = ranked[0];
    const resolvedMint = extractMintFromRelationshipId(bestPool.relationships?.base_token?.data?.id);
    if (!resolvedMint) {
      finishStep('resolve_mint', 'error', `Matched pool ${bestPool.attributes.name} lacked a base token mint.`, searchRes.url);
      throw new Error(`Matched pool for "${query}" did not expose a Solana base token mint.`);
    }
    mint = resolvedMint;
    fallbackPoolAddress = bestPool.attributes.address;
    finishStep(
      'resolve_mint',
      'completed',
      `Resolved "${query}" → ${shortenAddress(mint)} via top pool ${bestPool.attributes.name}.`,
      searchRes.url
    );
  } else {
    finishStep('resolve_mint', 'completed', `Validated Base58 Solana mint ${shortenAddress(mint)}.`);
  }

  // STEP 2: Inspect On-Chain Authority
  startStep('inspect_onchain', `Calling getAccountInfo(jsonParsed) on ${rpcUrl}`);
  const rpcRes = await fetchSolanaMintAccount(mint, rpcUrl);
  if (rpcRes.payload.error || !rpcRes.payload.result?.value) {
    finishStep(
      'inspect_onchain',
      'error',
      rpcRes.payload.error?.message || `Mint account ${shortenAddress(mint)} not found on Solana Mainnet.`,
      rpcRes.url
    );
    throw new Error(
      rpcRes.payload.error?.message || `Solana mint account ${mint} was not found on mainnet.`
    );
  }

  const onChain = parseSolanaAccountInfo(mint, rpcRes.payload);
  const solanaCitationId = 'src-solana-rpc';
  citations[solanaCitationId] = {
    id: solanaCitationId,
    badge: `[Solana Slot #${onChain.slot}]`,
    kind: 'solana_rpc',
    title: `Solana Mainnet RPC getAccountInfo (${onChain.tokenStandard})`,
    url: rpcRes.url,
    fetchedAt: rpcRes.fetchedAt,
    slot: onChain.slot,
    summary: `Owner: ${onChain.tokenStandard} | Mint Authority: ${onChain.mintAuthority ?? 'Revoked'} | Freeze Authority: ${onChain.freezeAuthority ?? 'Revoked'} | Supply: ${onChain.supplyNormalized.toLocaleString('en-US')}`,
    rawSnapshot: {
      slot: onChain.slot,
      mint: onChain.mint,
      ownerProgram: onChain.ownerProgram,
      tokenStandard: onChain.tokenStandard,
      decimals: onChain.decimals,
      supplyRaw: onChain.supplyRaw,
      mintAuthority: onChain.mintAuthority,
      freezeAuthority: onChain.freezeAuthority,
      extensions: onChain.extensions,
    },
  };

  finishStep(
    'inspect_onchain',
    onChain.riskLevel === 'high' ? 'warning' : 'completed',
    `Slot #${onChain.slot}: ${onChain.tokenStandard} | Mint: ${onChain.mintAuthority ? 'ACTIVE' : 'Revoked'} | Freeze: ${onChain.freezeAuthority ? 'ACTIVE' : 'Revoked'}.`,
    rpcRes.url
  );

  // STEP 3: Fetch CoinGecko / GeckoTerminal Pools & 48h OHLCV
  startStep('fetch_market_data', 'Fetching GeckoTerminal token, top pools, info, 48h OHLCV, and CoinGecko market data');

  const tokenRes = await fetchTokenWithTopPools(mint);
  const infoRes = await fetchTokenInfo(mint).catch(() => null);

  const tokenAttrs = tokenRes.payload.data.attributes;
  const infoAttrs = infoRes?.payload.data.attributes;

  const topPools: PoolSummary[] = (tokenRes.payload.included ?? [])
    .filter((item) => item.type === 'pool')
    .map(mapPoolSummary)
    .sort((a, b) => b.reserveUsd - a.reserveUsd);

  const primaryPoolAddress = topPools[0]?.address ?? fallbackPoolAddress;

  const ohlcvRes = primaryPoolAddress
    ? await fetchPoolOhlcv48h(primaryPoolAddress).catch(() => null)
    : null;
  const ohlcv48h = ohlcvRes ? parseOhlcvCandles(ohlcvRes.payload.data.attributes.ohlcv_list ?? []) : [];

  const coingeckoId = tokenAttrs.coingecko_coin_id || infoAttrs?.coingecko_coin_id || null;
  let coingecko: CoingeckoCoinSnapshot | null = null;
  let coingeckoCitationId: string | undefined;

  if (coingeckoId) {
    const cgRes = await fetchCoingeckoCoin(coingeckoId, options?.config).catch(() => null);
    if (cgRes) {
      const cg = cgRes.payload;
      coingecko = {
        id: cg.id,
        name: cg.name,
        symbol: cg.symbol.toUpperCase(),
        marketCapRank: cg.market_cap_rank ?? null,
        sentimentVotesUpPct: cg.sentiment_votes_up_percentage ?? null,
        sentimentVotesDownPct: cg.sentiment_votes_down_percentage ?? null,
        priceChange7dPct: cg.market_data?.price_change_percentage_7d ?? null,
        priceChange30dPct: cg.market_data?.price_change_percentage_30d ?? null,
        athUsd: cg.market_data?.ath?.usd ?? null,
        athChangePct: cg.market_data?.ath_change_percentage?.usd ?? null,
        categories: (cg.categories ?? []).slice(0, 6),
        description: cg.description?.en ? cg.description.en.replace(/<[^>]+>/g, '').slice(0, 420) : null,
        homepage: cg.links?.homepage?.find((u) => Boolean(u)) ?? null,
      };
      coingeckoCitationId = 'src-coingecko-market';
      citations[coingeckoCitationId] = {
        id: coingeckoCitationId,
        badge: '[Coingecko Market]',
        kind: 'coingecko_market',
        title: `CoinGecko Coin Profile (${coingecko.id})`,
        url: cgRes.url,
        fetchedAt: cgRes.fetchedAt,
        summary: `Rank #${coingecko.marketCapRank ?? 'N/A'} | 7d: ${coingecko.priceChange7dPct?.toFixed(2) ?? 'N/A'}% | ATH: $${coingecko.athUsd ?? 'N/A'}`,
        rawSnapshot: coingecko as unknown as Record<string, unknown>,
      };
    }
  }

  const tokenCitationId = 'src-gt-token';
  citations[tokenCitationId] = {
    id: tokenCitationId,
    badge: '[GeckoTerminal Token]',
    kind: 'geckoterminal_token',
    title: `GeckoTerminal Solana Token Snapshot (${tokenAttrs.symbol})`,
    url: tokenRes.url,
    fetchedAt: tokenRes.fetchedAt,
    summary: `Price: $${tokenAttrs.price_usd ?? '0'} | FDV: $${tokenAttrs.fdv_usd ?? 'N/A'} | Reserves: $${tokenAttrs.total_reserve_in_usd ?? '0'}`,
    rawSnapshot: {
      address: tokenAttrs.address,
      name: tokenAttrs.name,
      symbol: tokenAttrs.symbol,
      price_usd: tokenAttrs.price_usd,
      fdv_usd: tokenAttrs.fdv_usd,
      market_cap_usd: tokenAttrs.market_cap_usd,
      total_reserve_in_usd: tokenAttrs.total_reserve_in_usd,
      volume_usd_24h: tokenAttrs.volume_usd?.h24,
      coingecko_coin_id: coingeckoId,
    },
  };

  const infoCitationId = 'src-gt-info';
  citations[infoCitationId] = {
    id: infoCitationId,
    badge: '[GeckoTerminal Info]',
    kind: 'geckoterminal_info',
    title: `GeckoTerminal Token Metadata & Verification (${tokenAttrs.symbol})`,
    url: infoRes?.url ?? `${tokenRes.url.split('?')[0]}/info`,
    fetchedAt: infoRes?.fetchedAt ?? tokenRes.fetchedAt,
    summary: `GT Score: ${infoAttrs?.gt_score ?? 'N/A'} | Verified: ${Boolean(infoAttrs?.gt_verified)}`,
    rawSnapshot: {
      gt_score: infoAttrs?.gt_score ?? null,
      gt_verified: Boolean(infoAttrs?.gt_verified),
      websites: infoAttrs?.websites ?? [],
      twitter_handle: infoAttrs?.twitter_handle ?? null,
      telegram_handle: infoAttrs?.telegram_handle ?? null,
      categories: infoAttrs?.categories ?? [],
    },
  };

  const poolCitationId = 'src-gt-pool';
  const leadPool = topPools[0];
  citations[poolCitationId] = {
    id: poolCitationId,
    badge: '[GeckoTerminal Pool]',
    kind: 'geckoterminal_pool',
    title: `GeckoTerminal Top Solana Pool (${leadPool?.name ?? tokenAttrs.symbol})`,
    url: leadPool
      ? `https://www.geckoterminal.com/solana/pools/${leadPool.address}`
      : tokenRes.url,
    fetchedAt: tokenRes.fetchedAt,
    summary: leadPool
      ? `${leadPool.name} | Reserve: $${leadPool.reserveUsd.toFixed(0)} | 24h Buys/Sells: ${leadPool.buys24h}/${leadPool.sells24h}`
      : 'No top pool available',
    rawSnapshot: (leadPool ?? { poolCount: 0 }) as unknown as Record<string, unknown>,
  };

  const ohlcvCitationId = 'src-gt-ohlcv';
  citations[ohlcvCitationId] = {
    id: ohlcvCitationId,
    badge: '[GeckoTerminal 48h OHLCV]',
    kind: 'geckoterminal_ohlcv',
    title: `GeckoTerminal 48h Hourly OHLCV (${ohlcv48h.length} candles)`,
    url: ohlcvRes?.url ?? tokenRes.url,
    fetchedAt: ohlcvRes?.fetchedAt ?? tokenRes.fetchedAt,
    summary: `${ohlcv48h.length} hourly candles fetched for pool ${shortenAddress(primaryPoolAddress)}`,
    rawSnapshot: {
      poolAddress: primaryPoolAddress,
      candleCount: ohlcv48h.length,
      firstCandle: ohlcv48h[0] ?? null,
      lastCandle: ohlcv48h[ohlcv48h.length - 1] ?? null,
    },
  };

  const tokenOverview: TokenOverview = {
    mint,
    name: tokenAttrs.name || infoAttrs?.name || 'Unknown Token',
    symbol: tokenAttrs.symbol || infoAttrs?.symbol || 'TOKEN',
    decimals: Number(tokenAttrs.decimals ?? onChain.decimals ?? 0),
    imageUrl: tokenAttrs.image_url ?? infoAttrs?.image_url ?? null,
    coingeckoId,
    priceUsd: Number(tokenAttrs.price_usd ?? leadPool?.priceUsd ?? 0) || 0,
    fdvUsd: tokenAttrs.fdv_usd ? Number(tokenAttrs.fdv_usd) : null,
    marketCapUsd: tokenAttrs.market_cap_usd ? Number(tokenAttrs.market_cap_usd) : null,
    totalReserveUsd: Number(tokenAttrs.total_reserve_in_usd ?? leadPool?.reserveUsd ?? 0) || 0,
    volume24hUsd: Number(tokenAttrs.volume_usd?.h24 ?? leadPool?.volume24hUsd ?? 0) || 0,
    gtScore: infoAttrs?.gt_score ?? null,
    gtVerified: Boolean(infoAttrs?.gt_verified),
    websites: infoAttrs?.websites ?? [],
    twitterHandle: infoAttrs?.twitter_handle ?? null,
    telegramHandle: infoAttrs?.telegram_handle ?? null,
    description: infoAttrs?.description ?? coingecko?.description ?? null,
  };

  finishStep(
    'fetch_market_data',
    ohlcv48h.length > 0 ? 'completed' : 'warning',
    `Loaded ${topPools.length} Solana pool(s), ${ohlcv48h.length} hourly OHLCV candles${coingecko ? `, and CoinGecko profile (${coingecko.id})` : ''}.`,
    tokenRes.url
  );

  // STEP 4: Detect Price / Volume Catalysts
  startStep('detect_catalysts', 'Analyzing 48h OHLCV tape, buy/sell imbalance, liquidity depth, and authority state');
  const whyItMoved = detectCatalysts({
    ohlcv48h,
    topPools,
    onChain,
    token: tokenOverview,
    citationIds: {
      solana: solanaCitationId,
      token: tokenCitationId,
      pool: poolCitationId,
      ohlcv: ohlcvCitationId,
      coingecko: coingeckoCitationId,
    },
  });

  finishStep(
    'detect_catalysts',
    'completed',
    `Identified ${whyItMoved.catalysts.length} grounded catalyst(s); peak volume ${whyItMoved.volumeSpikeMultiple.toFixed(1)}x median, 24h flow ${whyItMoved.buySellRatio24h.toFixed(1)}% buys.`
  );

  // STEP 5: Synthesize Grounded Investment / Risk Memo
  startStep('synthesize_memo', 'Compiling cited due-diligence memo and verifying 100% citation integrity');
  const generatedAt = new Date().toISOString();
  const report = synthesizeMemo({
    query,
    generatedAt,
    token: tokenOverview,
    onChain,
    topPools,
    ohlcv48h,
    coingecko,
    whyItMoved,
    citations,
    trace,
    solanaRpcUrl: rpcUrl,
    primaryCitationIds: {
      solana: solanaCitationId,
      token: tokenCitationId,
      info: infoCitationId,
      pool: poolCitationId,
      ohlcv: ohlcvCitationId,
      coingecko: coingeckoCitationId,
    },
  });

  const citationAudit = validateMemoCitations(report);
  finishStep(
    'synthesize_memo',
    citationAudit.valid ? 'completed' : 'warning',
    citationAudit.valid
      ? `Memo synthesized: ${report.verdict.stance} (Risk ${report.verdict.riskScore}/100) with 100% grounded citations (${Object.keys(report.citations).length} evidence sources).`
      : `Memo synthesized with citation warnings (${citationAudit.uncitedClaims.length} uncited claims).`
  );

  // Refresh trace snapshot inside final report
  report.trace = trace.map((s) => ({ ...s }));
  return report;
}
