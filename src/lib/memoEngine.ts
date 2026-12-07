import type {
  AgentStepTrace,
  CatalystEvent,
  CitationRecord,
  CitedClaim,
  CitedMetric,
  CoingeckoCoinSnapshot,
  MemoReport,
  MemoSection,
  MemoVerdict,
  OhlcvCandle,
  OnChainAuthorityReport,
  PoolSummary,
  TokenOverview,
  WhyItMovedReport,
} from './types.ts';
import type { SolanaRpcAccountResponse } from './apiClient.ts';

export const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'N/A';
  const abs = Math.abs(value);
  if (abs === 0) return '$0.00';
  if (abs < 0.0001) return `$${value.toExponential(3)}`;
  if (abs < 0.01) return `$${value.toFixed(6)}`;
  if (abs < 1) return `$${value.toFixed(4)}`;
  if (abs < 1_000) return `$${value.toFixed(2)}`;
  if (abs < 1_000_000) return `$${(value / 1_000).toFixed(2)}K`;
  if (abs < 1_000_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  return `$${(value / 1_000_000_000).toFixed(2)}B`;
}

export function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'N/A';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return 'N/A';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000_000) return `${(value / 1_000_000_000_000).toFixed(2)}T`;
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(2)}K`;
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function shortenAddress(addr: string | null | undefined): string {
  if (!addr) return 'Revoked (null)';
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function parseSolanaAccountInfo(
  mint: string,
  rpcPayload: SolanaRpcAccountResponse
): OnChainAuthorityReport {
  const slot = rpcPayload.result?.context?.slot ?? 0;
  const value = rpcPayload.result?.value;
  const ownerProgram = value?.owner ?? 'Unknown';
  const info = value?.data?.parsed?.info;

  const tokenStandard: OnChainAuthorityReport['tokenStandard'] =
    ownerProgram === SPL_TOKEN_PROGRAM_ID
      ? 'SPL Token'
      : ownerProgram === TOKEN_2022_PROGRAM_ID
        ? 'Token-2022'
        : 'Unknown';

  const decimals = Number(info?.decimals ?? 0);
  const supplyRaw = String(info?.supply ?? '0');
  const supplyNormalized = Number(supplyRaw) / Math.pow(10, decimals);
  const isInitialized = Boolean(info?.isInitialized);
  const mintAuthority = info?.mintAuthority ?? null;
  const freezeAuthority = info?.freezeAuthority ?? null;
  const extensions = (info?.extensions ?? [])
    .map((ext) => ext.extension)
    .filter((name): name is string => Boolean(name));

  const riskNotes: string[] = [];
  let riskScore = 0;

  if (mintAuthority) {
    riskScore += 45;
    riskNotes.push(`Active mint authority (${shortenAddress(mintAuthority)}) can inflate supply.`);
  } else {
    riskNotes.push('Mint authority is revoked (fixed supply on-chain).');
  }

  if (freezeAuthority) {
    riskScore += 35;
    riskNotes.push(`Active freeze authority (${shortenAddress(freezeAuthority)}) can freeze holder token accounts.`);
  } else {
    riskNotes.push('Freeze authority is revoked (holder accounts cannot be frozen).');
  }

  const riskyExtensions = extensions.filter((ext) =>
    ['permanentDelegate', 'transferFeeConfig', 'transferHook', 'defaultAccountState'].includes(ext)
  );
  if (riskyExtensions.length > 0) {
    riskScore += 25;
    riskNotes.push(`Token-2022 privileged extensions detected: ${riskyExtensions.join(', ')}.`);
  } else if (tokenStandard === 'Token-2022' && extensions.length > 0) {
    riskNotes.push(`Token-2022 extensions active: ${extensions.join(', ')}.`);
  }

  const riskLevel: OnChainAuthorityReport['riskLevel'] =
    riskScore >= 45 ? 'high' : riskScore >= 20 ? 'medium' : 'low';

  return {
    mint,
    slot,
    ownerProgram,
    tokenStandard,
    decimals,
    supplyRaw,
    supplyNormalized: Number.isFinite(supplyNormalized) ? supplyNormalized : 0,
    isInitialized,
    mintAuthority,
    freezeAuthority,
    extensions,
    riskLevel,
    riskNotes,
  };
}

export function parseOhlcvCandles(
  rawOhlcvList: [number, number, number, number, number, number][]
): OhlcvCandle[] {
  return [...rawOhlcvList]
    .filter((row) => Array.isArray(row) && row.length >= 6)
    .sort((a, b) => a[0] - b[0])
    .map(([timestamp, open, high, low, close, volumeUsd]) => {
      const changePct = open > 0 ? ((close - open) / open) * 100 : 0;
      return {
        timestamp,
        isoTime: new Date(timestamp * 1000).toISOString(),
        open,
        high,
        low,
        close,
        volumeUsd,
        changePct,
      };
    });
}

export interface CatalystDetectionInput {
  ohlcv48h: OhlcvCandle[];
  topPools: PoolSummary[];
  onChain: OnChainAuthorityReport;
  token: TokenOverview;
  citationIds: {
    solana: string;
    token: string;
    pool: string;
    ohlcv: string;
    coingecko?: string;
  };
}

export function detectCatalysts(input: CatalystDetectionInput): WhyItMovedReport {
  const { ohlcv48h, topPools, onChain, token, citationIds } = input;
  const primaryPool = topPools[0];

  const volumes = ohlcv48h.map((c) => c.volumeUsd);
  const medianHourVolumeUsd = median(volumes);
  let peakCandle: OhlcvCandle | null = null;
  let maxSurgeCandle: OhlcvCandle | null = null;
  let maxDrawdownCandle: OhlcvCandle | null = null;

  for (const candle of ohlcv48h) {
    if (!peakCandle || candle.volumeUsd > peakCandle.volumeUsd) {
      peakCandle = candle;
    }
    if (!maxSurgeCandle || candle.changePct > maxSurgeCandle.changePct) {
      maxSurgeCandle = candle;
    }
    if (!maxDrawdownCandle || candle.changePct < maxDrawdownCandle.changePct) {
      maxDrawdownCandle = candle;
    }
  }

  const peakHourVolumeUsd = peakCandle?.volumeUsd ?? 0;
  const volumeSpikeMultiple =
    medianHourVolumeUsd > 0 ? peakHourVolumeUsd / medianHourVolumeUsd : peakHourVolumeUsd > 0 ? 1 : 0;

  const maxHourlySurgePct = maxSurgeCandle?.changePct ?? 0;
  const maxHourlyDrawdownPct = maxDrawdownCandle?.changePct ?? 0;

  const buys24h = topPools.reduce((sum, p) => sum + p.buys24h, 0);
  const sells24h = topPools.reduce((sum, p) => sum + p.sells24h, 0);
  const totalTx24h = buys24h + sells24h;
  const buySellRatio24h = totalTx24h > 0 ? (buys24h / totalTx24h) * 100 : 50;
  const priceChange24hPct = primaryPool?.priceChange24h ?? 0;

  const catalysts: CatalystEvent[] = [];

  // 1. Volume Spike detection
  if (peakCandle && volumeSpikeMultiple >= 2.2) {
    catalysts.push({
      id: 'cat-volume-spike',
      type: 'volume_spike',
      severity: volumeSpikeMultiple >= 5 ? 'high' : 'medium',
      headline: `${volumeSpikeMultiple.toFixed(1)}x Hourly Volume Anomaly Detected`,
      explanation: `Hourly trading volume peaked at ${formatUsd(peakHourVolumeUsd)} during ${peakCandle.isoTime.slice(0, 16).replace('T', ' ')} UTC — ${volumeSpikeMultiple.toFixed(1)}x above the 48h median of ${formatUsd(medianHourVolumeUsd)} (candle return ${formatPct(peakCandle.changePct)}).`,
      timestampIso: peakCandle.isoTime,
      metricValue: `${volumeSpikeMultiple.toFixed(1)}x (${formatUsd(peakHourVolumeUsd)})`,
      citationIds: [citationIds.ohlcv],
    });
  }

  // 2. Price Surge detection
  if (maxSurgeCandle && maxHourlySurgePct >= 4) {
    catalysts.push({
      id: 'cat-price-surge',
      type: 'price_surge',
      severity: maxHourlySurgePct >= 12 ? 'high' : 'medium',
      headline: `Sharp +${maxHourlySurgePct.toFixed(2)}% Single-Hour Breakout`,
      explanation: `Strongest upward impulse occurred at ${maxSurgeCandle.isoTime.slice(0, 16).replace('T', ' ')} UTC, climbing from ${formatUsd(maxSurgeCandle.open)} to ${formatUsd(maxSurgeCandle.close)} on ${formatUsd(maxSurgeCandle.volumeUsd)} hourly volume.`,
      timestampIso: maxSurgeCandle.isoTime,
      metricValue: formatPct(maxHourlySurgePct),
      citationIds: [citationIds.ohlcv],
    });
  }

  // 3. Price Drawdown detection
  if (maxDrawdownCandle && maxHourlyDrawdownPct <= -4) {
    catalysts.push({
      id: 'cat-price-drawdown',
      type: 'price_drawdown',
      severity: maxHourlyDrawdownPct <= -12 ? 'critical' : 'high',
      headline: `Acute ${maxHourlyDrawdownPct.toFixed(2)}% Single-Hour Drawdown`,
      explanation: `Steepest sell-off hit at ${maxDrawdownCandle.isoTime.slice(0, 16).replace('T', ' ')} UTC, dropping from ${formatUsd(maxDrawdownCandle.open)} to ${formatUsd(maxDrawdownCandle.close)} on ${formatUsd(maxDrawdownCandle.volumeUsd)} hourly volume.`,
      timestampIso: maxDrawdownCandle.isoTime,
      metricValue: formatPct(maxHourlyDrawdownPct),
      citationIds: [citationIds.ohlcv],
    });
  }

  // 4. Buy/Sell order-flow skew
  if (totalTx24h >= 20 && (buySellRatio24h >= 58 || buySellRatio24h <= 42)) {
    const isBuySkew = buySellRatio24h >= 58;
    catalysts.push({
      id: 'cat-orderflow-skew',
      type: 'buy_sell_imbalance',
      severity: Math.abs(buySellRatio24h - 50) >= 15 ? 'high' : 'medium',
      headline: isBuySkew
        ? `Buy-Side Order-Flow Dominance (${buySellRatio24h.toFixed(1)}% Buys)`
        : `Sell-Side Distribution Pressure (${(100 - buySellRatio24h).toFixed(1)}% Sells)`,
      explanation: `Across top Solana pools over 24h, ${formatCompactNumber(buys24h)} buy transactions vs ${formatCompactNumber(sells24h)} sell transactions produced a ${buySellRatio24h.toFixed(1)}% / ${(100 - buySellRatio24h).toFixed(1)}% split.`,
      metricValue: `${buySellRatio24h.toFixed(1)}% Buys`,
      citationIds: [citationIds.pool],
    });
  }

  // 5. Liquidity vs FDV stress
  if (token.fdvUsd && token.fdvUsd > 0 && token.totalReserveUsd > 0) {
    const liqToFdvPct = (token.totalReserveUsd / token.fdvUsd) * 100;
    if (liqToFdvPct < 2) {
      catalysts.push({
        id: 'cat-liquidity-thin',
        type: 'liquidity_stress',
        severity: liqToFdvPct < 0.5 ? 'critical' : 'high',
        headline: `Thin Liquidity Depth (${liqToFdvPct.toFixed(2)}% Reserve/FDV)`,
        explanation: `Total tracked pool reserves (${formatUsd(token.totalReserveUsd)}) represent only ${liqToFdvPct.toFixed(2)}% of FDV (${formatUsd(token.fdvUsd)}), amplifying slippage and price impact during volume bursts.`,
        metricValue: `${liqToFdvPct.toFixed(2)}% Liq/FDV`,
        citationIds: [citationIds.token, citationIds.pool],
      });
    }
  }

  // 6. On-chain authority risk
  if (onChain.mintAuthority || onChain.freezeAuthority) {
    catalysts.push({
      id: 'cat-authority-risk',
      type: 'authority_risk',
      severity: 'critical',
      headline: `Active On-Chain Control (${[onChain.mintAuthority ? 'Mint' : null, onChain.freezeAuthority ? 'Freeze' : null].filter(Boolean).join(' + ')} Authority)`,
      explanation: `Solana RPC inspection at slot #${onChain.slot} confirms privileged authority remains active (${onChain.riskNotes[0]}).`,
      metricValue: onChain.riskLevel.toUpperCase(),
      citationIds: [citationIds.solana],
    });
  }

  // 7. Fallback calm regime catalyst so every report explains price action
  if (catalysts.length === 0) {
    catalysts.push({
      id: 'cat-calm-regime',
      type: 'volatility_regime',
      severity: 'low',
      headline: 'Range-Bound Trading Without Extreme Hourly Anomalies',
      explanation: `Over the past 48 hours, hourly volume peaked at ${volumeSpikeMultiple.toFixed(1)}x median (${formatUsd(peakHourVolumeUsd)}) with bounded hourly moves (${formatPct(maxHourlyDrawdownPct)} to ${formatPct(maxHourlySurgePct)}) and balanced 24h flow (${buySellRatio24h.toFixed(1)}% buys).`,
      metricValue: `${formatPct(priceChange24hPct)} (24h)`,
      citationIds: [citationIds.ohlcv, citationIds.pool],
    });
  }

  const direction =
    priceChange24hPct >= 5
      ? 'rallied'
      : priceChange24hPct <= -5
        ? 'sold off'
        : 'traded sideways';

  const headline = `${token.symbol} ${direction} ${formatPct(priceChange24hPct)} over 24h — ${catalysts[0].headline}`;
  const summary =
    `Primary pool ${primaryPool?.name ?? token.symbol} moved ${formatPct(priceChange24hPct)} over 24h on ${formatUsd(token.volume24hUsd)} volume (${buySellRatio24h.toFixed(1)}% buy transactions). ` +
    (peakCandle
      ? `The 48h OHLCV tape shows peak activity at ${peakCandle.isoTime.slice(0, 16).replace('T', ' ')} UTC (${volumeSpikeMultiple.toFixed(1)}x median hourly volume), with hourly extremes ranging from ${formatPct(maxHourlyDrawdownPct)} to ${formatPct(maxHourlySurgePct)}.`
      : 'Hourly OHLCV history was limited for this pool.');

  const reportCitationIds = Array.from(
    new Set([citationIds.pool, citationIds.ohlcv, ...catalysts.flatMap((c) => c.citationIds)])
  );

  return {
    headline,
    summary,
    catalysts,
    priceChange24hPct,
    peakHourIso: peakCandle?.isoTime ?? null,
    peakHourVolumeUsd,
    medianHourVolumeUsd,
    volumeSpikeMultiple,
    maxHourlySurgePct,
    maxHourlySurgeIso: maxSurgeCandle?.isoTime ?? null,
    maxHourlyDrawdownPct,
    maxHourlyDrawdownIso: maxDrawdownCandle?.isoTime ?? null,
    buySellRatio24h,
    buys24h,
    sells24h,
    citationIds: reportCitationIds,
  };
}

