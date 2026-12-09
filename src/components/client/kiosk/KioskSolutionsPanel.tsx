'use client';

export interface KioskSolution {
  fileName: string;
  snippet: string;
  score: number;
}

interface KioskSolutionsPanelProps {
  mode: 'popular' | 'found';
  hits: KioskSolution[];
  isLoading: boolean;
  isSearching: boolean;
  emptyMessage?: string;
}

export function KioskSolutionsPanel({
  mode,
  hits,
  isLoading,
  isSearching,
  emptyMessage,
}: KioskSolutionsPanelProps) {
  const title = mode === 'popular' ? 'Mest populære løsninger' : 'Funnede løsninger';
  const empty =
    emptyMessage ||
    (mode === 'popular'
      ? 'Ingen populære løsninger ennå.'
      : 'Ingen treff i kunnskapsbasen ennå.');

  return (
    <aside className="h-full min-h-0 border-t border-white/10 bg-[#080808] lg:border-l lg:border-t-0 overflow-y-auto">
      <div className="sticky top-0 z-10 bg-[#080808]/95 px-5 py-5 backdrop-blur">
        <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-emerald-300/80">
          {isSearching ? 'Søker i kunnskapsbasen…' : title}
        </p>
      </div>
      <div className="space-y-3 px-5 pb-8">
        {isLoading &&
          [0, 1, 2].map((item) => (
            <div key={item} className="h-20 animate-pulse rounded-2xl bg-white/5" />
          ))}
        {!isLoading && hits.length === 0 && !isSearching && (
          <p className="text-sm text-white/50">{empty}</p>
        )}
        {hits.map((hit) => (
          <article
            key={`${hit.fileName}-${hit.snippet.slice(0, 24)}`}
            className="rounded-2xl bg-white/5 px-4 py-3"
          >
            <p className="text-xs font-semibold text-emerald-200">{hit.fileName}</p>
            <p className="mt-1 text-sm leading-relaxed text-white/75">{hit.snippet}</p>
          </article>
        ))}
      </div>
    </aside>
  );
}
