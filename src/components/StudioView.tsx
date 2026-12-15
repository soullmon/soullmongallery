import React, { useMemo, useState } from 'react';
import type { PublicAuction } from '../api';
import type { Artwork, EditorialContent, SystemSettings } from '../../shared/types';
import { ArtworkImage } from './ArtworkImage';

interface StudioViewProps {
  editorial: EditorialContent;
  artworks: Artwork[];
  auctions: PublicAuction[];
  settings?: SystemSettings;
  onSelectArtwork: (artwork: Artwork) => void;
}

function getMasonryColumnClass(count: number): string {
  if (count <= 1) return 'columns-1 max-w-[220px]';
  if (count === 2) return 'columns-2 max-w-[440px]';
  if (count === 3) return 'columns-2 sm:columns-3 max-w-[660px]';
  if (count === 4) return 'columns-2 sm:columns-4 max-w-[880px]';
  if (count === 5) return 'columns-2 sm:columns-3 md:columns-5 max-w-[1100px]';
  return 'columns-2 sm:columns-3 md:columns-5 lg:columns-6';
}

export const StudioView: React.FC<StudioViewProps> = ({
  editorial,
  artworks,
  settings,
  onSelectArtwork,
}) => {
  const [selectedYear, setSelectedYear] = useState<string>('all');

  const years = useMemo(() => {
    const unique = Array.from(new Set(artworks.map((a) => a.year).filter(Boolean)));
    return unique.sort((a, b) => Number(b) - Number(a) || b.localeCompare(a));
  }, [artworks]);

  const groupedByYear = useMemo(() => {
    const filteredYears = selectedYear === 'all' ? years : years.filter((y) => y === selectedYear);
    return filteredYears
      .map((year) => ({
        year,
        items: artworks.filter((a) => a.year === year),
      }))
      .filter((group) => group.items.length > 0);
  }, [artworks, years, selectedYear]);

  return (
    <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* Artist Profile & Short Description */}
      <section className="bg-white border border-stone-200 p-4 sm:p-5 md:p-6 flex flex-row items-center gap-4 md:gap-6">
        <div className="w-16 h-16 sm:w-24 sm:h-24 shrink-0 bg-stone-100 overflow-hidden">
          <ArtworkImage
            src={editorial.artistImage || '/profile.jpeg'}
            alt="Portrait of Artist Soullmon"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-[10px] sm:text-[11px] uppercase tracking-widest text-stone-500">
                Artist Profile & Artwork Archive
              </p>
              <h1 className="font-serif-display uppercase text-xl sm:text-2xl font-semibold text-stone-900">
                SOULLMON
              </h1>
            </div>
            <div className="hidden sm:flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
              <span>{editorial.artistOrigin}</span>
              <span aria-hidden="true">·</span>
              <span>{editorial.artistResidence}</span>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-3xl line-clamp-3 sm:line-clamp-none">
            {editorial.artistBio}
          </p>
          <p className="text-[11px] sm:text-xs text-stone-500 pt-0.5">
            Services & Partnerships:{' '}
            <a
              href={`mailto:${settings?.studioEmail || 'studio@soullmongallery.com'}`}
              className="text-stone-800 hover:underline"
            >
              {settings?.studioEmail || 'studio@soullmongallery.com'}
            </a>
          </p>
        </div>
      </section>

      {/* Year-by-Year Uncropped Pure-Image Collage Archive */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-stone-200 pb-4">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-stone-500">
              Chronology of Works
            </p>
            <h2 className="font-serif-display uppercase text-2xl sm:text-3xl font-semibold text-stone-900 mt-0.5">
              Archive by Year
            </h2>
          </div>

          {years.length > 0 && (
            <div className="flex items-center gap-1 bg-[#EFECE5] p-1 overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setSelectedYear('all')}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedYear === 'all'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                All Years ({artworks.length})
              </button>
              {years.map((year) => (
                <button
                  type="button"
                  key={year}
                  onClick={() => setSelectedYear(year)}
                  className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    selectedYear === year
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {year}
                </button>
              ))}
            </div>
          )}
        </div>

        {groupedByYear.length === 0 ? (
          <div className="bg-white border border-stone-200 p-10 text-center text-sm text-stone-500">
            No artworks recorded in the archive yet.
          </div>
        ) : (
          <div className="space-y-8">
            {groupedByYear.map((group) => (
              <div key={group.year} className="space-y-3">
                <div className="flex items-baseline justify-between border-b border-stone-200 pb-2">
                  <h3 className="font-serif-display uppercase text-lg sm:text-xl font-semibold text-stone-900">
                    Year {group.year}
                  </h3>
                  <span className="text-[11px] sm:text-xs text-stone-500 tabular-nums">
                    {group.items.length} {group.items.length === 1 ? 'work' : 'works'}
                  </span>
                </div>

                {/* Uncropped Pure-Image Masonry Collage Following Each Image's Natural Ratio */}
                <div className={`${getMasonryColumnClass(group.items.length)} gap-2`}>
                  {group.items.map((art) => (
                    <button
                      type="button"
                      key={art.id}
                      onClick={() => onSelectArtwork(art)}
                      aria-label={art.title}
                      title={art.title}
                      className="block w-full break-inside-avoid mb-2 overflow-hidden bg-[#EFECE5] border border-stone-200 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A]"
                    >
                      <ArtworkImage
                        src={art.images[0]}
                        alt={art.title}
                        className="w-full h-auto block transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
