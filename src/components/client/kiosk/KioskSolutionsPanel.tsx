'use client';

import type { KioskGuideCard } from '@/lib/kiosk/guides';

interface KioskSolutionsPanelProps {
  mode: 'popular' | 'found';
  guides: KioskGuideCard[];
  isLoading: boolean;
  isSearching: boolean;
  selectedGuideId?: string | null;
  onSelectGuide?: (guideId: string) => void;
}

export function KioskSolutionsPanel({
  mode,
  guides,
  isLoading,
  isSearching,
  selectedGuideId,
  onSelectGuide,
}: KioskSolutionsPanelProps) {
  const title =
    mode === 'popular' ? 'Mest populære veiledninger' : 'Anbefalte veiledninger';
  const empty =
    mode === 'popular'
      ? 'Ingen publiserte veiledninger ennå.'
      : 'Fant ingen steg-for-steg-guide. Prøv å omformulere eller send til IT.';

  return (
    <aside className="h-full min-h-0 border-t border-white/10 bg-[#080808] lg:border-l lg:border-t-0 overflow-y-auto">
      <div className="sticky top-0 z-10 bg-[#080808]/95 px-5 py-5 backdrop-blur">
        <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-emerald-300/80">
          {isSearching ? 'Lager veiledning…' : title}
        </p>
      </div>
      <div className="space-y-3 px-5 pb-8">
        {isLoading &&
          [0, 1, 2].map((item) => (
            <div key={item} className="h-20 animate-pulse rounded-2xl bg-white/5" />
          ))}
        {!isLoading && guides.length === 0 && !isSearching && (
          <p className="text-sm text-white/50">{empty}</p>
        )}
        {guides.map((guide) => {
          const selected = guide.id === selectedGuideId;
          const clickable = Boolean(onSelectGuide);
          return (
            <article
              key={guide.id}
              className={`rounded-2xl px-4 py-3 transition-colors ${
                selected ? 'bg-emerald-500/15 ring-1 ring-emerald-400/40' : 'bg-white/5'
              } ${clickable ? 'cursor-pointer hover:bg-white/10' : ''}`}
            >
              <button
                type="button"
                disabled={!clickable}
                onClick={() => onSelectGuide?.(guide.id)}
                className="w-full text-left disabled:cursor-default"
              >
                <p className="text-sm font-semibold text-emerald-100">{guide.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-white/70">{guide.summary}</p>
                {guide.source === 'runbook' && (
                  <p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-white/40">
                    Offisiell prosedyre
                  </p>
                )}
              </button>
            </article>
          );
        })}
      </div>
    </aside>
  );
}