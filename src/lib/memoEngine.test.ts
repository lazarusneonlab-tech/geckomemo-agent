import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectCatalysts,
  parseOhlcvCandles,
  parseSolanaAccountInfo,
  SPL_TOKEN_PROGRAM_ID,
  synthesizeMemo,
  TOKEN_2022_PROGRAM_ID,
  validateMemoCitations,
} from './memoEngine.ts';
import type { CitationRecord, PoolSummary, TokenOverview } from './types.ts';

function buildFixtureData() {
  const rpcPayload = {
    jsonrpc: '2.0',
    id: 1,
    result: {
      context: { slot: 312_450_999 },
      value: {
        owner: SPL_TOKEN_PROGRAM_ID,
        lamports: 1461600,
        data: {
          program: 'spl-token',
          parsed: {
            type: 'mint',
            info: {
              decimals: 5,
              freezeAuthority: null,
              isInitialized: true,
              mintAuthority: null,
              supply: '100000000000000',
            },
          },
        },
      },
    },
  };

  const onChain = parseSolanaAccountInfo('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', rpcPayload);

  // Build 12 hourly candles: steady ~$10k volume, then 1 massive 6x volume spike with +14% surge, and 1 -9.5% drawdown candle
  const baseTs = 1770000000;
  const rawOhlcv: [number, number, number, number, number, number][] = [];
  for (let i = 0; i < 12; i++) {
    const ts = baseTs + i * 3600;
    if (i === 7) {
      // +14% surge on 6.5x volume spike
      rawOhlcv.push([ts, 1.0, 1.16, 0.99, 1.14, 65_000]);
    } else if (i === 9) {
      // -9.5% drawdown
      rawOhlcv.push([ts, 1.14, 1.15, 1.02, 1.0317, 28_000]);
    } else {
      rawOhlcv.push([ts, 1.0, 1.01, 0.99, 1.005, 10_000]);
    }
  }

  const ohlcv48h = parseOhlcvCandles(rawOhlcv);

  const topPools: PoolSummary[] = [
    {
      address: '5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9',
      name: 'TEST / SOL',
      dex: 'raydium',
      priceUsd: 1.05,
      reserveUsd: 420_000,
      volume24hUsd: 890_000,
      priceChange1h: 2.1,
      priceChange24h: 11.4,
      buys24h: 720,
      sells24h: 280,
      buyRatioPct: 72,
      createdAt: '2025-01-01T00:00:00Z',
    },
  ];

  const token: TokenOverview = {
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    name: 'Test Solana Token',
    symbol: 'TEST',
    decimals: 5,
    imageUrl: null,
    coingeckoId: 'bonk',
    priceUsd: 1.05,
    fdvUsd: 12_000_000,
    marketCapUsd: 10_000_000,
    totalReserveUsd: 420_000,
    volume24hUsd: 890_000,
    gtScore: 84.5,
    gtVerified: true,
    websites: ['https://example.com'],
    twitterHandle: 'testsol',
    telegramHandle: null,
    description: 'Fixture token for GeckoMemo unit tests.',
  };

  const fetchedAt = '2026-12-07T08:00:00.000Z';
  const citations: Record<string, CitationRecord> = {
    'src-solana-rpc': {
      id: 'src-solana-rpc',
      badge: `[Solana Slot #${onChain.slot}]`,
      kind: 'solana_rpc',
      title: 'Solana RPC getAccountInfo',
      url: 'https://solana-rpc.publicnode.com',
      fetchedAt,
      slot: onChain.slot,
      summary: 'Revoked mint & freeze authority',
      rawSnapshot: { slot: onChain.slot },
    },
    'src-gt-token': {
      id: 'src-gt-token',
      badge: '[GeckoTerminal Token]',
      kind: 'geckoterminal_token',
      title: 'GeckoTerminal Token',
      url: 'https://api.geckoterminal.com/api/v2/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
      fetchedAt,
      summary: 'Token snapshot',
      rawSnapshot: { price_usd: 1.05 },
    },
    'src-gt-info': {
      id: 'src-gt-info',
      badge: '[GeckoTerminal Info]',
      kind: 'geckoterminal_info',
      title: 'GeckoTerminal Info',
      url: 'https://api.geckoterminal.com/api/v2/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263/info',
      fetchedAt,
      summary: 'Verified metadata',
      rawSnapshot: { gt_verified: true },
    },
    'src-gt-pool': {
      id: 'src-gt-pool',
      badge: '[GeckoTerminal Pool]',
      kind: 'geckoterminal_pool',
      title: 'GeckoTerminal Top Pool',
      url: 'https://www.geckoterminal.com/solana/pools/5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9',
      fetchedAt,
      summary: 'TEST / SOL',
      rawSnapshot: { buys24h: 720, sells24h: 280 },
    },
    'src-gt-ohlcv': {
      id: 'src-gt-ohlcv',
      badge: '[GeckoTerminal 48h OHLCV]',
      kind: 'geckoterminal_ohlcv',
      title: 'GeckoTerminal 48h OHLCV',
      url: 'https://api.geckoterminal.com/api/v2/networks/solana/pools/5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9/ohlcv/hour?aggregate=1&limit=48',
      fetchedAt,
      summary: '12 candles',
      rawSnapshot: { count: 12 },
    },
    'src-coingecko-market': {
      id: 'src-coingecko-market',
      badge: '[Coingecko Market]',
      kind: 'coingecko_market',
      title: 'CoinGecko Coin Profile',
      url: 'https://api.coingecko.com/api/v3/coins/bonk',
      fetchedAt,
      summary: 'Rank #65',
      rawSnapshot: { id: 'bonk' },
    },
  };

  return { onChain, ohlcv48h, topPools, token, citations, fetchedAt };
}

