import React, { useMemo, useState } from 'react';
import { Search, Gavel, ArrowRight, Clock, ShoppingBag, Check, Box } from 'lucide-react';
import type { PublicAuction } from '../api';
import {
  ARTWORK_STATUS_LABEL,
  formatCountdown,
  formatIdr,
  GALLERY_ASSETS,
  getCategoryLabel,
  getGalleryCategories,
} from '../assets';
import type { Artwork, ArtworkStatus, EditorialContent, SystemSettings } from '../../shared/types';
import { ArtworkImage } from './ArtworkImage';

interface CatalogViewProps {
  artworks: Artwork[];
  auctions: PublicAuction[];
  editorial: EditorialContent;
  settings: SystemSettings;
  serverOffsetMs: number;
  nowTickMs: number;
  initialStatusFilter?: 'all' | ArtworkStatus;
  cartIds: string[];
  onAddToCart: (artwork: Artwork) => void;
  onSelectArtwork: (artwork: Artwork) => void;
  onJumpToLiveAuctions: () => void;
  onExploreMuseum?: () => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  artworks,
  auctions,
  editorial,
  settings,
  serverOffsetMs,
  nowTickMs,
  initialStatusFilter = 'all',
  cartIds,
  onAddToCart,
  onSelectArtwork,
  onJumpToLiveAuctions,
  onExploreMuseum,
}) => {
  const [category, setCategory] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | ArtworkStatus>(initialStatusFilter);
  const [sizeFilter, setSizeFilter] = useState<'all' | 'small' | 'medium' | 'large'>('all');
  const [priceFilter, setPriceFilter] = useState<'all' | 'under15' | '15to30' | 'over30'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  React.useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  const categories = useMemo(() => getGalleryCategories(settings), [settings]);

  const auctionByArtwork = useMemo(() => {
    const map = new Map<string, PublicAuction>();
    for (const a of auctions) {
      if (a.status === 'active' || a.status === 'scheduled' || a.status === 'paused') {
        map.set(a.artworkId, a);
      }
    }
    return map;
  }, [auctions]);

  const filteredArtworks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return artworks.filter((art) => {
      if (
        category !== 'ALL' &&
        getCategoryLabel(art.category).toLowerCase() !== category.toLowerCase()
      ) {
        return false;
      }
      if (statusFilter !== 'all' && art.status !== statusFilter) return false;

      const maxDim = Math.max(art.dimensions.widthCm, art.dimensions.heightCm);
      if (sizeFilter === 'small' && maxDim >= 60) return false;
      if (sizeFilter === 'medium' && (maxDim < 60 || maxDim > 120)) return false;
      if (sizeFilter === 'large' && maxDim <= 120) return false;

      const auc = auctionByArtwork.get(art.id);
      const effectivePrice = auc
        ? auc.bidCount > 0
          ? auc.currentBid
          : auc.openingBid
        : art.priceIdr;

      if (priceFilter === 'under15' && effectivePrice >= 15000000) return false;
      if (
        priceFilter === '15to30' &&
        (effectivePrice < 15000000 || effectivePrice > 30000000)
      )
        return false;
      if (priceFilter === 'over30' && effectivePrice <= 30000000) return false;

      if (q) {
        const hay = `${art.title} ${art.medium} ${art.category} ${getCategoryLabel(art.category)} ${art.accessionNumber} ${art.story}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [artworks, category, statusFilter, sizeFilter, priceFilter, searchQuery, auctionByArtwork]);

  const featuredArtwork =
    artworks.find((a) => a.featured) || artworks[0] || null;
  const activeAuctionCount = auctions.filter((a) => a.status === 'active').length;

  return (
    <div className="space-y-8 pb-16">
      {/* Compact Editorial Hero Banner */}
      <section className="border-b border-stone-200 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 py-5 lg:py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-3.5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-stone-500">
                <span>South Jakarta Studio Curation</span>
                <span aria-hidden="true">·</span>
                <span>{activeAuctionCount} Live Auctions</span>
              </div>
              <h1 className="font-serif-display uppercase text-2xl md:text-3xl font-semibold text-stone-900 leading-tight text-balance">
                {editorial.heroTitle}
              </h1>
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-xl line-clamp-2">
                {editorial.heroSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {featuredArtwork && (
                <button
                  type="button"
                  onClick={() => onSelectArtwork(featuredArtwork)}
                  className="bg-[#1C1917] text-white px-4 py-2 text-[11px] font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  View Featured Work
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onJumpToLiveAuctions}
                className="border border-stone-300 bg-white text-stone-900 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Gavel className="w-3.5 h-3.5" />
                Live Auctions
              </button>
              {onExploreMuseum && (
                <button
                  type="button"
                  onClick={onExploreMuseum}
                  className="border border-stone-300 bg-[#FBF9F5] text-stone-900 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Box className="w-3.5 h-3.5" />
                  3D Museum Tour
                </button>
              )}
            </div>
          </div>

          <div
            onClick={() => featuredArtwork && onSelectArtwork(featuredArtwork)}
            className="lg:col-span-5 relative h-40 sm:h-44 lg:h-48 bg-stone-100 overflow-hidden cursor-pointer group"
          >
            <ArtworkImage
              src={editorial.heroBannerImage || featuredArtwork?.images[0]}
              alt={featuredArtwork?.title || editorial.heroTitle}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
            {featuredArtwork && (
              <div className="absolute bottom-0 left-0 right-0 p-4 text-white flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-widest text-stone-300">
                    Featured · {featuredArtwork.accessionNumber}
                  </p>
                  <p className="font-serif-display uppercase text-lg font-medium mt-0.5 truncate">
                    {featuredArtwork.title}
                  </p>
                  <p className="text-[11px] text-stone-300 truncate">
                    {featuredArtwork.medium} · {featuredArtwork.dimensions.label}
                  </p>
                </div>
                <span className="text-xs font-medium shrink-0 underline underline-offset-4">
                  View & Bid
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Sticky Product Menu & Filter Bar Right Below Hero */}
      <section className="sticky top-16 z-20 bg-[#FBF9F5]/95 backdrop-blur border-b border-stone-200">
        <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-2.5 sm:py-3 space-y-2 sm:space-y-3">
          {/* Category Menu Tabs */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-1 bg-[#EFECE5] p-1 overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setCategory('ALL')}
                className={`px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  category === 'ALL'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => setCategory(cat.name)}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    category.toLowerCase() === cat.name.toLowerCase()
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, medium, accession..."
                className="w-full border border-stone-300 bg-white pl-9 pr-3 py-1.5 text-xs focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
          </div>

          {/* Section Heading + Compact Attribute Dropdowns */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="hidden sm:flex items-baseline gap-2.5 min-w-0">
              <h2 className="font-serif-display uppercase text-lg sm:text-xl font-semibold text-stone-900 truncate">
                Available Works, Auctions & Archive
              </h2>
              <span className="text-xs text-stone-500 whitespace-nowrap shrink-0 tabular-nums">
                ({filteredArtworks.length})
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs overflow-x-auto pb-0.5 sm:pb-0 shrink-0">
              <select
                aria-label="Filter artwork status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | ArtworkStatus)}
                className="border border-stone-300 bg-white px-2 sm:px-2.5 py-1 sm:py-1.5 text-[11px] sm:text-xs focus:outline-none focus:border-[#1E3A8A] shrink-0"
              >
                <option value="all">All Statuses</option>
                <option value="available">Available (Direct Buy)</option>
                <option value="in_auction">Live Auction</option>
                <option value="upcoming">Upcoming Auction</option>
                <option value="sold">Sold</option>
              </select>

              <select
                aria-label="Filter artwork size"
                value={sizeFilter}
                onChange={(e) => setSizeFilter(e.target.value as 'all' | 'small' | 'medium' | 'large')}
                className="border border-stone-300 bg-white px-2 sm:px-2.5 py-1 sm:py-1.5 text-[11px] sm:text-xs focus:outline-none focus:border-[#1E3A8A] shrink-0"
              >
                <option value="all">All Dimensions</option>
                <option value="small">Small (&lt; 60 cm)</option>
                <option value="medium">Medium (60–120 cm)</option>
                <option value="large">Large (&gt; 120 cm)</option>
              </select>

              <select
                aria-label="Filter price range"
                value={priceFilter}
                onChange={(e) => setPriceFilter(e.target.value as 'all' | 'under15' | '15to30' | 'over30')}
                className="border border-stone-300 bg-white px-2 sm:px-2.5 py-1 sm:py-1.5 text-[11px] sm:text-xs focus:outline-none focus:border-[#1E3A8A] shrink-0"
              >
                <option value="all">All Price Ranges</option>
                <option value="under15">Under Rp 15M</option>
                <option value="15to30">Rp 15M – Rp 30M</option>
                <option value="over30">Above Rp 30M</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Grid */}
      <section className="max-w-[1280px] mx-auto px-3 sm:px-6 space-y-4 sm:space-y-6">
        <div className="flex sm:hidden items-baseline justify-between gap-2 pt-1">
          <h2 className="font-serif-display uppercase text-base font-semibold text-stone-900 truncate">
            Available Works & Archive
          </h2>
          <span className="text-[11px] text-stone-500 tabular-nums shrink-0">
            {filteredArtworks.length} items
          </span>
        </div>

        {/* Tokopedia-style 2-Column Mobile / Multi-Column Desktop Product Grid */}
        {filteredArtworks.length === 0 ? (
          <div className="bg-white border border-stone-200 p-10 text-center space-y-3 rounded-lg sm:rounded-none">
            <p className="font-serif-display uppercase text-lg sm:text-xl text-stone-800">
              No artworks match your current filters
            </p>
            <p className="text-xs sm:text-sm text-stone-500">
              Try adjusting the category, size range, or search keywords.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('ALL');
                setStatusFilter('all');
                setSizeFilter('all');
                setPriceFilter('all');
                setSearchQuery('');
              }}
              className="mt-2 border border-stone-300 px-4 py-2 text-xs font-medium hover:bg-stone-50"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-4">
            {filteredArtworks.map((art) => {
              const auc = auctionByArtwork.get(art.id);
              const isLive = auc?.status === 'active';
              const isScheduled = auc?.status === 'scheduled';
              const remainingMs = auc
                ? isScheduled
                  ? Math.max(0, Date.parse(auc.startTime) - (nowTickMs + serverOffsetMs))
                  : Math.max(0, Date.parse(auc.endTime) - (nowTickMs + serverOffsetMs))
                : 0;
              const canCart =
                art.status === 'available' &&
                (art.saleMode === 'direct' || art.saleMode === 'both');
              const inCart = cartIds.includes(art.id);
              const displayPrice =
                isLive || isScheduled
                  ? auc!.bidCount > 0
                    ? auc!.currentBid
                    : auc!.openingBid
                  : art.priceIdr;

              return (
                <article
                  key={art.id}
                  onClick={() => onSelectArtwork(art)}
                  className="bg-white border border-stone-200 rounded-lg sm:rounded-sm overflow-hidden cursor-pointer group hover:-translate-y-0.5 hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-square sm:aspect-[4/3] bg-[#EFECE5] overflow-hidden relative">
                      <ArtworkImage
                        src={art.images[0]}
                        alt={art.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>

                    <div className="p-2.5 sm:p-3.5 space-y-1">
                      <h3 className="font-serif-display uppercase text-xs sm:text-sm font-semibold text-stone-900 group-hover:text-[#1E3A8A] transition-colors line-clamp-2 leading-snug min-h-[2rem] sm:min-h-[2.35rem]">
                        {art.title}
                      </h3>

                      <p className="font-sans tabular-nums text-sm sm:text-base font-bold text-stone-900 leading-tight">
                        {formatIdr(displayPrice)}
                      </p>

                      <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] text-stone-500 pt-0.5">
                        <span className="truncate">
                          {getCategoryLabel(art.category)} · {art.dimensions.label}
                        </span>
                      </div>

                      <div className="text-[10px] sm:text-[11px] flex items-center justify-between gap-1 pt-0.5">
                        {isLive || isScheduled ? (
                          <span className="text-[#9A3412] font-medium flex items-center gap-1 tabular-nums truncate">
                            <Clock className="w-3 h-3 shrink-0" />
                            {formatCountdown(remainingMs)} · {auc!.bidCount} bids
                          </span>
                        ) : (
                          <span
                            className={`font-medium truncate ${
                              art.status === 'available'
                                ? 'text-[#1E3A8A]'
                                : 'text-stone-500'
                            }`}
                          >
                            {ARTWORK_STATUS_LABEL[art.status] || art.status} · {art.year}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-2.5 pb-2.5 sm:px-3.5 sm:pb-3.5 pt-1">
                    {canCart ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddToCart(art);
                        }}
                        className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded sm:rounded-none border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                          inCart
                            ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A]'
                            : 'border-stone-300 text-stone-800 hover:border-[#1C1917] hover:bg-stone-50'
                        }`}
                      >
                        {inCart ? (
                          <>
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            In Cart
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                            Add to Cart
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="w-full text-center py-1.5 border border-stone-100 bg-[#FBF9F5] rounded sm:rounded-none text-[11px] font-medium text-stone-600">
                        {isLive
                          ? 'Live Bid Room'
                          : isScheduled
                            ? 'Upcoming Lot'
                            : 'View Artwork'}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Curatorial Story Section */}
      <section className="max-w-[1280px] mx-auto px-6">
        <div className="bg-white border border-stone-200 grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 min-h-[280px] bg-stone-100 overflow-hidden">
            <ArtworkImage
              src={GALLERY_ASSETS.heroStudioAtelier}
              alt="Soullmon Gallery painting studio atelier"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-7 p-8 lg:p-12 flex flex-col justify-center space-y-5">
            <p className="text-xs uppercase tracking-widest text-stone-500">
              Curatorial Story & Authenticity Standards
            </p>
            <h2 className="font-serif-display uppercase text-3xl font-semibold text-stone-900">
              Directly From the Studio to Your Collection
            </h2>
            <p className="text-sm text-stone-700 leading-relaxed max-w-prose">
              {editorial.curatorialNote}
            </p>
            <p className="text-sm text-stone-600 leading-relaxed max-w-prose">
              {editorial.collectionStatement}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
