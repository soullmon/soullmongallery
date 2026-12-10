import React, { useMemo, useState } from 'react';
import { Search, Gavel, ArrowRight, Clock, ShoppingBag, Check } from 'lucide-react';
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
    <div className="space-y-16 pb-16">
      {/* Editorial Hero Banner */}
      <section className="border-b border-stone-200 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-stone-500">
                <span>South Jakarta Studio Curation</span>
                <span aria-hidden="true">·</span>
                <span>{activeAuctionCount} Live Auctions</span>
              </div>
              <h1 className="font-serif-display uppercase text-4xl md:text-5xl font-semibold text-stone-900 leading-tight text-balance">
                {editorial.heroTitle}
              </h1>
              <p className="text-base text-stone-600 leading-relaxed max-w-xl">
                {editorial.heroSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {featuredArtwork && (
                <button
                  type="button"
                  onClick={() => onSelectArtwork(featuredArtwork)}
                  className="bg-[#1C1917] text-white px-6 py-3 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  View Featured Work
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onJumpToLiveAuctions}
                className="border border-stone-300 bg-white text-stone-900 px-6 py-3 text-xs font-semibold uppercase tracking-wider hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Gavel className="w-4 h-4" />
                Follow Live Auctions
              </button>
            </div>
          </div>

          <div
            onClick={() => featuredArtwork && onSelectArtwork(featuredArtwork)}
            className="lg:col-span-6 relative min-h-[320px] lg:min-h-[400px] bg-stone-100 overflow-hidden cursor-pointer group"
          >
            <ArtworkImage
              src={editorial.heroBannerImage || featuredArtwork?.images[0]}
              alt={featuredArtwork?.title || editorial.heroTitle}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
            {featuredArtwork && (
              <div className="absolute bottom-0 left-0 right-0 p-6 text-white flex items-end justify-between gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-widest text-stone-300">
                    Featured Work · {featuredArtwork.accessionNumber}
                  </p>
                  <p className="font-serif-display uppercase text-2xl font-medium mt-1">
                    {featuredArtwork.title}
                  </p>
                  <p className="text-xs text-stone-300 mt-0.5">
                    {featuredArtwork.medium} · {featuredArtwork.dimensions.label}
                  </p>
                </div>
                <span className="text-sm font-medium shrink-0 underline underline-offset-4">
                  View & Bid
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Catalog Filter & Exploration Grid */}
      <section className="max-w-[1280px] mx-auto px-6 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 pb-6">
          <div>
            <p className="text-xs uppercase tracking-widest text-stone-500">
              Collection Catalog & Discovery
            </p>
            <h2 className="font-serif-display uppercase text-3xl font-semibold text-stone-900 mt-1">
              Available Works, Auctions & Archive
            </h2>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, medium, or accession no..."
              className="w-full border border-stone-300 bg-white pl-10 pr-4 py-2.5 text-xs focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>
        </div>

        {/* Category Segmented Bar + Attribute Dropdowns */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 bg-[#EFECE5] p-1">
            <button
              type="button"
              onClick={() => setCategory('ALL')}
              className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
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
                className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  category.toLowerCase() === cat.name.toLowerCase()
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <select
              aria-label="Filter artwork status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ArtworkStatus)}
              className="border border-stone-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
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
              className="border border-stone-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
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
              className="border border-stone-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="all">All Price Ranges</option>
              <option value="under15">Under Rp 15M</option>
              <option value="15to30">Rp 15M – Rp 30M</option>
              <option value="over30">Above Rp 30M</option>
            </select>
          </div>
        </div>

        {/* 3-Column Museum Catalog Grid */}
        {filteredArtworks.length === 0 ? (
          <div className="bg-white border border-stone-200 p-12 text-center space-y-3">
            <p className="font-serif-display uppercase text-xl text-stone-800">
              No artworks match your current filters
            </p>
            <p className="text-sm text-stone-500">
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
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

                    <div className="p-6 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                        <span>
                          {getCategoryLabel(art.category)} · {art.year}
                        </span>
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

                      <h3 className="font-serif-display uppercase text-xl font-semibold text-stone-900 group-hover:text-[#1E3A8A] transition-colors">
                        {art.title}
                      </h3>

                      <p className="text-xs text-stone-600 line-clamp-1">
                        {art.medium} · <span className="tabular-nums">{art.dimensions.label}</span>
                      </p>
                    </div>
                  </div>

                  <div className="px-6 py-4 border-t border-stone-100 flex items-center justify-between gap-3">
                    {isLive || isScheduled ? (
                      <div>
                        <p className="text-[11px] text-stone-500">
                          {isScheduled
                            ? 'Opening Bid'
                            : auc!.bidCount > 0
                              ? `Highest Bid (${auc!.bidCount} bids)`
                              : 'Opening Bid'}
                        </p>
                        <p className="font-sans tabular-nums text-base font-semibold text-stone-900">
                          {formatIdr(
                            auc!.bidCount > 0 ? auc!.currentBid : auc!.openingBid
                          )}
                        </p>
                      </div>
                    ) : (
                      <div>
                        <p className="text-[11px] text-stone-500">
                          {art.status === 'sold' ? 'Sold' : 'Direct Purchase Price'}
                        </p>
                        <p className="font-sans tabular-nums text-base font-semibold text-stone-900">
                          {formatIdr(art.priceIdr)}
                        </p>
                      </div>
                    )}

                    {(isLive || isScheduled) ? (
                      <div className="text-right tabular-nums text-xs text-[#9A3412] flex items-center gap-1 font-medium">
                        <Clock className="w-3.5 h-3.5" />
                        {formatCountdown(remainingMs)}
                      </div>
                    ) : canCart ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddToCart(art);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs font-medium transition-colors shrink-0 ${
                          inCart
                            ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A]'
                            : 'border-stone-300 text-stone-800 hover:border-[#1C1917] hover:bg-stone-50'
                        }`}
                      >
                        {inCart ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            In Cart
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-3.5 h-3.5" />
                            Add to Cart
                          </>
                        )}
                      </button>
                    ) : null}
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
