import React, { useMemo, useState } from 'react';
import type { PublicAuction } from '../api';
import { ARTWORK_STATUS_LABEL, formatIdr, getCategoryLabel } from '../assets';
import type { Artwork, EditorialContent } from '../../shared/types';
import { ArtworkImage } from './ArtworkImage';

interface StudioViewProps {
  editorial: EditorialContent;
  artworks: Artwork[];
  auctions: PublicAuction[];
  onSelectArtwork: (artwork: Artwork) => void;
}

export const StudioView: React.FC<StudioViewProps> = ({
  editorial,
  artworks,
  auctions,
  onSelectArtwork,
}) => {
  const [selectedYear, setSelectedYear] = useState<string>('all');

  const auctionByArtwork = useMemo(() => {
    const map = new Map<string, PublicAuction>();
    for (const a of auctions) {
      if (a.status === 'active' || a.status === 'scheduled' || a.status === 'paused') {
        map.set(a.artworkId, a);
      }
    }
    return map;
  }, [auctions]);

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
    <div className="max-w-[1280px] mx-auto px-6 py-8 space-y-10">
      {/* Artist Profile & Short Description */}
      <section className="bg-white border border-stone-200 p-5 md:p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5 md:gap-6">
        <div className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 bg-stone-100 overflow-hidden">
          <ArtworkImage
            src={editorial.artistImage || '/profile.jpeg'}
            alt="Portrait of Artist Soullmon"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-widest text-stone-500">
                Artist Profile & Artwork Archive
              </p>
              <h1 className="font-serif-display uppercase text-2xl font-semibold text-stone-900">
                SOULLMON
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
              <span>{editorial.artistOrigin}</span>
              <span aria-hidden="true">·</span>
              <span>{editorial.artistResidence}</span>
            </div>
          </div>

          <p className="text-sm text-stone-600 leading-relaxed max-w-3xl">
            {editorial.artistBio}
          </p>
        </div>
      </section>

      {/* Year-by-Year Clickable Artwork Archive */}
      <section className="space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 pb-6">
          <div>
            <p className="text-xs uppercase tracking-widest text-stone-500">
              Chronology of Works
            </p>
            <h2 className="font-serif-display uppercase text-3xl font-semibold text-stone-900 mt-1">
              Archive by Year
            </h2>
          </div>

          {years.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 bg-[#EFECE5] p-1">
              <button
                type="button"
                onClick={() => setSelectedYear('all')}
                className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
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
                  className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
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
          <div className="bg-white border border-stone-200 p-12 text-center text-sm text-stone-500">
            No artworks recorded in the archive yet.
          </div>
        ) : (
          <div className="space-y-12">
            {groupedByYear.map((group) => (
              <div key={group.year} className="space-y-5">
                <div className="flex items-baseline justify-between border-b border-stone-200 pb-3">
                  <h3 className="font-serif-display uppercase text-2xl font-semibold text-stone-900">
                    Year {group.year}
                  </h3>
                  <span className="text-xs text-stone-500">
                    {group.items.length} {group.items.length === 1 ? 'work' : 'works'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                  {group.items.map((art) => {
                    const auc = auctionByArtwork.get(art.id);
                    const isLiveOrScheduled =
                      auc?.status === 'active' || auc?.status === 'scheduled';
                    const displayPrice = isLiveOrScheduled
                      ? auc!.bidCount > 0
                        ? auc!.currentBid
                        : auc!.openingBid
                      : art.priceIdr;

                    return (
                      <article
                        key={art.id}
                        onClick={() => onSelectArtwork(art)}
                        className="bg-white border border-stone-200 cursor-pointer group hover:-translate-y-0.5 hover:shadow-md transition-all flex flex-col justify-between"
                      >
                        <div>
                          <div className="aspect-[4/3] bg-[#EFECE5] overflow-hidden relative">
                            <ArtworkImage
                              src={art.images[0]}
                              alt={art.title}
                              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                            />
                          </div>

                          <div className="p-6 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                              <span>{art.accessionNumber}</span>
                              <span
                                className={`font-medium ${
                                  art.status === 'in_auction'
                                    ? 'text-[#9A3412]'
                                    : art.status === 'available'
                                      ? 'text-[#1E3A8A]'
                                      : 'text-stone-500'
                                }`}
                              >
                                {ARTWORK_STATUS_LABEL[art.status] || art.status}
                              </span>
                            </div>

                            <h4 className="font-serif-display uppercase text-xl font-semibold text-stone-900 group-hover:text-[#1E3A8A] transition-colors">
                              {art.title}
                            </h4>

                            <p className="text-xs text-stone-600 line-clamp-1">
                              {getCategoryLabel(art.category)} · {art.medium} ·{' '}
                              <span className="tabular-nums">{art.dimensions.label}</span>
                            </p>
                          </div>
                        </div>

                        <div className="px-6 py-4 border-t border-stone-100 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[11px] text-stone-500">
                              {isLiveOrScheduled
                                ? auc!.status === 'scheduled'
                                  ? 'Upcoming Auction'
                                  : auc!.bidCount > 0
                                    ? `Highest Bid (${auc!.bidCount} bids)`
                                    : 'Opening Bid'
                                : art.status === 'sold'
                                  ? 'Sold Archive'
                                  : 'Direct Purchase Price'}
                            </p>
                            <p className="font-sans tabular-nums text-sm font-semibold text-stone-900">
                              {formatIdr(displayPrice)}
                            </p>
                          </div>

                          <span className="text-xs font-medium text-[#1E3A8A] underline underline-offset-4">
                            View Details
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