test('detectCatalysts identifies volume spike, surge, drawdown, and buy/sell skew', () => {
  const { onChain, ohlcv48h, topPools, token } = buildFixtureData();
  const result = detectCatalysts({
    ohlcv48h,
    topPools,
    onChain,
    token,
    citationIds: {
      solana: 'src-solana-rpc',
      token: 'src-gt-token',
      pool: 'src-gt-pool',
      ohlcv: 'src-gt-ohlcv',
      coingecko: 'src-coingecko-market',
    },
  });

  assert.ok(result.volumeSpikeMultiple >= 6.0, `Expected >= 6x volume spike, got ${result.volumeSpikeMultiple}`);
  assert.ok(result.maxHourlySurgePct >= 13.9, `Expected >= 13.9% surge, got ${result.maxHourlySurgePct}`);
  assert.ok(result.maxHourlyDrawdownPct <= -9.0, `Expected <= -9% drawdown, got ${result.maxHourlyDrawdownPct}`);
  assert.equal(result.buySellRatio24h, 72);

  const types = new Set(result.catalysts.map((c) => c.type));
  assert.ok(types.has('volume_spike'), 'Missing volume_spike catalyst');
  assert.ok(types.has('price_surge'), 'Missing price_surge catalyst');
  assert.ok(types.has('price_drawdown'), 'Missing price_drawdown catalyst');
  assert.ok(types.has('buy_sell_imbalance'), 'Missing buy_sell_imbalance catalyst');
});

test('parseSolanaAccountInfo flags Token-2022 privileged extensions and active authorities', () => {
  const report = parseSolanaAccountInfo('Token2022Mint1111111111111111111111111111111', {
    jsonrpc: '2.0',
    id: 1,
    result: {
      context: { slot: 312_500_123 },
      value: {
        owner: TOKEN_2022_PROGRAM_ID,
        lamports: 2000000,
        data: {
          program: 'spl-token-2022',
          parsed: {
            type: 'mint',
            info: {
              decimals: 6,
              mintAuthority: 'Auth111111111111111111111111111111111111111',
              freezeAuthority: 'Frze111111111111111111111111111111111111111',
              isInitialized: true,
              supply: '5000000000',
              extensions: [{ extension: 'permanentDelegate' }, { extension: 'transferFeeConfig' }],
            },
          },
        },
      },
    },
  });

  assert.equal(report.tokenStandard, 'Token-2022');
  assert.equal(report.riskLevel, 'high');
  assert.deepEqual(report.extensions, ['permanentDelegate', 'transferFeeConfig']);
  assert.ok(report.riskNotes.some((n) => n.includes('permanentDelegate')));
});

test('synthesizeMemo guarantees 100% citation completeness and valid CLI JSON schema', () => {
  const { onChain, ohlcv48h, topPools, token, citations, fetchedAt } = buildFixtureData();
  const whyItMoved = detectCatalysts({
    ohlcv48h,
    topPools,
    onChain,
    token,
    citationIds: {
      solana: 'src-solana-rpc',
      token: 'src-gt-token',
      pool: 'src-gt-pool',
      ohlcv: 'src-gt-ohlcv',
      coingecko: 'src-coingecko-market',
    },
  });

  const report = synthesizeMemo({
    query: 'TEST',
    generatedAt: fetchedAt,
    token,
    onChain,
    topPools,
    ohlcv48h,
    coingecko: {
      id: 'bonk',
      name: 'Bonk',
      symbol: 'BONK',
      marketCapRank: 65,
      sentimentVotesUpPct: 81.2,
      sentimentVotesDownPct: 18.8,
      priceChange7dPct: 14.5,
      priceChange30dPct: -3.2,
      athUsd: 0.000058,
      athChangePct: -61.0,
      categories: ['Solana Ecosystem', 'Meme'],
      description: 'Solana community token.',
      homepage: 'https://bonkcoin.com',
    },
    whyItMoved,
    citations,
    trace: [],
    solanaRpcUrl: 'https://solana-rpc.publicnode.com',
    primaryCitationIds: {
      solana: 'src-solana-rpc',
      token: 'src-gt-token',
      info: 'src-gt-info',
      pool: 'src-gt-pool',
      ohlcv: 'src-gt-ohlcv',
      coingecko: 'src-coingecko-market',
    },
  });

  // 1. Citation completeness audit
  const audit = validateMemoCitations(report);
  assert.equal(audit.valid, true, `Citation audit failed: ${JSON.stringify(audit)}`);
  assert.equal(audit.missingCitationIds.length, 0);
  assert.equal(audit.uncitedMetrics.length, 0);
  assert.equal(audit.uncitedClaims.length, 0);

  // 2. CLI JSON schema & round-trip verification
  const serialized = JSON.stringify(report);
  const parsed = JSON.parse(serialized);
  assert.equal(parsed.schemaVersion, '1.0.0');
  assert.equal(typeof parsed.generatedAt, 'string');
  assert.equal(parsed.token.mint, token.mint);
  assert.equal(typeof parsed.verdict.riskScore, 'number');
  assert.ok(Array.isArray(parsed.keyMetrics) && parsed.keyMetrics.length >= 6);
  assert.ok(Array.isArray(parsed.memoSections) && parsed.memoSections.length >= 4);
  assert.ok(Array.isArray(parsed.whyItMoved.catalysts) && parsed.whyItMoved.catalysts.length >= 3);
  assert.ok(parsed.markdown.includes('[Solana Slot #312450999]'));
  assert.ok(parsed.markdown.includes('https://www.coingecko.com/en/api'));
  assert.ok(parsed.markdown.includes('https://www.geckoterminal.com'));
});
