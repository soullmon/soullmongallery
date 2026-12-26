import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Gavel,
  ArrowRight,
  Clock,
  ShoppingBag,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { PublicAuction } from '../api';
import {
  ARTWORK_STATUS_LABEL,
  formatCountdown,
  GALLERY_ASSETS,
  getCategoryLabel,
  getGalleryCategories,
} from '../assets';
import { useCurrency } from '../currency';
import type { Artwork, ArtworkStatus, EditorialContent, SystemSettings } from '../../shared/types';
import { ArtworkImage } from './ArtworkImage';

interface CatalogViewProps {
  artworks: Artwork[];
  auctions: PublicAuction[];
  editorial: EditorialContent;
  settings: SystemSettings;
  serverOffsetMs: number;
  nowTickMs: number;
  initialStatusFilter?: 'all' | 'rentable' | ArtworkStatus;
  cartIds: string[];
  onAddToCart: (artwork: Artwork) => void;
  onSelectArtwork: (artwork: Artwork) => void;
  onJumpToLiveAuctions: () => void;
  onOpenPolicy?: (tab: 'terms' | 'privacy') => void;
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
  onOpenPolicy,
}) => {
  const { formatPrice } = useCurrency();
  const [category, setCategory] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'rentable' | ArtworkStatus>(initialStatusFilter);
  const [sizeFilter, setSizeFilter] = useState<'all' | 'small' | 'medium' | 'large'>('all');
  const [priceFilter, setPriceFilter] = useState<'all' | 'under15' | '15to30' | 'over30'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [signatureMode, setSignatureMode] = useState(false);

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

  const signatureCount = useMemo(
    () => artworks.filter((a) => Boolean(a.signatureStyle)).length,
    [artworks]
  );
  const openPaletteCount = useMemo(
    () => artworks.filter((a) => !a.signatureStyle).length,
    [artworks]
  );

  const filteredArtworks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return artworks.filter((art) => {
      if (signatureMode ? !art.signatureStyle : Boolean(art.signatureStyle)) {
        return false;
      }
      if (
        category !== 'ALL' &&
        getCategoryLabel(art.category).toLowerCase() !== category.toLowerCase()
      ) {
        return false;
      }
      if (statusFilter === 'rentable') {
        if (!art.rental?.enabled || art.status === 'sold') return false;
      } else if (statusFilter !== 'all' && art.status !== statusFilter) {
        return false;
      }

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
  }, [artworks, signatureMode, category, statusFilter, sizeFilter, priceFilter, searchQuery, auctionByArtwork]);

  const featuredSlides = useMemo(() => {
    const starred = artworks.filter((a) => a.featured);
    if (starred.length > 0) return starred;
    return artworks.length > 0 ? [artworks[0]] : [];
  }, [artworks]);

  const [featuredSlideIdx, setFeaturedSlideIdx] = useState(0);
  const [isFeaturedPaused, setIsFeaturedPaused] = useState(false);
  const featuredTouchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (featuredSlides.length <= 1) {
      setFeaturedSlideIdx(0);
    } else if (featuredSlideIdx >= featuredSlides.length) {
      setFeaturedSlideIdx(0);
    }
  }, [featuredSlides.length, featuredSlideIdx]);

  useEffect(() => {
    if (featuredSlides.length <= 1 || isFeaturedPaused) return;
    const timer = window.setInterval(() => {
      setFeaturedSlideIdx((prev) => (prev + 1) % featuredSlides.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [featuredSlides.length, isFeaturedPaused]);

  const safeSlideIdx =
    featuredSlides.length > 0 ? featuredSlideIdx % featuredSlides.length : 0;
  const featuredArtwork = featuredSlides[safeSlideIdx] || null;
  const activeAuctionCount = auctions.filter((a) => a.status === 'active').length;

  return (
    <div
      className={`space-y-8 pb-16 transition-colors duration-500 ${
        signatureMode ? 'soullmon-mode-bg text-white' : ''
      }`}
    >
      <div>
      {/* Compact Full-Bleed Background Hero Banner */}
      <section className={`relative overflow-hidden bg-stone-900 ${onOpenPolicy ? '' : 'border-b border-stone-200'}`}>
        <div className="absolute inset-0">
          <ArtworkImage
            src={editorial.heroBannerImage || GALLERY_ASSETS.heroStudioAtelier}
            fallbackSrcs={[
              GALLERY_ASSETS.heroStudioAtelier,
              ...(featuredArtwork?.images || []),
            ]}
            alt={editorial.heroTitle || featuredArtwork?.title || 'soullmongallery'}
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/50 via-black/25 to-transparent" />
        </div>

        <div className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 py-5 sm:py-6 lg:py-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-3.5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-stone-100">
                <span>Curation</span>
                <span aria-hidden="true">·</span>
                <span>{activeAuctionCount} Live Auctions</span>
              </div>
              <h1 className="font-serif-display uppercase text-2xl sm:text-3xl font-semibold text-white leading-tight text-balance">
                {editorial.heroTitle}
              </h1>
              <p className="text-xs sm:text-sm text-stone-100 leading-relaxed max-w-xl line-clamp-2">
                {editorial.heroSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {featuredArtwork && (
                <button
                  type="button"
                  onClick={() => onSelectArtwork(featuredArtwork)}
                  className="btn-soullmon-gradient px-4 py-2 text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm"
                >
                  View Featured Work
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onJumpToLiveAuctions}
                className="border border-white/65 bg-white/15 backdrop-blur-sm text-white px-4 py-2 text-[11px] font-semibold uppercase tracking-wider hover:bg-white/25 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Gavel className="w-3.5 h-3.5" />
                Live Auctions
              </button>
            </div>
          </div>

          {featuredArtwork && (
            <div
              className="lg:col-span-5"
              onMouseEnter={() => setIsFeaturedPaused(true)}
              onMouseLeave={() => setIsFeaturedPaused(false)}
              onTouchStart={(e) => {
                featuredTouchStartXRef.current = e.touches[0]?.clientX ?? null;
                setIsFeaturedPaused(true);
              }}
              onTouchCancel={() => {
                featuredTouchStartXRef.current = null;
                setIsFeaturedPaused(false);
              }}
              onTouchEnd={(e) => {
                const startX = featuredTouchStartXRef.current;
                const endX = e.changedTouches[0]?.clientX ?? null;
                featuredTouchStartXRef.current = null;
                setIsFeaturedPaused(false);
                if (startX === null || endX === null || featuredSlides.length <= 1) return;
                const delta = endX - startX;
                if (delta > 40) {
                  setFeaturedSlideIdx(
                    (prev) => (prev - 1 + featuredSlides.length) % featuredSlides.length
                  );
                } else if (delta < -40) {
                  setFeaturedSlideIdx((prev) => (prev + 1) % featuredSlides.length);
                }
              }}
            >
              <div className="relative w-full h-44 sm:h-48 lg:h-52 overflow-hidden shadow-md group bg-stone-900">
                <button
                  type="button"
                  onClick={() => onSelectArtwork(featuredArtwork)}
                  className="relative block w-full h-full text-left"
                >
                  <ArtworkImage
                    key={featuredArtwork.id}
                    src={featuredArtwork.images[0]}
                    fallbackSrcs={featuredArtwork.images.slice(1)}
                    alt={featuredArtwork.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                  <div className="absolute bottom-0 left-0 right-0 px-4 pt-4 pb-5 text-white flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-widest text-stone-200">
                        Featured · {featuredArtwork.accessionNumber}
                      </p>
                      <p className="font-serif-display uppercase text-lg font-medium mt-0.5 truncate">
                        {featuredArtwork.title}
                      </p>
                      <p className="text-[11px] text-stone-200 truncate">
                        {featuredArtwork.medium} · {featuredArtwork.dimensions.label}
                      </p>
                    </div>
                    <span className="text-xs font-medium shrink-0 underline underline-offset-4">
                      View &amp; Bid
                    </span>
                  </div>
                </button>

                {featuredSlides.length > 1 && (
                  <>
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
                      <span className="pointer-events-auto bg-black/55 backdrop-blur-sm border border-white/25 text-white px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider tabular-nums">
                        {safeSlideIdx + 1} / {featuredSlides.length}
                      </span>
                      <div className="pointer-events-auto flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Previous featured artwork"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFeaturedSlideIdx(
                              (prev) =>
                                (prev - 1 + featuredSlides.length) % featuredSlides.length
                            );
                          }}
                          className="w-7 h-7 flex items-center justify-center bg-black/55 hover:bg-black/80 text-white border border-white/30 transition-colors"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Next featured artwork"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFeaturedSlideIdx((prev) => (prev + 1) % featuredSlides.length);
                          }}
                          className="w-7 h-7 flex items-center justify-center bg-black/55 hover:bg-black/80 text-white border border-white/30 transition-colors"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="absolute bottom-2 left-4 right-4 flex items-center gap-1.5 pointer-events-none">
                      {featuredSlides.map((slide, idx) => (
                        <button
                          key={slide.id}
                          type="button"
                          aria-label={`Show featured slide ${idx + 1}: ${slide.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setFeaturedSlideIdx(idx);
                          }}
                          className={`pointer-events-auto h-0.5 transition-all ${
                            idx === safeSlideIdx
                              ? 'w-6 bg-white'
                              : 'w-2.5 bg-white/40 hover:bg-white/75'
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Compact How It Works Strip Flush Below Hero */}
      {onOpenPolicy && (
        <section className="border-t border-white/10 border-b border-black bg-black">
          <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] sm:text-xs">
            <p className="text-stone-300">
              <strong className="uppercase tracking-wider text-white mr-2">
                New Here?
              </strong>
              See how direct buy, auctions, rentals, transfer, shipping &amp; inspection work.
            </p>
            <div className="flex flex-wrap items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() => onOpenPolicy('terms')}
                className="font-semibold uppercase tracking-wider text-white hover:text-stone-300 hover:underline underline-offset-4"
              >
                Terms &amp; How It Works →
              </button>
            </div>
          </div>
        </section>
      )}
      </div>

      {/* Sticky Product Menu & Filter Bar Right Below Hero */}
      <section
        className={`sticky top-14 sm:top-16 z-20 backdrop-blur border-b transition-colors duration-500 ${
          signatureMode
            ? 'bg-black/95 border-white/15 text-white'
            : 'bg-[#FBF9F5]/95 border-stone-200'
        }`}
      >
        <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-2.5 sm:py-3 space-y-2 sm:space-y-2.5">
          {/* Row 1: Category Menu Tabs (Left) + Search Input (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 sm:gap-4 items-center">
            <div
              className={`lg:col-span-7 flex items-center gap-1 p-1 overflow-x-auto max-w-full transition-colors ${
                signatureMode ? 'bg-white/10' : 'bg-[#EFECE5]'
              }`}
            >
              <button
                type="button"
                onClick={() => setCategory('ALL')}
                className={`px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  category === 'ALL'
                    ? signatureMode
                      ? 'soullmon-mode-badge text-white shadow-sm'
                      : 'bg-white text-stone-900 shadow-sm'
                    : signatureMode
                      ? 'text-blue-100/80 hover:text-white'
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
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    category.toLowerCase() === cat.name.toLowerCase()
                      ? signatureMode
                        ? 'soullmon-mode-badge text-white shadow-sm'
                        : 'bg-white text-stone-900 shadow-sm'
                      : signatureMode
                        ? 'text-blue-100/80 hover:text-white'
                        : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="lg:col-span-5 relative w-full">
              <Search
                className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${
                  signatureMode ? 'text-blue-200/70' : 'text-stone-400'
                }`}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, medium, accession..."
                className={`w-full border pl-9 pr-3 py-1.5 text-xs focus:outline-none transition-colors ${
                  signatureMode
                    ? 'border-white/25 bg-white/10 text-white placeholder:text-blue-100/60 focus:border-[#FDE047]'
                    : 'border-stone-300 bg-white text-stone-900 focus:border-[#1E3A8A]'
                }`}
              />
            </div>
          </div>

          {/* Row 2: Signature Mode Toggle + Heading (Left) + 3 Attribute Filters (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-4 items-center">
            <div className="lg:col-span-7 flex flex-wrap items-center justify-between sm:justify-start gap-3 sm:gap-5 min-w-0">
              {/* Signature Toggle Switch */}
              <button
                type="button"
                role="switch"
                aria-checked={signatureMode}
                aria-label="Toggle SIGNATURE collection mode"
                onClick={() => setSignatureMode((prev) => !prev)}
                className={`group inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full border transition-all cursor-pointer shrink-0 ${
                  signatureMode
                    ? 'bg-white/10 border-[#FFB963]/70 shadow-[0_0_20px_rgba(255,185,99,0.22)]'
                    : 'bg-white border-stone-200 hover:border-stone-400'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-5 h-5 rounded-full soullmon-mode-orb shrink-0 ${
                    signatureMode ? 'scale-110 ring-2 ring-[#FFB963]/70' : ''
                  }`}
                />
                <span
                  className={`text-[11px] font-bold uppercase tracking-[0.12em] whitespace-nowrap ${
                    signatureMode ? 'text-white' : 'text-[#01204E]'
                  }`}
                >
                  Signature
                </span>
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums ${
                    signatureMode
                      ? 'bg-white/15 text-[#FFB963]'
                      : 'bg-stone-100 text-stone-600'
                  }`}
                >
                  {signatureMode ? signatureCount : openPaletteCount}
                </span>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    signatureMode ? 'soullmon-mode-track-on' : 'bg-stone-200'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      signatureMode ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>

              <div className="hidden sm:flex items-baseline gap-2 min-w-0">
                <h2
                  className={`font-serif-display uppercase text-base sm:text-lg font-semibold truncate ${
                    signatureMode ? 'text-white' : 'text-stone-900'
                  }`}
                >
                  {signatureMode ? 'Signature Blue & Yellow' : 'Open Palette Works'}
                </h2>
                <span
                  className={`text-xs whitespace-nowrap shrink-0 tabular-nums ${
                    signatureMode ? 'text-blue-100/75' : 'text-stone-500'
                  }`}
                >
                  ({filteredArtworks.length})
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2 text-[11px] sm:text-xs w-full">
              <select
                aria-label="Filter artwork status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'rentable' | ArtworkStatus)}
                className={`w-full min-w-0 border px-2 sm:px-2.5 py-2 sm:py-1.5 text-[11px] sm:text-xs focus:outline-none transition-colors ${
                  signatureMode
                    ? 'border-white/25 bg-black text-white focus:border-[#FFB963]'
                    : 'border-stone-300 bg-white text-stone-900 focus:border-[#1E3A8A]'
                }`}
              >
                <option value="all">All Statuses</option>
                <option value="available">Available (Direct Buy)</option>
                <option value="rentable">Available to Rent</option>
                <option value="rented">On Rental</option>
                <option value="in_auction">Live Auction</option>
                <option value="upcoming">Upcoming Auction</option>
                <option value="sold">Sold</option>
              </select>

              <select
                aria-label="Filter artwork size"
                value={sizeFilter}
                onChange={(e) => setSizeFilter(e.target.value as 'all' | 'small' | 'medium' | 'large')}
                className={`w-full min-w-0 border px-2 sm:px-2.5 py-2 sm:py-1.5 text-[11px] sm:text-xs focus:outline-none transition-colors ${
                  signatureMode
                    ? 'border-white/25 bg-black text-white focus:border-[#FFB963]'
                    : 'border-stone-300 bg-white text-stone-900 focus:border-[#1E3A8A]'
                }`}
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
                className={`col-span-2 sm:col-span-1 w-full min-w-0 border px-2 sm:px-2.5 py-2 sm:py-1.5 text-[11px] sm:text-xs focus:outline-none transition-colors ${
                  signatureMode
                    ? 'border-white/25 bg-black text-white focus:border-[#FFB963]'
                    : 'border-stone-300 bg-white text-stone-900 focus:border-[#1E3A8A]'
                }`}
              >
                <option value="all">All Price Ranges</option>
                <option value="under15">Under {formatPrice(15000000)}</option>
                <option value="15to30">{formatPrice(15000000)} – {formatPrice(30000000)}</option>
                <option value="over30">Above {formatPrice(30000000)}</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Grid */}
      <section className="max-w-[1280px] mx-auto px-3 sm:px-6 space-y-4 sm:space-y-6">
        <div className="flex sm:hidden items-baseline justify-between gap-2 pt-1">
          <h2
            className={`font-serif-display uppercase text-base font-semibold truncate ${
              signatureMode ? 'text-white' : 'text-stone-900'
            }`}
          >
            {signatureMode ? 'Signature Blue & Yellow' : 'Open Palette Works'}
          </h2>
          <span
            className={`text-[11px] tabular-nums shrink-0 ${
              signatureMode ? 'text-blue-100/80' : 'text-stone-500'
            }`}
          >
            {filteredArtworks.length} items
          </span>
        </div>

        {signatureMode && (
          <div className="border border-white/15 bg-black px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <p className="text-stone-300">
              <strong className="text-[#FFB963] uppercase tracking-wider mr-2">
                Signature Series
              </strong>
              Showing works crafted in soullmongallery&apos;s signature style palette.
            </p>
            <button
              type="button"
              onClick={() => setSignatureMode(false)}
              className="text-[#FFB963] hover:text-white font-semibold uppercase tracking-wider text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Open Palette →
            </button>
          </div>
        )}

        {/* Tokopedia-style 2-Column Mobile / Multi-Column Desktop Product Grid */}
        {filteredArtworks.length === 0 ? (
          <div
            className={`border p-10 text-center space-y-3 rounded-lg sm:rounded-none ${
              signatureMode
                ? 'bg-black border-white/15 text-white'
                : 'bg-white border-stone-200'
            }`}
          >
            <p
              className={`font-serif-display uppercase text-lg sm:text-xl ${
                signatureMode ? 'text-white' : 'text-stone-800'
              }`}
            >
              {signatureMode
                ? 'No signature blue & yellow artworks published yet'
                : 'No artworks match your current filters'}
            </p>
            <p className={`text-xs sm:text-sm ${signatureMode ? 'text-blue-100/75' : 'text-stone-500'}`}>
              {signatureMode
                ? 'Tag artworks as Signature Blue–Yellow Style in CMS Catalog to feature them in this mode.'
                : 'Try adjusting the category, size range, or search keywords.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {signatureMode && (
                <button
                  type="button"
                  onClick={() => setSignatureMode(false)}
                  className="btn-soullmon-gradient px-4 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                  Switch to Open Palette
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCategory('ALL');
                  setStatusFilter('all');
                  setSizeFilter('all');
                  setPriceFilter('all');
                  setSearchQuery('');
                }}
                className={`border px-4 py-2 text-xs font-medium cursor-pointer ${
                  signatureMode
                    ? 'border-white/25 text-white hover:bg-white/10'
                    : 'border-stone-300 text-stone-800 hover:bg-stone-50'
                }`}
              >
                Reset Filters
              </button>
            </div>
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
                  className={`border rounded-lg sm:rounded-sm overflow-hidden cursor-pointer group hover:-translate-y-0.5 transition-all flex flex-col justify-between ${
                    signatureMode
                      ? 'bg-black border-white/15 hover:border-[#FFB963] hover:shadow-[0_12px_30px_rgba(255,185,99,0.14)]'
                      : 'bg-white border-stone-200 hover:shadow-md'
                  }`}
                >
                  <div>
                    <div
                      className={`aspect-square sm:aspect-[4/3] overflow-hidden relative ${
                        signatureMode ? 'bg-black' : 'bg-[#EFECE5]'
                      }`}
                    >
                      <ArtworkImage
                        src={art.images[0]}
                        alt={art.title}
                        className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03] ${
                          art.status === 'sold' ? 'grayscale-[25%] opacity-85' : ''
                        }`}
                      />
                      {art.status === 'sold' && (
                        <span className="absolute top-2 left-2 bg-black/80 text-white px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest">
                          Sold
                        </span>
                      )}
                      {signatureMode && art.status !== 'sold' && (
                        <span className="absolute top-2 left-2 soullmon-mode-badge text-white px-2 py-0.5 text-[9px] font-semibold uppercase tracking-widest">
                          Signature
                        </span>
                      )}
                    </div>

                    <div className="p-2.5 sm:p-3.5 space-y-1">
                      <h3
                        className={`font-serif-display uppercase text-xs sm:text-sm font-semibold transition-colors line-clamp-2 leading-snug min-h-[2rem] sm:min-h-[2.35rem] ${
                          signatureMode
                            ? 'text-white group-hover:text-[#FDE047]'
                            : 'text-stone-900 group-hover:text-[#1E3A8A]'
                        }`}
                      >
                        {art.title}
                      </h3>

                      <p
                        className={`font-sans tabular-nums text-sm sm:text-base font-bold leading-tight ${
                          signatureMode ? 'text-[#FDE047]' : 'text-stone-900'
                        }`}
                      >
                        {art.saleMode === 'rent' && art.rental?.enabled
                          ? art.rental.monthlyRateIdr > 0
                            ? `${formatPrice(art.rental.monthlyRateIdr)}/mo`
                            : `${formatPrice(art.rental.dailyRateIdr)}/day`
                          : formatPrice(displayPrice)}
                      </p>

                      {art.saleMode !== 'rent' && art.rental?.enabled && art.status !== 'sold' && (
                        <p
                          className={`text-[10px] sm:text-[11px] font-medium tabular-nums leading-tight ${
                            signatureMode ? 'text-sky-300' : 'text-[#1E3A8A]'
                          }`}
                        >
                          Rent from{' '}
                          {art.rental.monthlyRateIdr > 0
                            ? `${formatPrice(art.rental.monthlyRateIdr)}/mo`
                            : `${formatPrice(art.rental.dailyRateIdr)}/day`}
                        </p>
                      )}

                      <div
                        className={`flex items-center justify-between gap-1 text-[10px] sm:text-[11px] pt-0.5 ${
                          signatureMode ? 'text-blue-100/70' : 'text-stone-500'
                        }`}
                      >
                        <span className="truncate">
                          {getCategoryLabel(art.category)} · {art.dimensions.label}
                        </span>
                      </div>

                      <div className="text-[10px] sm:text-[11px] flex items-center justify-between gap-1 pt-0.5">
                        {isLive || isScheduled ? (
                          <span
                            className={`font-medium flex items-center gap-1 tabular-nums truncate ${
                              signatureMode ? 'text-amber-300' : 'text-[#9A3412]'
                            }`}
                          >
                            <Clock className="w-3 h-3 shrink-0" />
                            {formatCountdown(remainingMs)} · {auc!.bidCount} bids
                          </span>
                        ) : (
                          <span
                            className={`font-medium truncate ${
                              art.status === 'available'
                                ? signatureMode
                                  ? 'text-sky-300'
                                  : 'text-[#1E3A8A]'
                                : signatureMode
                                  ? 'text-blue-100/60'
                                  : 'text-stone-500'
                            }`}
                          >
                            {ARTWORK_STATUS_LABEL[art.status] || art.status}
                            {art.status === 'available' && (art.stockQuantity ?? 1) > 1
                              ? ` · ${art.stockQuantity} pcs left`
                              : ` · ${art.year}`}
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
                        className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded sm:rounded-none border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          inCart
                            ? signatureMode
                              ? 'border-[#FDE047] bg-[#FDE047]/15 text-[#FDE047]'
                              : 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A]'
                            : signatureMode
                              ? 'border-white/25 text-white hover:border-[#FDE047] hover:bg-white/10'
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
                      <div
                        className={`w-full text-center py-1.5 border rounded sm:rounded-none text-[11px] font-medium ${
                          signatureMode
                            ? 'border-white/15 bg-white/5 text-blue-100/80'
                            : 'border-stone-100 bg-[#FBF9F5] text-stone-600'
                        }`}
                      >
                        {isLive
                          ? 'Live Bid Room'
                          : isScheduled
                            ? 'Upcoming Lot'
                            : art.saleMode === 'rent' && art.rental?.enabled
                              ? 'Request Rental'
                              : art.status === 'rented'
                                ? 'On Rental'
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
    </div>
  );
};
