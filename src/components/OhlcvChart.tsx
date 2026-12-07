import { useState } from 'react';
import { formatPct, formatUsd } from '../lib/memoEngine.ts';
import type { CitationRecord, OhlcvCandle } from '../lib/types.ts';
import { CitationBadge } from './CitationBadge.tsx';

interface OhlcvChartProps {
  candles: OhlcvCandle[];
  peakHourIso: string | null;
  maxSurgeIso: string | null;
  maxDrawdownIso: string | null;
  citations: Record<string, CitationRecord>;
  onSelectCitation: (citation: CitationRecord) => void;
}

export function OhlcvChart({
  candles,
  peakHourIso,
  maxSurgeIso,
  maxDrawdownIso,
  citations,
  onSelectCitation,
}: OhlcvChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (candles.length < 2) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400">
        Insufficient 48h hourly OHLCV data available to render price/volume tape.
      </div>
    );
  }

  const width = 760;
  const height = 220;
  const padX = 16;
  const padTop = 18;
  const priceHeight = 132;
  const volTop = 160;
  const volHeight = 46;

  const closes = candles.map((c) => c.close);
  const minPrice = Math.min(...closes);
  const maxPrice = Math.max(...closes);
  const priceSpan = maxPrice - minPrice || minPrice * 0.01 || 1;
  const maxVol = Math.max(...candles.map((c) => c.volumeUsd), 1);

  const xFor = (i: number) =>
    padX + (i / (candles.length - 1)) * (width - padX * 2);
  const yForPrice = (p: number) =>
    padTop + priceHeight - ((p - minPrice) / priceSpan) * priceHeight;

  const linePoints = candles.map((c, i) => `${xFor(i).toFixed(1)},${yForPrice(c.close).toFixed(1)}`).join(' ');
  const areaPoints = `${padX},${padTop + priceHeight} ${linePoints} ${width - padX},${padTop + priceHeight}`;
  const isUp = candles[candles.length - 1].close >= candles[0].close;
  const strokeColor = isUp ? '#34d399' : '#fb7185';
  const barWidth = Math.max(4, (width - padX * 2) / candles.length - 3);

  const activeCandle = hoveredIdx !== null ? candles[hoveredIdx] : candles[candles.length - 1];

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            48h Hourly Price & Volume Anomaly Tape
          </h3>
          <CitationBadge
            citationId="src-gt-ohlcv"
            citations={citations}
            onSelect={onSelectCitation}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-slate-300">
          <span className="text-slate-400">{activeCandle.isoTime.slice(0, 16).replace('T', ' ')} UTC</span>
          <span>Close: <strong className="text-slate-100">{formatUsd(activeCandle.close)}</strong></span>
          <span className={activeCandle.changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
            {formatPct(activeCandle.changePct)}
          </span>
          <span>Vol: <strong className="text-sky-300">{formatUsd(activeCandle.volumeUsd)}</strong></span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <defs>
          <linearGradient id="priceAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal guide lines */}
        {[0, 0.5, 1].map((pct) => {
          const y = padTop + priceHeight * pct;
          return (
            <line
              key={pct}
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="#1e293b"
              strokeDasharray="3 3"
            />
          );
        })}

        {/* Area + Line */}
        <polygon points={areaPoints} fill="url(#priceAreaGrad)" />
        <polyline
          points={linePoints}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Volume bars + anomaly markers + interactive hover targets */}
        {candles.map((c, i) => {
          const x = xFor(i);
          const y = yForPrice(c.close);
          const vh = Math.max(2, (c.volumeUsd / maxVol) * volHeight);
          const isPeakVol = c.isoTime === peakHourIso;
          const isMaxSurge = c.isoTime === maxSurgeIso && c.changePct >= 4;
          const isMaxDrawdown = c.isoTime === maxDrawdownIso && c.changePct <= -4;

          return (
            <g key={c.timestamp}>
              <rect
                x={x - barWidth / 2}
                y={volTop + volHeight - vh}
                width={barWidth}
                height={vh}
                rx={1.5}
                fill={
                  isPeakVol
                    ? '#f59e0b'
                    : c.changePct >= 0
                      ? 'rgba(52, 211, 153, 0.45)'
                      : 'rgba(251, 113, 133, 0.45)'
                }
              />
              {(isPeakVol || isMaxSurge || isMaxDrawdown) && (
                <circle
                  cx={x}
                  cy={y}
                  r={4.5}
                  fill={isMaxDrawdown ? '#f43f5e' : isMaxSurge ? '#10b981' : '#f59e0b'}
                  stroke="#020617"
                  strokeWidth="1.5"
                />
              )}
              {hoveredIdx === i && (
                <line
                  x1={x}
                  y1={padTop}
                  x2={x}
                  y2={volTop + volHeight}
                  stroke="#64748b"
                  strokeDasharray="2 2"
                />
              )}
              <rect
                x={x - barWidth}
                y={padTop}
                width={barWidth * 2}
                height={volTop + volHeight - padTop}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(i)}
              />
            </g>
          );
        })}
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> Peak Volume Hour
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400" /> Max Hourly Surge
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-rose-500" /> Max Hourly Drawdown
        </span>
      </div>
    </div>
  );
}
