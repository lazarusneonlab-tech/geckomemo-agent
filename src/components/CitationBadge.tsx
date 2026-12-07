import type { CitationRecord } from '../lib/types.ts';

interface CitationBadgeProps {
  citationId: string;
  citations: Record<string, CitationRecord>;
  onSelect: (citation: CitationRecord) => void;
  active?: boolean;
}

const KIND_STYLES: Record<CitationRecord['kind'], string> = {
  solana_rpc: 'border-violet-500/40 bg-violet-500/10 text-violet-300 hover:bg-violet-500/20',
  geckoterminal_token: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20',
  geckoterminal_info: 'border-teal-500/40 bg-teal-500/10 text-teal-300 hover:bg-teal-500/20',
  geckoterminal_pool: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20',
  geckoterminal_ohlcv: 'border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20',
  coingecko_market: 'border-lime-500/40 bg-lime-500/10 text-lime-300 hover:bg-lime-500/20',
};

export function CitationBadge({ citationId, citations, onSelect, active }: CitationBadgeProps) {
  const citation = citations[citationId];
  if (!citation) return null;

  return (
    <button
      type="button"
      onClick={() => onSelect(citation)}
      title={`${citation.title} — fetched ${citation.fetchedAt}. Click to inspect raw evidence.`}
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-medium transition cursor-pointer align-middle ${KIND_STYLES[citation.kind]} ${active ? 'ring-2 ring-emerald-400/70' : ''}`}
    >
      {citation.badge}
    </button>
  );
}
