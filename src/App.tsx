import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, LogOut, Menu, ShoppingBag, UserCircle, X } from 'lucide-react';
import {
  api,
  setBuyerToken,
  type BootstrapResponse,
  type PublicAuction,
} from './api';
import {
  Artwork,
  AuthSessionUser,
  DepositRecord,
  Order,
  RentalBooking,
  UserNotification,
} from '../shared/types';
import { SUPPORTED_CURRENCIES } from './assets';
import { CurrencyProvider, useCurrency } from './currency';
import { CatalogView } from './components/CatalogView';
import { LiveAuctionsView } from './components/LiveAuctionsView';
import { StudioView } from './components/StudioView';
import { CollectorsView } from './components/CollectorsView';
import { BuyerPortalView } from './components/BuyerPortalView';
import { CmsView } from './components/CmsView';
import { ArtworkDetailModal } from './components/ArtworkDetailModal';
import { CheckoutModal } from './components/CheckoutModal';
import { BuyerAuthModal } from './components/BuyerAuthModal';
import { CartDrawerModal } from './components/CartDrawerModal';
import { CollectorProfileView } from './components/CollectorProfileView';
import { RentalBookingModal } from './components/RentalBookingModal';
import { ServicesTermsView } from './components/ServicesTermsView';
import { SiteFooter } from './components/SiteFooter';
import { WhatsAppWidget } from './components/WhatsAppWidget';
import { RefundPolicyView } from './components/RefundPolicyView';
import { ShippingGuideView } from './components/ShippingGuideView';
import { EventsExhibitionsView } from './components/EventsExhibitionsView';
import { CoaVerifyView } from './components/CoaVerifyView';

