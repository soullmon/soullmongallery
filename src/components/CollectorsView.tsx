import React, { useMemo, useState } from 'react';
import { Award, MapPin, MessageSquareQuote, Search, UserCheck } from 'lucide-react';
import type { Artwork, PublicCollectorEntry } from '../../shared/types';
import { ArtworkImage } from './ArtworkImage';

interface CollectorsViewProps {
  collectors: PublicCollectorEntry[];
  artworks: Artwork[];
  onSelectArtwork: (artwork: Artwork) => void;
}

const ACQUISITION_LABEL: Record<PublicCollectorEntry['acquisitionType'], string> = {
  direct_buy: 'Direct Purchase',
  auction_win: 'Auction Winner',
};

export const CollectorsView: React.FC<CollectorsViewProps> = ({
  collectors,
  artworks,
  onSelectArtwork,
}) => {
  const [filterType, setFilterType] = useState<'all' | PublicCollectorEntry['acquisitionType']>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const artworkById = useMemo(() => {
    const map = new Map<string, Artwork>();
    for (const art of artworks) {
      map.set(art.id, art);
    }
    return map;
  }, [artworks]);

  const filteredCollectors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return collectors.filter((entry) => {
      if (filterType !== 'all' && entry.acquisitionType !== filterType) return false;
      if (q) {
        const hay = `${entry.collectorName} ${entry.collectorComment || ''} ${entry.city || ''} ${entry.artworkTitle} ${entry.accessionNumber} ${entry.certificateNo} ${entry.acquiredYear}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [collectors, filterType, searchQuery]);

  const uniqueCollectorCount = useMemo(() => {
    return new Set(collectors.map((c) => c.collectorName.trim().toLowerCase())).size;
  }, [collectors]);

  return (
    <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-6 sm:py-12 space-y-8 sm:space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 border-b border-stone-200 pb-6 sm:pb-8">
        <div className="space-y-2 max-w-2xl">
          <p className="text-[11px] sm:text-xs uppercase tracking-widest text-stone-500">
            Acquisition & Ownership Registry · soullmongallery
          </p>
          <h1 className="font-serif-display uppercase text-2xl sm:text-4xl font-semibold text-stone-900">
            Verified Collectors Registry
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            Public registry of collectors with completed purchases or official gallery auction orders.
          </p>
        </div>

        <div className="flex items-center justify-between sm:justify-start gap-6 shrink-0 border border-stone-200 bg-white px-4 sm:px-6 py-3 sm:py-4 w-full sm:w-auto">
          <div>
            <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-stone-500">Collected Works</p>
            <p className="font-sans tabular-nums text-xl sm:text-2xl font-semibold text-stone-900 mt-0.5">
              {collectors.length}
            </p>
          </div>
          <div className="h-8 w-px bg-stone-200" />
          <div>
            <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-stone-500">Recorded Collectors</p>
            <p className="font-sans tabular-nums text-xl sm:text-2xl font-semibold text-stone-900 mt-0.5">
              {uniqueCollectorCount}
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-1 bg-[#EFECE5] p-1 overflow-x-auto max-w-full">
          {[
            { id: 'all' as const, label: 'All Acquisitions' },
            { id: 'direct_buy' as const, label: 'Direct Purchase' },
            { id: 'auction_win' as const, label: 'Auction Winner' },
          ].map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => setFilterType(tab.id)}
              className={`px-3 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                filterType === tab.id
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search collector, artwork, or COA..."
            className="w-full border border-stone-300 bg-white pl-10 pr-4 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
          />
        </div>
      </div>

      {/* Collector Entries */}
      {filteredCollectors.length === 0 ? (
        <div className="bg-white border border-stone-200 p-10 text-center space-y-2 rounded-lg sm:rounded-none">
          <p className="font-serif-display uppercase text-lg sm:text-xl text-stone-800">
            {collectors.length === 0 ? 'No collector records yet' : 'No matching collector records found'}
          </p>
          <p className="text-xs text-stone-500">
            {collectors.length === 0
              ? 'Verified collector records will appear here after an order is paid.'
              : 'Try adjusting your search or acquisition filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-6">
          {filteredCollectors.map((entry) => {
            const matchedArtwork = artworkById.get(entry.artworkId);
            return (
              <article
                key={entry.id}
                onClick={() => matchedArtwork && onSelectArtwork(matchedArtwork)}
                className={`bg-white border border-stone-200 rounded-lg sm:rounded-none flex flex-row items-stretch overflow-hidden transition-all ${
                  matchedArtwork ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md group' : ''
                }`}
              >
                <div className="w-24 sm:w-28 md:w-32 min-h-[116px] bg-[#EFECE5] shrink-0 overflow-hidden">
                  <ArtworkImage
                    src={entry.artworkImage}
                    alt={entry.artworkTitle}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>

                <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3">
                  <div className="space-y-1 sm:space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] uppercase tracking-wider text-stone-500">
                      <span className="truncate">{entry.accessionNumber}</span>
                      <span className="text-stone-700 font-medium shrink-0">
                        {ACQUISITION_LABEL[entry.acquisitionType]} · {entry.acquiredYear}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-2.5">
                      {entry.collectorAvatarUrl ? (
                        <img
                          src={entry.collectorAvatarUrl}
                          alt={entry.collectorName}
                          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover border border-stone-200 shrink-0"
                        />
                      ) : (
                        <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#EFECE5] border border-stone-200 flex items-center justify-center shrink-0">
                          <UserCheck className="w-3.5 h-3.5 text-[#1E3A8A]" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <h2 className="font-serif-display uppercase text-sm sm:text-xl font-semibold text-stone-900 group-hover:text-[#1E3A8A] transition-colors truncate">
                          {entry.collectorName}
                        </h2>
                        {entry.city && (
                          <p className="text-[11px] sm:text-xs text-stone-500 flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 text-stone-400 shrink-0" />
                            {entry.city}
                          </p>
                        )}
                      </div>
                    </div>

                    {entry.collectorComment && (
                      <blockquote className="border-l-2 border-[#1E3A8A]/40 pl-2.5 py-0.5 text-xs text-stone-700 italic leading-relaxed flex items-start gap-1.5">
                        <MessageSquareQuote className="w-3.5 h-3.5 text-[#1E3A8A]/60 shrink-0 mt-0.5" />
                        <span className="line-clamp-3">“{entry.collectorComment}”</span>
                      </blockquote>
                    )}
                  </div>

                  <div className="pt-2 sm:pt-3 border-t border-stone-100 flex items-end justify-between gap-2 sm:gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] sm:text-[11px] text-stone-500">Acquired Artwork</p>
                      <p className="text-xs sm:text-sm font-medium text-stone-900 truncate">
                        {entry.artworkTitle} ({entry.artworkYear})
                      </p>
                      <p className="text-[10px] sm:text-[11px] text-stone-500 mt-0.5 flex items-center gap-1 truncate">
                        <Award className="w-3 h-3 text-[#9A3412] shrink-0" />
                        {entry.certificateNo}
                      </p>
                    </div>

                    {matchedArtwork && (
                      <span className="text-[11px] sm:text-xs font-medium text-[#1E3A8A] shrink-0 underline underline-offset-4">
                        View Work
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
