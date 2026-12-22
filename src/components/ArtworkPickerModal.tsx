import React, { useEffect, useRef, useState } from 'react';
import { X, Image as ImageIcon } from 'lucide-react';
import { useLibraryStore } from '../store/useLibraryStore';
import { ipcListSteamGridDBArtwork, ArtworkList } from '../services/tauriBridge';
import { ArtworkOption } from '../types/game';

type Selection = { hero: string | null; cover: string | null; icon: string | null; logo: string | null };

const SECTIONS: {
  key: keyof Selection;
  heading: string;
  list: 'heroes' | 'grids' | 'icons' | 'logos';
  aspect: string;
}[] = [
  { key: 'hero', heading: 'HERO BANNERS', list: 'heroes', aspect: 'aspect-video' },
  { key: 'cover', heading: 'COVER ART', list: 'grids', aspect: 'aspect-[2/3]' },
  { key: 'icon', heading: 'ICONS', list: 'icons', aspect: 'aspect-square' },
  { key: 'logo', heading: 'LOGOS', list: 'logos', aspect: 'aspect-square' },
];

function firstIfUnmatched(current: string | null | undefined, options: ArtworkOption[]): string | null {
  if (current && options.some((o) => o.url === current)) return current;
  return options[0]?.url ?? null;
}

export const ArtworkPickerModal: React.FC = () => {
  const { games, artworkPickerGameId, artworkApiKey, closeArtworkPicker, applyArtwork } =
    useLibraryStore();

  const overlayRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<ArtworkList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection>({
    hero: null,
    cover: null,
    icon: null,
    logo: null,
  });

  const game = games.find((g) => g.id === artworkPickerGameId);
  const gameId = game?.id ?? null;

  useEffect(() => {
    if (!gameId || !artworkApiKey) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);
    ipcListSteamGridDBArtwork(game?.title ?? '', artworkApiKey)
      .then((list) => {
        if (cancelled) return;
        setData(list);
        setSelection({
          hero: firstIfUnmatched(game?.hero_cache_path, list.heroes),
          cover: firstIfUnmatched(game?.cover_cache_path, list.grids),
          icon: firstIfUnmatched(game?.icon_cache_path, list.icons),
          logo: firstIfUnmatched(game?.logo_cache_path, list.logos),
        });
      })
      .catch((e) => {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : String(e);
        setError(`Artwork fetch failed: ${msg}`);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gameId, artworkApiKey]);

  useEffect(() => {
    if (!artworkPickerGameId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeArtworkPicker();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [artworkPickerGameId, closeArtworkPicker]);

  if (!game || !artworkPickerGameId) return null;

  const handleApply = async () => {
    await applyArtwork(game.id, {
      heroUrl: selection.hero,
      coverUrl: selection.cover,
      iconUrl: selection.icon,
      logoUrl: selection.logo,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 animate-gy-drawer-open"
      role="dialog"
      aria-modal="true"
      aria-labelledby="artwork-picker-title"
      ref={overlayRef}
      onClick={(e) => {
        if (e.target === overlayRef.current) closeArtworkPicker();
      }}
    >
      <div className="w-full max-w-[720px] mx-4 bg-gy-surface border border-gy-border rounded-gyMd overflow-hidden max-h-[85vh] flex flex-col animate-gy-drawer-open">
        <div className="flex items-start justify-between p-5 border-b border-gy-border shrink-0">
          <div className="flex items-start gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-gySm bg-[#93F1F7]/20 shrink-0">
              <ImageIcon className="w-5 h-5 text-[#93F1F7]" />
            </div>
            <div>
              <h2 id="artwork-picker-title" className="font-display font-bold text-base text-gy-ink">
                Change Artwork
              </h2>
              <p className="font-mono text-[11px] text-gy-muted truncate">{game.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeArtworkPicker}
            className="min-h-[44px] min-w-[44px] rounded-gySm bg-gy-elevated border border-gy-border text-gy-muted hover:text-gy-ink hover:border-gy-muted active:scale-[0.98] transition-all flex items-center justify-center cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-6">
          {!artworkApiKey ? (
            <p className="font-mono text-xs text-gy-muted">
              Set a SteamGridDB API key in Settings &gt; Appearance first.
            </p>
          ) : loading ? (
            <p className="font-mono text-xs text-gy-muted">Loading artwork...</p>
          ) : error ? (
            <p className="font-mono text-xs text-red-400" role="alert">
              {error}
            </p>
          ) : data ? (
            SECTIONS.map((section) => {
              const options = data[section.list];
              return (
                <section key={section.key} className="space-y-2">
                  <h3 className="font-mono text-[11px] font-bold tracking-wider uppercase text-gy-muted">
                    {section.heading}
                  </h3>
                  {options.length === 0 ? (
                    <p className="font-mono text-xs text-gy-muted">No results.</p>
                  ) : (
                    <div className="grid grid-cols-4 gap-2">
                      {options.map((option) => {
                        const isSelected = selection[section.key] === option.url;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() =>
                              setSelection((prev) => ({ ...prev, [section.key]: option.url }))
                            }
                            className={`${section.aspect} overflow-hidden rounded-gySm border cursor-pointer transition-colors ${
                              isSelected
                                ? 'border-[#93F1F7] ring-2 ring-[#93F1F7]'
                                : 'border-gy-border hover:border-gy-muted'
                            }`}
                          >
                            <img
                              src={option.thumb}
                              alt=""
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-3 p-5 border-t border-gy-border bg-gy-elevated/50 shrink-0">
          <button
            type="button"
            onClick={closeArtworkPicker}
            className="min-h-[44px] px-5 py-2 rounded-gySm bg-gy-elevated border border-gy-border text-gy-ink font-sans text-sm font-medium cursor-pointer hover:bg-gy-border transition-colors"
          >
            {artworkApiKey ? 'Cancel' : 'Close'}
          </button>
          {artworkApiKey && (
            <button
              type="button"
              onClick={handleApply}
              disabled={!data || loading}
              className="min-h-[44px] px-5 py-2 rounded-gySm font-sans text-sm font-medium cursor-pointer transition-colors bg-[#93F1F7] hover:bg-[#7ddbd2] text-black disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Apply
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