const CurrencySwitcher: React.FC<{ fullWidth?: boolean }> = ({ fullWidth = false }) => {
  const { currency, setCurrency } = useCurrency();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const activeCurrency =
    SUPPORTED_CURRENCIES.find((c) => c.code === currency) || SUPPORTED_CURRENCIES[0];

  return (
    <div
      ref={containerRef}
      className={`relative ${fullWidth ? 'w-full' : 'shrink-0'}`}
    >
      <button
        type="button"
        aria-label="Display currency"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`bg-black text-white border border-white/25 hover:border-white rounded-none px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer focus:outline-none inline-flex items-center justify-between gap-2 ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <span className="whitespace-nowrap">{activeCurrency.label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-stone-300 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Select currency"
          className={`absolute z-50 mt-1 bg-black border border-white/25 rounded-none shadow-2xl p-1 space-y-0.5 ${
            fullWidth ? 'left-0 right-0' : 'right-0 min-w-[116px]'
          }`}
        >
          {SUPPORTED_CURRENCIES.map((cur) => {
            const isSelected = cur.code === currency;
            return (
              <button
                type="button"
                role="option"
                aria-selected={isSelected}
                key={cur.code}
                onClick={() => {
                  setCurrency(cur.code);
                  setOpen(false);
                }}
                className={`w-full text-left px-2.5 py-2 text-xs bg-black text-white rounded-none border transition-colors whitespace-nowrap block ${
                  isSelected
                    ? 'border-white/50 font-semibold'
                    : 'border-transparent hover:border-white'
                }`}
              >
                {cur.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

type ActiveRoute =
  | 'catalog'
  | 'auctions'
  | 'events'
  | 'archive'
  | 'coa'
  | 'collectors'
  | 'portal'
  | 'profile'
  | 'services'
  | 'refund'
  | 'privacy'
  | 'shipping'
  | 'cms';

function detectInitialRoute(): ActiveRoute {
  if (typeof window === 'undefined') return 'catalog';
  const { pathname, hash, search } = window.location;
  const params = new URLSearchParams(search);
  if (pathname === '/cms' || hash === '#cms' || params.has('cms')) return 'cms';
  if (pathname === '/profile' || hash === '#profile' || params.has('profile')) return 'profile';
  if (pathname === '/refund' || hash === '#refund' || params.has('refund')) return 'refund';
  if (pathname === '/shipping' || hash === '#shipping' || params.has('shipping')) return 'shipping';
  if (pathname === '/events' || hash === '#events' || params.has('events')) return 'events';
  if (pathname === '/coa' || hash === '#coa' || params.has('coa')) return 'coa';
  if (pathname === '/privacy' || hash === '#privacy' || params.has('privacy')) return 'privacy';
  if (
    pathname === '/services' ||
    pathname === '/terms' ||
    hash === '#services' ||
    hash === '#terms' ||
    params.has('services')
  ) {
    return 'services';
  }
  return 'catalog';
}

export const App: React.FC = () => {
  const [route, setRoute] = useState<ActiveRoute>(detectInitialRoute);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);

  // Buyer auth & personal ledger
  const [buyerUser, setBuyerUser] = useState<AuthSessionUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authPromptNotice, setAuthPromptNotice] = useState('');
  const [pendingCartCheckout, setPendingCartCheckout] = useState(false);
  const [myDeposits, setMyDeposits] = useState<DepositRecord[]>([]);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [myRentals, setMyRentals] = useState<RentalBooking[]>([]);
  const [myNotifications, setMyNotifications] = useState<UserNotification[]>([]);

  // Shopping cart persisted in localStorage
  const [cartIds, setCartIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('soullmon_cart_ids');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [cartFrameSelections, setCartFrameSelections] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('soullmon_cart_frames');
      const parsed = saved ? JSON.parse(saved) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [waOpen, setWaOpen] = useState(false);
  const [unavailableCartRemovedCount, setUnavailableCartRemovedCount] = useState(0);

  // Detail & Checkout modals
  const [selectedArtworkId, setSelectedArtworkId] = useState<string | null>(null);
  const [rentalArtwork, setRentalArtwork] = useState<Artwork | null>(null);
  const [checkoutState, setCheckoutState] = useState<{
    open: boolean;
    mode: 'direct' | 'buy_now' | 'settle_order' | 'cart';
    artwork: Artwork | null;
    cartArtworks?: Artwork[];
    frameOptionId?: string;
    frameSelections?: Record<string, string>;
    auctionId?: string;
    buyNowPrice?: number;
    existingOrder?: Order | null;
  }>({
    open: false,
    mode: 'direct',
    artwork: null,
  });

  const [paymentReturnBanner, setPaymentReturnBanner] = useState<{
    status: 'success' | 'cancelled';
    ref: string;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const status = params.get('payment');
    const ref = params.get('ref') || '';
    if (status === 'success' || status === 'cancelled') {
      return { status, ref };
    }
    return null;
  });

  const fetchBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setBootstrap(data);
      setServerOffsetMs(data.serverTime - Date.now());
      if (data.editorial?.seoTitle) {
        document.title = data.editorial.seoTitle;
      }
      const sharedArtParam = new URLSearchParams(window.location.search).get('artwork');
      if (sharedArtParam) {
        const matched = data.artworks.find(
          (a) => a.id === sharedArtParam || a.accessionNumber === sharedArtParam
        );
        if (matched) {
          setSelectedArtworkId((prev) => prev || matched.id);
        }
      }
      setLoadError('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load gallery data.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchBuyerOverview = useCallback(async () => {
    if (!buyerUser) return;
    try {
      const data = await api.getBuyerOverview();
      setMyDeposits(data.deposits);
      setMyOrders(data.orders);
      setMyRentals(data.rentals || []);
      setMyNotifications(data.notifications);
    } catch {
      // Ignore if session expired
    }
  }, [buyerUser]);

  useEffect(() => {
    const syncRouteFromUrl = () => {
      const next = detectInitialRoute();
      if (next !== 'catalog' || window.location.pathname === '/' || window.location.hash === '') {
        setRoute(next);
      }
    };
    window.addEventListener('hashchange', syncRouteFromUrl);
    window.addEventListener('popstate', syncRouteFromUrl);
    return () => {
      window.removeEventListener('hashchange', syncRouteFromUrl);
      window.removeEventListener('popstate', syncRouteFromUrl);
    };
  }, []);

  useEffect(() => {
    fetchBootstrap();
    api
      .getAuthStatus(false)
      .then((res) => {
        if (res.user && res.user.role === 'buyer') {
          setBuyerUser(res.user);
        } else {
          setBuyerToken(null);
          setBuyerUser(null);
        }
      })
      .catch(() => undefined);
  }, [fetchBootstrap]);

  useEffect(() => {
    if (buyerUser) {
      fetchBuyerOverview();
      fetchBootstrap();
    } else {
      setMyDeposits([]);
      setMyOrders([]);
      setMyRentals([]);
      setMyNotifications([]);
    }
  }, [buyerUser, fetchBuyerOverview, fetchBootstrap]);

  // 1-second UI tick for server-synced countdowns
  useEffect(() => {
    const id = setInterval(() => setNowTickMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Track window scroll progress for the navbar loading-style gradient bar
  useEffect(() => {
    const updateScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      setIsScrolled(y > 4);
      if (docHeight <= 0) {
        setScrollProgress(0);
      } else {
        setScrollProgress(Math.min(100, Math.max(0, (y / docHeight) * 100)));
      }
    };
    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('resize', updateScroll);
    };
  }, [route, loading]);

  // SSE Real-time Event Stream
  useEffect(() => {
    const es = new EventSource('/api/stream');

    es.addEventListener('time_sync', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data);
        if (typeof parsed.serverTime === 'number') {
          setServerOffsetMs(parsed.serverTime - Date.now());
        }
      } catch {
        // ignore parse error
      }
    });

    es.addEventListener('bid:placed', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as {
          auction: PublicAuction;
          serverTime?: number;
        };
        if (parsed.serverTime) setServerOffsetMs(parsed.serverTime - Date.now());
        setBootstrap((prev) => {
          if (!prev) return prev;
          const nextAuctions = prev.auctions.map((a) =>
            a.id === parsed.auction.id
              ? { ...parsed.auction, myAutoBidMax: a.myAutoBidMax }
              : a
          );
          return { ...prev, auctions: nextAuctions };
        });
      } catch {
        // ignore
      }
    });

    es.addEventListener('auction:updated', () => {
      fetchBootstrap();
      fetchBuyerOverview();
    });

    es.addEventListener('artwork:updated', () => {
      fetchBootstrap();
    });

    es.addEventListener('notification', (ev) => {
      try {
        const notif = JSON.parse((ev as MessageEvent).data) as UserNotification;
        if (notif.userId === 'all' || (buyerUser && notif.userId === buyerUser.id)) {
          setMyNotifications((prev) =>
            prev.some((x) => x.id === notif.id) ? prev : [notif, ...prev]
          );
          fetchBuyerOverview();
        }
      } catch {
        // ignore
      }
    });

    return () => es.close();
  }, [buyerUser, fetchBootstrap, fetchBuyerOverview]);

  useEffect(() => {
    try {
      localStorage.setItem('soullmon_cart_ids', JSON.stringify(cartIds));
    } catch {
      // ignore storage errors
    }
  }, [cartIds]);

  // Prune any cart items that are no longer purchasable
  useEffect(() => {
    if (!bootstrap?.artworks) return;
    const purchasable = new Set(
      bootstrap.artworks
        .filter(
          (a) => a.status === 'available' && a.saleMode !== 'auction' && a.saleMode !== 'rent'
        )
        .map((a) => a.id)
    );
    setCartIds((prev) => {
      const next = prev.filter((id) => purchasable.has(id));
      const diff = prev.length - next.length;
      if (diff > 0) {
        setUnavailableCartRemovedCount((c) => c + diff);
        return next;
      }
      return prev;
    });
  }, [bootstrap?.artworks]);

  const cartArtworks = useMemo(() => {
    if (!bootstrap?.artworks) return [];
    const map = new Map(bootstrap.artworks.map((a) => [a.id, a]));
    return cartIds
      .map((id) => map.get(id))
      .filter((a): a is Artwork =>
        Boolean(a && a.status === 'available' && a.saleMode !== 'auction' && a.saleMode !== 'rent')
      );
  }, [bootstrap?.artworks, cartIds]);

  useEffect(() => {
    try {
      localStorage.setItem('soullmon_cart_frames', JSON.stringify(cartFrameSelections));
    } catch {
      // ignore storage errors
    }
  }, [cartFrameSelections]);

  const handleUpdateCartFrame = useCallback((artworkId: string, frameOptionId?: string) => {
    setCartFrameSelections((prev) => {
      const next = { ...prev };
      if (frameOptionId) {
        next[artworkId] = frameOptionId;
      } else {
        delete next[artworkId];
      }
      return next;
    });
  }, []);

  const handleAddToCart = useCallback(
    (art: Artwork, frameOptionId?: string) => {
      if (art.status !== 'available' || art.saleMode === 'auction' || art.saleMode === 'rent') {
        return;
      }
      if (frameOptionId !== undefined) {
        handleUpdateCartFrame(art.id, frameOptionId);
      }
      if (cartIds.includes(art.id)) {
        setCartDrawerOpen(true);
        return;
      }
      setCartIds((prev) => [...prev, art.id]);
    },
    [cartIds, handleUpdateCartFrame]
  );

  const handleRemoveFromCart = useCallback((artworkId: string) => {
    setCartIds((prev) => prev.filter((id) => id !== artworkId));
    setCartFrameSelections((prev) => {
      if (!(artworkId in prev)) return prev;
      const next = { ...prev };
      delete next[artworkId];
      return next;
    });
  }, []);

  const handleProceedCartCheckout = useCallback(() => {
    if (cartArtworks.length === 0) return;
    setCartDrawerOpen(false);
    if (!buyerUser) {
      setPendingCartCheckout(true);
      setAuthPromptNotice('Sign in or register a collector account to complete your cart checkout.');
      setAuthModalOpen(true);
      return;
    }
    setCheckoutState({
      open: true,
      mode: 'cart',
      artwork: cartArtworks[0],
      cartArtworks,
      frameSelections: cartFrameSelections,
    });
  }, [buyerUser, cartArtworks, cartFrameSelections]);

  const selectedArtwork =
    bootstrap?.artworks.find((a) => a.id === selectedArtworkId) || null;
  const selectedAuction = selectedArtwork
    ? bootstrap?.auctions.find(
        (a) =>
          a.artworkId === selectedArtwork.id &&
          (a.status === 'active' || a.status === 'scheduled' || a.status === 'paused')
      ) || null
    : null;

  const unreadNotifCount = myNotifications.filter((n) => !n.read).length;

  const navigate = (next: ActiveRoute) => {
    setRoute(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <CurrencyProvider settings={bootstrap?.settings}>
      <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917] overflow-x-clip">
      {/* Top Bar Contract: 3 zones separated by gap-8, single-line controls */}
      <header className="no-print sticky top-0 z-30 bg-black text-white border-b border-white/10">
        <div className="max-w-[1380px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('catalog')}
            className="font-serif-display text-base sm:text-xl font-semibold uppercase tracking-tight text-white whitespace-nowrap shrink-0 text-left"
          >
            soullmongallery
          </button>

          {/* Zone 2: Concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-300">
            <button
              type="button"
              onClick={() => navigate('catalog')}
              className={`whitespace-nowrap shrink-0 ${
                route === 'catalog'
                  ? 'btn-soullmon-gradient px-2.5 py-1.5'
                  : 'hover:text-white transition-colors'
              }`}
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => navigate('auctions')}
              className={`whitespace-nowrap shrink-0 ${
                route === 'auctions'
                  ? 'btn-soullmon-gradient px-2.5 py-1.5'
                  : 'hover:text-white transition-colors'
              }`}
            >
              Auctions
            </button>
            <button
              type="button"
              onClick={() => navigate('archive')}
              className={`whitespace-nowrap shrink-0 ${
                route === 'archive'
                  ? 'btn-soullmon-gradient px-2.5 py-1.5'
                  : 'hover:text-white transition-colors'
              }`}
            >
              Archive
            </button>
            <button
              type="button"
              onClick={() => navigate('collectors')}
              className={`whitespace-nowrap shrink-0 ${
                route === 'collectors'
                  ? 'btn-soullmon-gradient px-2.5 py-1.5'
                  : 'hover:text-white transition-colors'
              }`}
            >
              Collectors
            </button>
            <button
              type="button"
              onClick={() => navigate('portal')}
              className={`whitespace-nowrap shrink-0 ${
                route === 'portal'
                  ? 'btn-soullmon-gradient px-2.5 py-1.5'
                  : 'hover:text-white transition-colors'
              }`}
            >
              Authentic {unreadNotifCount > 0 ? ` (${unreadNotifCount})` : ''}
            </button>
          </nav>

          {/* Zone 3: Currency, Cart & Sign In */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <CurrencySwitcher />
            <button
              type="button"
              onClick={() => {
                setUnavailableCartRemovedCount(0);
                setCartDrawerOpen(true);
              }}
              aria-label="Open acquisition cart"
              className="relative inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-medium border border-white/25 text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Cart</span>
              {cartArtworks.length > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 bg-[#0077B6] text-white text-[10px] font-semibold tabular-nums">
                  {cartArtworks.length}
                </span>
              )}
            </button>

            {buyerUser ? (
              <div className="hidden md:flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('profile')}
                  aria-label={`Open profile for ${buyerUser.name}`}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium border border-white/25 text-white hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  {buyerUser.profileImageUrl ? (
                    <img
                      src={buyerUser.profileImageUrl}
                      alt={buyerUser.name}
                      className="w-7 h-7 rounded-full object-cover border border-white/20"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-[#1E3A8A] border border-white/20 flex items-center justify-center text-xs font-semibold">
                      {buyerUser.name.trim().charAt(0).toUpperCase() || 'C'}
                    </span>
                  )}
                  <span className="max-w-[120px] truncate">{buyerUser.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBuyerToken(null);
                    setBuyerUser(null);
                    setMyDeposits([]);
                    setMyOrders([]);
                    setMyRentals([]);
                    setMyNotifications([]);
                    navigate('catalog');
                  }}
                  aria-label="Sign out"
                  title="Sign Out"
                  className="w-9 h-9 inline-flex items-center justify-center border border-white/25 text-white hover:bg-white/10 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPendingCartCheckout(false);
                  setAuthPromptNotice('');
                  setAuthModalOpen(true);
                }}
                className="hidden md:inline-flex items-center px-4 py-2 text-xs font-semibold btn-soullmon-gradient whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Navigation menu"
              className="md:hidden p-1.5 text-white"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-black px-6 py-4 space-y-3 text-sm text-white">
            {[
              { id: 'catalog' as const, label: 'Catalog' },
              { id: 'auctions' as const, label: 'Live Auctions' },
              { id: 'archive' as const, label: 'Archive' },
              { id: 'collectors' as const, label: 'Collectors' },
              {
                id: 'portal' as const,
                label: `Orders & COA${unreadNotifCount > 0 ? ` (${unreadNotifCount})` : ''}`,
              },
              { id: 'services' as const, label: 'Terms & Service' },
              { id: 'privacy' as const, label: 'Privacy Policy' },
            ].map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`block w-full text-left py-1.5 px-3 font-medium ${
                  route === item.id
                    ? 'btn-soullmon-gradient text-white'
                    : 'text-stone-200 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="pt-2 border-t border-white/10 space-y-2">
              <CurrencySwitcher fullWidth />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setCartDrawerOpen(true);
                }}
                className="w-full border border-white/25 text-white py-2 text-xs font-medium flex items-center justify-center gap-2"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Cart ({cartArtworks.length})
              </button>
              {buyerUser ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigate('profile');
                      setMobileMenuOpen(false);
                    }}
                    className="border border-white/25 text-white py-2 text-xs font-medium inline-flex items-center justify-center gap-2"
                  >
                    {buyerUser.profileImageUrl ? (
                      <img src={buyerUser.profileImageUrl} alt={buyerUser.name} className="w-5 h-5 rounded-full object-cover" />
                    ) : (
                      <UserCircle className="w-4 h-4" />
                    )}
                    <span className="truncate">{buyerUser.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBuyerToken(null);
                      setBuyerUser(null);
                      setMyDeposits([]);
                      setMyOrders([]);
                      setMyRentals([]);
                      setMyNotifications([]);
                      setMobileMenuOpen(false);
                      navigate('catalog');
                    }}
                    className="border border-white/25 text-white py-2 text-xs font-medium inline-flex items-center justify-center gap-2"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPendingCartCheckout(false);
                    setAuthPromptNotice('');
                    setAuthModalOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full btn-soullmon-gradient py-2.5 text-xs font-semibold uppercase tracking-wider"
                >
                 Sign In
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scroll Progress Gradient Bar Matching Button Palette */}
        <div
          aria-hidden="true"
          className={`absolute left-0 right-0 bottom-0 h-[3px] bg-white/10 pointer-events-none transition-opacity duration-300 ${
            isScrolled ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div
            className="h-full nav-scroll-gradient transition-[width] duration-75 ease-out"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {paymentReturnBanner && (
          <div
            className={`no-print border-b px-6 py-3 text-xs flex flex-wrap items-center justify-between gap-3 ${
              paymentReturnBanner.status === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <span>
              {paymentReturnBanner.status === 'success'
                ? `Payment submitted${
                    paymentReturnBanner.ref ? ` (Ref: ${paymentReturnBanner.ref})` : ''
                  }. Your order status and Certificate of Authenticity update automatically once confirmed.`
                : `Payment was cancelled${
                    paymentReturnBanner.ref ? ` (Ref: ${paymentReturnBanner.ref})` : ''
                  }. You can resume payment anytime from Orders & COA.`}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('portal')}
                className="font-semibold underline underline-offset-2"
              >
                Open Orders & COA
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaymentReturnBanner(null);
                  const url = new URL(window.location.href);
                  url.searchParams.delete('payment');
                  url.searchParams.delete('ref');
                  window.history.replaceState({}, '', url.toString());
                }}
                className="text-stone-600 hover:text-stone-900"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
        {loading ? (
          <div className="max-w-[1280px] mx-auto px-6 py-24 text-center text-sm text-stone-500">
            Loading gallery collection and auction sessions...
          </div>
        ) : loadError || !bootstrap ? (
          <div className="max-w-lg mx-auto px-6 py-24 text-center space-y-4">
            <p className="text-sm text-red-700">{loadError || 'Failed to load gallery.'}</p>
            <button
              type="button"
              onClick={fetchBootstrap}
              className="bg-[#1C1917] text-white px-5 py-2 text-xs font-medium"
            >
              Reload
            </button>
          </div>
        ) : (
          <>
            {route === 'catalog' && (
              <CatalogView
                artworks={bootstrap.artworks}
                auctions={bootstrap.auctions}
                editorial={bootstrap.editorial}
                settings={bootstrap.settings}
                serverOffsetMs={serverOffsetMs}
                nowTickMs={nowTickMs}
                cartIds={cartIds}
                onAddToCart={handleAddToCart}
                onSelectArtwork={(art) => setSelectedArtworkId(art.id)}
                onJumpToLiveAuctions={() => navigate('auctions')}
                onOpenPolicy={(tab) => navigate(tab === 'privacy' ? 'privacy' : 'services')}
              />
            )}

            {route === 'auctions' && (
              <LiveAuctionsView
                artworks={bootstrap.artworks}
                auctions={bootstrap.auctions}
                editorial={bootstrap.editorial}
                serverOffsetMs={serverOffsetMs}
                nowTickMs={nowTickMs}
                onSelectArtwork={(art) => setSelectedArtworkId(art.id)}
              />
            )}

            {route === 'archive' && (
              <StudioView
                editorial={bootstrap.editorial}
                artworks={bootstrap.artworks}
                auctions={bootstrap.auctions}
                settings={bootstrap.settings}
                onSelectArtwork={(art) => setSelectedArtworkId(art.id)}
              />
            )}

            {route === 'collectors' && (
              <CollectorsView
                collectors={bootstrap.collectors || []}
                artworks={bootstrap.artworks}
                onSelectArtwork={(art) => setSelectedArtworkId(art.id)}
              />
            )}

            {route === 'portal' && (
              <BuyerPortalView
                user={buyerUser}
                artworks={bootstrap.artworks}
                editorial={bootstrap.editorial}
                settings={bootstrap.settings}
                deposits={myDeposits}
                orders={myOrders}
                rentals={myRentals}
                notifications={myNotifications}
                onRequireAuth={() => setAuthModalOpen(true)}
                onMarkNotificationsRead={async () => {
                  await api.markNotificationsRead();
                  fetchBuyerOverview();
                }}
                onSettleAuctionOrder={(order, art) =>
                  setCheckoutState({
                    open: true,
                    mode: 'settle_order',
                    artwork: art,
                    existingOrder: order,
                  })
                }
                onRentalUpdated={() => {
                  fetchBuyerOverview();
                  fetchBootstrap();
                }}
              />
            )}

            {route === 'profile' && (
              <CollectorProfileView
                user={buyerUser}
                deposits={myDeposits}
                orders={myOrders}
                notifications={myNotifications}
                onRequireAuth={() => setAuthModalOpen(true)}
                onSignOut={() => {
                  setBuyerToken(null);
                  setBuyerUser(null);
                  setMyDeposits([]);
                  setMyOrders([]);
                  setMyRentals([]);
                  setMyNotifications([]);
                  navigate('catalog');
                }}
                onOpenOrders={() => navigate('portal')}
                onOpenAuctions={() => navigate('auctions')}
                onProfileUpdated={(updatedUser) => {
                  setBuyerUser(updatedUser);
                  fetchBootstrap();
                }}
                onMarkNotificationsRead={async () => {
                  await api.markNotificationsRead();
                  fetchBuyerOverview();
                }}
              />
            )}

            {(route === 'services' || route === 'privacy') && (
              <ServicesTermsView
                settings={bootstrap.settings}
                initialTab={route === 'privacy' ? 'privacy' : 'terms'}
                onTabChange={(tab) => navigate(tab === 'privacy' ? 'privacy' : 'services')}
              />
            )}

            {route === 'refund' && (
              <RefundPolicyView
                settings={bootstrap.settings}
                onOpenTerms={() => navigate('services')}
                onOpenPrivacy={() => navigate('privacy')}
                onOpenWhatsApp={() => setWaOpen(true)}
              />
            )}

            {route === 'shipping' && (
              <ShippingGuideView
                settings={bootstrap.settings}
                onOpenCatalog={() => navigate('catalog')}
                onOpenRefund={() => navigate('refund')}
                onOpenWhatsApp={() => setWaOpen(true)}
              />
            )}

            {route === 'events' && (
              <EventsExhibitionsView
                events={bootstrap.events || []}
                artworks={bootstrap.artworks}
                editorial={bootstrap.editorial}
                settings={bootstrap.settings}
                onSelectArtwork={(id) => setSelectedArtworkId(id)}
                onOpenWhatsApp={() => setWaOpen(true)}
                onOpenCatalog={() => navigate('catalog')}
              />
            )}

            {route === 'coa' && (
              <CoaVerifyView onOpenPortal={() => navigate('portal')} />
            )}

            {route === 'cms' && (
              <CmsView
                onDataMutated={() => {
                  fetchBootstrap();
                  fetchBuyerOverview();
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Complete Black Footer */}
      <SiteFooter
        settings={bootstrap?.settings}
        currentRoute={route}
        onNavigate={(target) => navigate(target)}
        onOpenWhatsApp={() => setWaOpen(true)}
      />

      {/* Floating WhatsApp Chat Bubble */}
      {route !== 'cms' && (
        <WhatsAppWidget
          open={waOpen}
          onToggle={setWaOpen}
          settings={bootstrap?.settings}
          onOpenPrivacy={() => navigate('privacy')}
        />
      )}

      {/* Modals */}
      <ArtworkDetailModal
        artwork={selectedArtwork}
        auction={selectedAuction}
        settings={bootstrap?.settings}
        serverOffsetMs={serverOffsetMs}
        user={buyerUser}
        myDeposits={myDeposits}
        cartIds={cartIds}
        cartFrameSelections={cartFrameSelections}
        onClose={() => setSelectedArtworkId(null)}
        onRequireAuth={() => {
          setPendingCartCheckout(false);
          setAuthPromptNotice('');
          setAuthModalOpen(true);
        }}
        onDepositConfirmed={(dep) => {
          setMyDeposits((prev) => [dep, ...prev]);
          fetchBuyerOverview();
        }}
        onAuctionUpdated={(updatedAuc) => {
          setBootstrap((prev) =>
            prev
              ? {
                  ...prev,
                  auctions: prev.auctions.map((a) =>
                    a.id === updatedAuc.id ? updatedAuc : a
                  ),
                }
              : prev
          );
        }}
        onOpenDirectCheckout={(art, frameOptionId) => {
          setSelectedArtworkId(null);
          setCheckoutState({
            open: true,
            mode: 'direct',
            artwork: art,
            frameOptionId,
          });
        }}
        onOpenBuyNowCheckout={(art, auc, frameOptionId) => {
          setSelectedArtworkId(null);
          setCheckoutState({
            open: true,
            mode: 'buy_now',
            artwork: art,
            frameOptionId,
            auctionId: auc.id,
            buyNowPrice: auc.buyItNowPrice || art.priceIdr,
          });
        }}
        onAddToCart={handleAddToCart}
        onUpdateCartFrame={handleUpdateCartFrame}
        onOpenCart={() => {
          setSelectedArtworkId(null);
          setCartDrawerOpen(true);
        }}
        onOpenRentalBooking={(art) => {
          setSelectedArtworkId(null);
          setRentalArtwork(art);
        }}
      />

      <RentalBookingModal
        open={Boolean(rentalArtwork)}
        artwork={rentalArtwork}
        settings={bootstrap?.settings}
        user={buyerUser}
        onClose={() => setRentalArtwork(null)}
        onRequireAuth={() => {
          setAuthPromptNotice('Sign in or register a collector account to request a rental booking.');
          setAuthModalOpen(true);
        }}
        onOpenPolicy={(tab) => {
          setRentalArtwork(null);
          navigate(tab === 'privacy' ? 'privacy' : 'services');
        }}
        onCompleted={() => {
          fetchBootstrap();
          fetchBuyerOverview();
        }}
      />

      <CartDrawerModal
        open={cartDrawerOpen}
        onClose={() => setCartDrawerOpen(false)}
        cartArtworks={cartArtworks}
        settings={bootstrap?.settings}
        frameSelections={cartFrameSelections}
        onUpdateFrame={handleUpdateCartFrame}
        unavailableCount={unavailableCartRemovedCount}
        user={buyerUser}
        onRemoveItem={handleRemoveFromCart}
        onSelectArtwork={(art) => setSelectedArtworkId(art.id)}
        onProceedToCheckout={handleProceedCartCheckout}
      />

      {bootstrap && (
        <CheckoutModal
          open={checkoutState.open}
          onClose={() => setCheckoutState((s) => ({ ...s, open: false }))}
          artwork={checkoutState.artwork}
          cartArtworks={checkoutState.cartArtworks}
          initialFrameOptionId={checkoutState.frameOptionId}
          initialFrameSelections={checkoutState.frameSelections}
          mode={checkoutState.mode}
          auctionId={checkoutState.auctionId}
          buyNowPrice={checkoutState.buyNowPrice}
          existingOrder={checkoutState.existingOrder}
          settings={bootstrap.settings}
          paymentCapabilities={bootstrap.paymentCapabilities}
          user={buyerUser}
          onRequireAuth={() => {
            setAuthPromptNotice('Sign in or create a collector account to complete your purchase.');
            setAuthModalOpen(true);
          }}
          onOpenPolicy={(tab) => {
            setCheckoutState((s) => ({ ...s, open: false }));
            navigate(tab === 'privacy' ? 'privacy' : 'services');
          }}
          onCompleted={(_order, purchasedIds) => {
            if (purchasedIds && purchasedIds.length > 0) {
              setCartIds((prev) => prev.filter((id) => !purchasedIds.includes(id)));
              setCartFrameSelections((prev) => {
                const next = { ...prev };
                purchasedIds.forEach((id) => delete next[id]);
                return next;
              });
            }
            fetchBootstrap();
            fetchBuyerOverview();
          }}
        />
      )}

      <BuyerAuthModal
        open={authModalOpen}
        promptNotice={authPromptNotice}
        smtpConfigured={Boolean(bootstrap?.paymentCapabilities?.smtpConfigured)}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingCartCheckout(false);
          setAuthPromptNotice('');
        }}
        onAuthenticated={(usr) => {
          setBuyerUser(usr);
          setAuthPromptNotice('');
          if (pendingCartCheckout && cartArtworks.length > 0) {
            setPendingCartCheckout(false);
            setCheckoutState({
              open: true,
              mode: 'cart',
              artwork: cartArtworks[0],
              cartArtworks,
              frameSelections: cartFrameSelections,
            });
          } else {
            setPendingCartCheckout(false);
          }
        }}
      />
      </div>
    </CurrencyProvider>
  );
};

export default App;