export interface SynthesizeMemoInput {
  query: string;
  generatedAt: string;
  token: TokenOverview;
  onChain: OnChainAuthorityReport;
  topPools: PoolSummary[];
  ohlcv48h: OhlcvCandle[];
  coingecko: CoingeckoCoinSnapshot | null;
  whyItMoved: WhyItMovedReport;
  citations: Record<string, CitationRecord>;
  trace: AgentStepTrace[];
  solanaRpcUrl: string;
  primaryCitationIds: {
    solana: string;
    token: string;
    info: string;
    pool: string;
    ohlcv: string;
    coingecko?: string;
  };
}

export function synthesizeMemo(input: SynthesizeMemoInput): MemoReport {
  const {
    query,
    generatedAt,
    token,
    onChain,
    topPools,
    ohlcv48h,
    coingecko,
    whyItMoved,
    citations,
    trace,
    solanaRpcUrl,
    primaryCitationIds,
  } = input;

  const primaryPool = topPools[0];
  const liqToFdvPct =
    token.fdvUsd && token.fdvUsd > 0 ? (token.totalReserveUsd / token.fdvUsd) * 100 : null;
  const volToLiqRatio =
    token.totalReserveUsd > 0 ? token.volume24hUsd / token.totalReserveUsd : null;

  // Deterministic risk score (0 = lowest risk, 100 = highest risk)
  let riskScore = 20;
  if (onChain.mintAuthority) riskScore += 30;
  if (onChain.freezeAuthority) riskScore += 25;
  if (token.totalReserveUsd < 50_000) riskScore += 20;
  else if (token.totalReserveUsd < 250_000) riskScore += 10;
  if (liqToFdvPct !== null && liqToFdvPct < 1) riskScore += 12;
  if (Math.abs(whyItMoved.maxHourlyDrawdownPct) >= 12) riskScore += 10;
  if (token.gtVerified || (coingecko && coingecko.marketCapRank && coingecko.marketCapRank <= 500)) {
    riskScore -= 12;
  }
  riskScore = Math.max(5, Math.min(98, Math.round(riskScore)));

  const stance: MemoVerdict['stance'] =
    riskScore >= 70
      ? 'HIGH RISK'
      : riskScore >= 48
        ? 'ELEVATED RISK'
        : riskScore >= 28
          ? 'NEUTRAL / WATCH'
          : 'CONSTRUCTIVE';

  const confidenceScore = Math.min(
    99,
    60 +
      (onChain.slot > 0 ? 15 : 0) +
      (ohlcv48h.length >= 24 ? 12 : ohlcv48h.length > 0 ? 6 : 0) +
      (coingecko ? 10 : 0)
  );

  const verdictCitations = [
    primaryCitationIds.solana,
    primaryCitationIds.token,
    primaryCitationIds.pool,
    primaryCitationIds.ohlcv,
    ...(primaryCitationIds.coingecko ? [primaryCitationIds.coingecko] : []),
  ];

  const verdict: MemoVerdict = {
    stance,
    riskScore,
    confidenceScore,
    oneLiner: `${token.symbol} (${onChain.tokenStandard}) carries a ${stance} profile (Risk ${riskScore}/100): ${onChain.mintAuthority || onChain.freezeAuthority ? 'privileged on-chain authority remains active' : 'mint & freeze authorities are revoked'}, with ${formatUsd(token.totalReserveUsd)} pool reserves and ${formatPct(whyItMoved.priceChange24hPct)} 24h return.`,
    citationIds: verdictCitations,
  };

  const keyMetrics: CitedMetric[] = [
    {
      label: 'Spot Price',
      value: formatUsd(token.priceUsd),
      rawValue: token.priceUsd,
      citationId: primaryCitationIds.token,
      sentiment: 'neutral',
    },
    {
      label: '24h Price Change',
      value: formatPct(whyItMoved.priceChange24hPct),
      rawValue: whyItMoved.priceChange24hPct,
      citationId: primaryCitationIds.pool,
      sentiment: whyItMoved.priceChange24hPct > 2 ? 'positive' : whyItMoved.priceChange24hPct < -2 ? 'danger' : 'neutral',
    },
    {
      label: '24h DEX Volume',
      value: formatUsd(token.volume24hUsd),
      rawValue: token.volume24hUsd,
      citationId: primaryCitationIds.token,
      sentiment: 'neutral',
    },
    {
      label: 'Total Pool Reserves',
      value: formatUsd(token.totalReserveUsd),
      rawValue: token.totalReserveUsd,
      citationId: primaryCitationIds.token,
      sentiment: token.totalReserveUsd >= 500_000 ? 'positive' : token.totalReserveUsd < 50_000 ? 'danger' : 'warning',
    },
    {
      label: 'FDV',
      value: formatUsd(token.fdvUsd),
      rawValue: token.fdvUsd,
      citationId: primaryCitationIds.token,
      sentiment: 'neutral',
    },
    {
      label: '48h Peak Vol Spike',
      value: `${whyItMoved.volumeSpikeMultiple.toFixed(1)}x median`,
      rawValue: whyItMoved.volumeSpikeMultiple,
      citationId: primaryCitationIds.ohlcv,
      sentiment: whyItMoved.volumeSpikeMultiple >= 4 ? 'warning' : 'neutral',
    },
    {
      label: 'Mint Authority',
      value: onChain.mintAuthority ? shortenAddress(onChain.mintAuthority) : 'Revoked',
      rawValue: onChain.mintAuthority,
      citationId: primaryCitationIds.solana,
      sentiment: onChain.mintAuthority ? 'danger' : 'positive',
    },
    {
      label: 'Freeze Authority',
      value: onChain.freezeAuthority ? shortenAddress(onChain.freezeAuthority) : 'Revoked',
      rawValue: onChain.freezeAuthority,
      citationId: primaryCitationIds.solana,
      sentiment: onChain.freezeAuthority ? 'danger' : 'positive',
    },
  ];

  const executiveClaims: CitedClaim[] = [
    {
      id: 'claim-exec-valuation',
      title: 'Market Valuation & Liquidity Footprint',
      body: `${token.name} (${token.symbol}) trades at ${formatUsd(token.priceUsd)} with an FDV of ${formatUsd(token.fdvUsd)} and ${formatUsd(token.totalReserveUsd)} in tracked Solana pool liquidity (${liqToFdvPct !== null ? `${liqToFdvPct.toFixed(2)}% reserve-to-FDV ratio` : 'FDV unavailable'}). 24h DEX turnover reached ${formatUsd(token.volume24hUsd)}${volToLiqRatio !== null ? ` (${volToLiqRatio.toFixed(2)}x reserve turnover)` : ''}.`,
      citationIds: [primaryCitationIds.token, primaryCitationIds.pool],
      severity: 'info',
    },
    {
      id: 'claim-exec-coingecko',
      title: coingecko ? 'CoinGecko Market & Sentiment Context' : 'CoinGecko Catalog Coverage',
      body: coingecko
        ? `Indexed on CoinGecko as "${coingecko.id}"${coingecko.marketCapRank ? ` (Market Cap Rank #${coingecko.marketCapRank})` : ''}. 7d return: ${formatPct(coingecko.priceChange7dPct)}, 30d return: ${formatPct(coingecko.priceChange30dPct)}, ATH: ${formatUsd(coingecko.athUsd)} (${formatPct(coingecko.athChangePct)} from ATH).${coingecko.sentimentVotesUpPct !== null ? ` Community sentiment: ${coingecko.sentimentVotesUpPct.toFixed(1)}% bullish.` : ''}`
        : `No linked CoinGecko coin ID was returned for this mint; analysis is grounded directly in live GeckoTerminal DEX pools, 48h OHLCV candles, and Solana Mainnet RPC state.`,
      citationIds: primaryCitationIds.coingecko
        ? [primaryCitationIds.coingecko]
        : [primaryCitationIds.info, primaryCitationIds.token],
      severity: coingecko ? 'positive' : 'warning',
    },
  ];

  const catalystClaims: CitedClaim[] = whyItMoved.catalysts.map((cat) => ({
    id: `claim-${cat.id}`,
    title: cat.headline,
    body: cat.explanation,
    citationIds: cat.citationIds,
    severity:
      cat.severity === 'critical'
        ? 'critical'
        : cat.severity === 'high'
          ? 'warning'
          : cat.severity === 'medium'
            ? 'info'
            : 'positive',
  }));

  const onChainClaims: CitedClaim[] = [
    {
      id: 'claim-onchain-program',
      title: `${onChain.tokenStandard} Supply & Initialization`,
      body: `Verified directly at Solana slot #${onChain.slot}: mint ${shortenAddress(onChain.mint)} is owned by ${onChain.tokenStandard} (${shortenAddress(onChain.ownerProgram)}) with ${onChain.decimals} decimals and live on-chain supply of ${formatCompactNumber(onChain.supplyNormalized)} ${token.symbol}.`,
      citationIds: [primaryCitationIds.solana],
      severity: 'info',
    },
    {
      id: 'claim-onchain-authorities',
      title: 'Mint & Freeze Authority Audit',
      body: onChain.riskNotes.join(' '),
      citationIds: [primaryCitationIds.solana],
      severity: onChain.riskLevel === 'high' ? 'critical' : onChain.riskLevel === 'medium' ? 'warning' : 'positive',
    },
  ];

  const microstructureClaims: CitedClaim[] = [
    {
      id: 'claim-pool-concentration',
      title: 'Primary Venue & Order-Flow Split',
      body: primaryPool
        ? `Lead pool ${primaryPool.name} (${primaryPool.dex}) holds ${formatUsd(primaryPool.reserveUsd)} in reserves (${token.totalReserveUsd > 0 ? `${((primaryPool.reserveUsd / token.totalReserveUsd) * 100).toFixed(1)}%` : 'N/A'} of total tracked liquidity) and processed ${formatCompactNumber(primaryPool.buys24h)} buys vs ${formatCompactNumber(primaryPool.sells24h)} sells over 24h (${primaryPool.buyRatioPct.toFixed(1)}% buy share).`
        : 'No active Solana DEX pools were returned for this mint.',
      citationIds: [primaryCitationIds.pool, primaryCitationIds.token],
      severity: 'info',
    },
    {
      id: 'claim-gt-metadata',
      title: 'GeckoTerminal Verification & Metadata Score',
      body: `GeckoTerminal score: ${token.gtScore !== null ? `${token.gtScore.toFixed(1)}/100` : 'Unscored'} (verified badge: ${token.gtVerified ? 'Yes' : 'No'}). Social channels indexed: ${[token.websites.length > 0 ? 'Website' : null, token.twitterHandle ? `X (@${token.twitterHandle})` : null, token.telegramHandle ? 'Telegram' : null].filter(Boolean).join(', ') || 'None reported'}.`,
      citationIds: [primaryCitationIds.info],
      severity: token.gtVerified ? 'positive' : 'warning',
    },
  ];

  const memoSections: MemoSection[] = [
    { id: 'executive-summary', heading: 'Executive Due-Diligence Summary', claims: executiveClaims },
    { id: 'why-it-moved', heading: 'Why Did It Move? — 48h Catalyst Forensics', claims: catalystClaims },
    { id: 'onchain-audit', heading: 'Solana On-Chain Authority & Token Architecture', claims: onChainClaims },
    { id: 'microstructure', heading: 'DEX Liquidity & Order-Flow Microstructure', claims: microstructureClaims },
  ];

  const attribution = {
    coingeckoUrl: 'https://www.coingecko.com/en/api',
    geckoterminalUrl: 'https://www.geckoterminal.com',
    solanaRpcUrl,
    notice: 'Market & pool data powered by CoinGecko API and GeckoTerminal. On-chain authority verified live via Solana Mainnet RPC.',
  };

  const draftReport: MemoReport = {
    schemaVersion: '1.0.0',
    generatedAt,
    query,
    token,
    verdict,
    whyItMoved,
    onChain,
    topPools,
    ohlcv48h,
    coingecko,
    keyMetrics,
    memoSections,
    citations,
    trace,
    attribution,
    markdown: '',
  };

  draftReport.markdown = renderMemoMarkdown(draftReport);
  return draftReport;
}

export function renderMemoMarkdown(report: MemoReport): string {
  const citeBadges = (ids: string[]) =>
    ids
      .map((id) => report.citations[id]?.badge ?? `[${id}]`)
      .join(' ');

  const lines: string[] = [
    `# GeckoMemo Due-Diligence Report: ${report.token.name} (${report.token.symbol})`,
    '',
    `- **Generated:** ${report.generatedAt}`,
    `- **Solana Mint:** \`${report.token.mint}\``,
    `- **Verdict:** **${report.verdict.stance}** (Risk Score: ${report.verdict.riskScore}/100 | Evidence Confidence: ${report.verdict.confidenceScore}%) ${citeBadges(report.verdict.citationIds)}`,
    `- **Bottom Line:** ${report.verdict.oneLiner}`,
    '',
    `## Key Grounded Metrics`,
    '',
    '| Metric | Value | Source Citation |',
    '| --- | --- | --- |',
    ...report.keyMetrics.map(
      (m) => `| ${m.label} | ${m.value} | ${report.citations[m.citationId]?.badge ?? `[${m.citationId}]`} |`
    ),
    '',
    `## Why Did It Move?`,
    '',
    `> **${report.whyItMoved.headline}**`,
    '',
    `${report.whyItMoved.summary} ${citeBadges(report.whyItMoved.citationIds)}`,
    '',
  ];

  for (const section of report.memoSections) {
    lines.push(`## ${section.heading}`, '');
    for (const claim of section.claims) {
      lines.push(`- **${claim.title}:** ${claim.body} ${citeBadges(claim.citationIds)}`);
    }
    lines.push('');
  }

  lines.push('## Evidence & Citation Ledger', '');
  for (const citation of Object.values(report.citations)) {
    lines.push(
      `- **${citation.badge}** — ${citation.title} (fetched \`${citation.fetchedAt}\`${citation.slot ? `, Solana Slot #${citation.slot}` : ''}) — ${citation.url}`
    );
  }

  lines.push(
    '',
    '---',
    `*Data powered by [CoinGecko API](${report.attribution.coingeckoUrl}) & [GeckoTerminal](${report.attribution.geckoterminalUrl}). On-chain state queried via Solana Mainnet RPC.*`
  );

  return lines.join('\n');
}

export function validateMemoCitations(report: MemoReport): {
  valid: boolean;
  missingCitationIds: string[];
  uncitedMetrics: string[];
  uncitedClaims: string[];
} {
  const knownIds = new Set(Object.keys(report.citations));
  const missingCitationIds = new Set<string>();
  const uncitedMetrics: string[] = [];
  const uncitedClaims: string[] = [];

  for (const metric of report.keyMetrics) {
    if (!metric.citationId) {
      uncitedMetrics.push(metric.label);
    } else if (!knownIds.has(metric.citationId)) {
      missingCitationIds.add(metric.citationId);
    }
  }

  for (const section of report.memoSections) {
    for (const claim of section.claims) {
      if (!claim.citationIds || claim.citationIds.length === 0) {
        uncitedClaims.push(claim.id);
      } else {
        for (const cid of claim.citationIds) {
          if (!knownIds.has(cid)) missingCitationIds.add(cid);
        }
      }
    }
  }

  for (const catalyst of report.whyItMoved.catalysts) {
    if (!catalyst.citationIds || catalyst.citationIds.length === 0) {
      uncitedClaims.push(catalyst.id);
    } else {
      for (const cid of catalyst.citationIds) {
        if (!knownIds.has(cid)) missingCitationIds.add(cid);
      }
    }
  }

  return {
    valid: missingCitationIds.size === 0 && uncitedMetrics.length === 0 && uncitedClaims.length === 0,
    missingCitationIds: Array.from(missingCitationIds),
    uncitedMetrics,
    uncitedClaims,
  };
}
