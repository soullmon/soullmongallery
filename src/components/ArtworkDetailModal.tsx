import React, { useEffect, useState } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  Frame,
  Award,
  Clock,
  ShieldAlert,
  Sparkles,
  Gavel,
  CheckCircle2,
  Upload,
  RotateCcw,
  Lock,
  Box,
  ShoppingBag,
  Share2,
  Check,
  CalendarDays,
} from 'lucide-react';
import { api, type PublicAuction } from '../api';
import {
  ARTWORK_STATUS_LABEL,
  AUCTION_STATUS_LABEL,
  formatCountdown,
  formatDateTime,
  GALLERY_ASSETS,
  getCategoryLabel,
  getFrameOptions,
  getRoomWalls,
  resolveArtworkPreviewMode,
  resolveWallImageUrl,
} from '../assets';
import { useCurrency } from '../currency';
import type {
  Artwork,
  AuthSessionUser,
  DepositRecord,
  FrameOption,
  SystemSettings,
} from '../../shared/types';
import { ArtworkImage } from './ArtworkImage';

interface ArtworkDetailModalProps {
  artwork: Artwork | null;
  auction: PublicAuction | null;
  settings?: SystemSettings | null;
  serverOffsetMs: number;
  user: AuthSessionUser | null;
  myDeposits: DepositRecord[];
  cartIds?: string[];
  cartFrameSelections?: Record<string, string>;
  onClose: () => void;
  onRequireAuth: () => void;
  onDepositConfirmed: (dep: DepositRecord) => void;
  onAuctionUpdated: (auc: PublicAuction) => void;
  onOpenDirectCheckout: (artwork: Artwork, frameOptionId?: string) => void;
  onOpenBuyNowCheckout: (artwork: Artwork, auction: PublicAuction, frameOptionId?: string) => void;
  onAddToCart?: (artwork: Artwork, frameOptionId?: string) => void;
  onUpdateCartFrame?: (artworkId: string, frameOptionId?: string) => void;
  onOpenCart?: () => void;
  onOpenRentalBooking?: (artwork: Artwork) => void;
}

const FRAME_COLOR_PRESETS = [
  { id: 'walnut', label: 'Dark Walnut', color: '#3A2618' },
  { id: 'oak', label: 'Natural Oak', color: '#C8A97E' },
  { id: 'black', label: 'Matte Black', color: '#1C1917' },
  { id: 'white', label: 'Gallery White', color: '#F5F5F0' },
  { id: 'gold', label: 'Antique Gold', color: '#B69145' },
] as const;

function resolveInitialFrameColor(tone?: 'walnut' | 'oak' | 'none'): {
  enabled: boolean;
  color: string;
} {
  if (tone === 'none') return { enabled: false, color: '#3A2618' };
  if (tone === 'oak') return { enabled: true, color: '#C8A97E' };
  return { enabled: true, color: '#3A2618' };
}

export const ArtworkDetailModal: React.FC<ArtworkDetailModalProps> = ({
  artwork,
  auction,
  settings,
  serverOffsetMs,
  user,
  myDeposits,
  cartIds = [],
  cartFrameSelections = {},
  onClose,
  onRequireAuth,
  onDepositConfirmed,
  onAuctionUpdated,
  onOpenDirectCheckout,
  onOpenBuyNowCheckout,
  onAddToCart,
  onUpdateCartFrame,
  onOpenCart,
  onOpenRentalBooking,
}) => {
  const { currency, formatPrice, toDisplayAmount, toIdrAmount } = useCurrency();
  const [viewMode, setViewMode] = useState<'gallery' | 'preview' | 'coa'>('gallery');
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [zoomActive, setZoomActive] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [frameEnabled, setFrameEnabled] = useState<boolean>(true);
  const [frameColor, setFrameColor] = useState<string>('#3A2618');
  const [frameWidthPx, setFrameWidthPx] = useState<number>(6);
  const [wallPreset, setWallPreset] = useState<string>('museum');
  const [customWallPhoto, setCustomWallPhoto] = useState<string | null>(null);
  const [wallWidthCm, setWallWidthCm] = useState<number>(340);
  const [pedestalPreset, setPedestalPreset] = useState<
    'pedestal' | 'table' | 'vitrine' | 'custom_photo'
  >('pedestal');
  const [customSurfacePhoto, setCustomSurfacePhoto] = useState<string | null>(null);
  const [surfaceWidthCm, setSurfaceWidthCm] = useState<number>(140);
  const [pedestalPos, setPedestalPos] = useState<{ x: number; y: number }>({ x: 50, y: 53 });
  const [simWidthCm, setSimWidthCm] = useState<number>(100);
  const [imageRatio, setImageRatio] = useState<number>(1);
  const [framePos, setFramePos] = useState<{ x: number; y: number }>({ x: 50, y: 34 });

  const [nowMs, setNowMs] = useState(() => Date.now() + serverOffsetMs);
  const [bidAmount, setBidAmount] = useState<string>('');
  const [autoBidEnabled, setAutoBidEnabled] = useState(false);
  const [autoBidMax, setAutoBidMax] = useState<string>('');
  const [bidLoading, setBidLoading] = useState(false);
  const [depositLoading, setDepositLoading] = useState(false);
  const [bidFeedback, setBidFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [selectedFrameId, setSelectedFrameId] = useState<string>('');

  useEffect(() => {
    setViewMode('gallery');
    setSelectedImageIdx(0);
    setZoomActive(false);
    setBidFeedback(null);
    if (artwork) {
      const ps = artwork.previewSettings;
      const roomWalls = getRoomWalls(settings);
      const initialWall =
        roomWalls.find((w) => w.id === ps?.defaultWallPreset) || roomWalls[0];
      const pPreset = ps?.defaultPedestalPreset || 'pedestal';
      const initialFrame = resolveInitialFrameColor(ps?.defaultFrameTone);
      const fallbackRatio =
        artwork.dimensions.widthCm > 0 && artwork.dimensions.heightCm > 0
          ? artwork.dimensions.widthCm / artwork.dimensions.heightCm
          : 1;

      setSimWidthCm(artwork.dimensions.widthCm || 100);
      setImageRatio(fallbackRatio);
      setWallPreset(initialWall?.id || 'museum');
      setCustomWallPhoto(null);
      setWallWidthCm(ps?.defaultWallWidthCm || initialWall?.defaultWidthCm || 340);
      setFrameEnabled(initialFrame.enabled);
      setFrameColor(initialFrame.color);
      setFrameWidthPx(initialFrame.enabled ? 6 : 0);
      setFramePos({
        x: initialWall?.defaultX ?? 50,
        y: initialWall?.defaultY ?? 34,
      });
      setPedestalPreset(pPreset);
      setPedestalPos(pPreset === 'pedestal' ? { x: 50, y: 53 } : { x: 50, y: 54 });
      setSurfaceWidthCm(
        ps?.defaultSurfaceWidthCm || Math.max(120, Math.round(artwork.dimensions.widthCm * 3.5))
      );
      const availFrames = getFrameOptions(settings);
      const savedCartFrameId = cartFrameSelections[artwork.id];
      const matchedSaved = savedCartFrameId
        ? availFrames.find((f) => f.id === savedCartFrameId)
        : undefined;
      if (matchedSaved) {
        setSelectedFrameId(matchedSaved.id);
      } else {
        const defaultUnframed =
          availFrames.find((f) => f.priceIdr === 0) || availFrames[0];
        setSelectedFrameId(defaultUnframed?.id || '');
      }
    }
  }, [artwork?.id]);

  // Preload preview image natural aspect ratio so frame & dimensions follow image ratio automatically
  const activeImage = artwork ? artwork.images[selectedImageIdx] || artwork.images[0] : '';
  const previewImage = artwork ? artwork.previewImageUrl || activeImage : '';

  useEffect(() => {
    if (!previewImage) return;
    let active = true;
    const probe = new Image();
    probe.onload = () => {
      if (active && probe.naturalWidth > 0 && probe.naturalHeight > 0) {
        setImageRatio(probe.naturalWidth / probe.naturalHeight);
      }
    };
    probe.src = previewImage;
    return () => {
      active = false;
    };
  }, [previewImage]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs);
    }, 1000);
    return () => clearInterval(timer);
  }, [serverOffsetMs]);

  useEffect(() => {
    if (!auction) return;
    const minNext =
      auction.bidCount === 0
        ? auction.openingBid
        : auction.currentBid + auction.bidIncrement;
    setBidAmount(String(toDisplayAmount(minNext)));
  }, [
    auction?.id,
    auction?.currentBid,
    auction?.bidCount,
    auction?.openingBid,
    auction?.bidIncrement,
    toDisplayAmount,
  ]);

  if (!artwork) return null;

  const minRequiredBid = auction
    ? auction.bidCount === 0
      ? auction.openingBid
      : auction.currentBid + auction.bidIncrement
    : 0;

  const hasHeldDeposit = auction
    ? !auction.requireDeposit ||
      myDeposits.some(
        (d) =>
          d.auctionId === auction.id &&
          d.status === 'held' &&
          d.amount >= auction.depositAmount
      )
    : true;

  const auctionStartMs = auction ? Date.parse(auction.startTime) : 0;
  const auctionEndMs = auction ? Date.parse(auction.endTime) : 0;
  const remainingMs = auction
    ? auction.status === 'scheduled'
      ? Math.max(0, auctionStartMs - nowMs)
      : Math.max(0, auctionEndMs - nowMs)
    : 0;

  const effectivePreviewMode = resolveArtworkPreviewMode(artwork, settings);
  const roomWalls = getRoomWalls(settings);
  const activeWall =
    roomWalls.find((w) => w.id === wallPreset) || roomWalls[0];
  const allowCustomUpload = artwork.previewSettings?.allowCustomUpload !== false;
  const allowDimensionControls = artwork.previewSettings?.allowDimensionControls !== false;
  const allowFrameSelection = artwork.previewSettings?.allowFrameSelection !== false;
  const frameOptions: FrameOption[] = getFrameOptions(settings);
  const selectedFrame: FrameOption | undefined =
    frameOptions.find((f) => f.id === selectedFrameId) || frameOptions[0];
  const selectedFramePrice =
    allowFrameSelection && selectedFrame ? Math.max(0, selectedFrame.priceIdr) : 0;
  const isInCart = cartIds.includes(artwork.id);

  const handleSelectFrameOption = (opt: FrameOption) => {
    setSelectedFrameId(opt.id);
    if (isInCart && onUpdateCartFrame) {
      onUpdateCartFrame(artwork.id, opt.id);
    }
    if (opt.colorHex && /^#[0-9a-fA-F]{6}$/.test(opt.colorHex)) {
      setFrameEnabled(true);
      if (frameWidthPx === 0) setFrameWidthPx(6);
      setFrameColor(opt.colorHex);
    } else if (
      opt.id === 'none' ||
      opt.name.toLowerCase().includes('unframed') ||
      opt.name.toLowerCase().includes('no frame')
    ) {
      setFrameEnabled(false);
    }
  };

  // Proportional dimensions locked strictly to natural image ratio
  const safeWallWidth = Math.max(120, wallWidthCm || 340);
  const safeSurfaceWidth = Math.max(60, surfaceWidthCm || 140);
  const safeArtWidth = Math.max(10, simWidthCm || artwork.dimensions.widthCm);
  const safeRatio = imageRatio > 0 ? imageRatio : 1;
  const derivedHeightCm = Math.max(5, Math.round(safeArtWidth / safeRatio));
  const pctWidth = Math.min(78, Math.max(8, (safeArtWidth / safeWallWidth) * 100));
  const pctObjectWidth = Math.min(62, Math.max(8, (safeArtWidth / safeSurfaceWidth) * 100));

  const handleWallUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomWallPhoto(reader.result);
        setWallPreset('custom_photo');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSurfaceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomSurfacePhoto(reader.result);
        setPedestalPreset('custom_photo');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleWallClickPosition = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setFramePos({
      x: Math.min(86, Math.max(14, x)),
      y: Math.min(78, Math.max(18, y)),
    });
  };

  const handleSurfaceClickPosition = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setPedestalPos({
      x: Math.min(82, Math.max(18, x)),
      y: Math.min(88, Math.max(36, y)),
    });
  };

  const handleMouseMoveZoom = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!zoomActive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomOrigin({ x: Math.min(100, Math.max(0, x)), y: Math.min(100, Math.max(0, y)) });
  };

  const handleDeposit = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!auction) return;
    setDepositLoading(true);
    setBidFeedback(null);
    try {
      const res = await api.depositBidBond(auction.id);
      onDepositConfirmed(res.deposit);
      setBidFeedback({
        type: 'ok',
        text: `Bid bond deposit ${formatPrice(res.deposit.amount)} active (${res.deposit.paymentRef}).`,
      });
    } catch (err) {
      setBidFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to place deposit.',
      });
    } finally {
      setDepositLoading(false);
    }
  };

  const handlePlaceBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!auction) return;
    setBidLoading(true);
    setBidFeedback(null);
    try {
      const resolveSubmittedIdr = (rawStr: string): number => {
        const parsed = Number(rawStr);
        if (currency === 'IDR') return Math.round(parsed);
        // Snap cleanly if matching Min or step buttons in active display currency
        for (let steps = 0; steps <= 20; steps++) {
          const candidateIdr = minRequiredBid + steps * auction.bidIncrement;
          if (Math.abs(parsed - toDisplayAmount(candidateIdr)) < 0.001) {
            return candidateIdr;
          }
        }
        const converted = toIdrAmount(parsed);
        const step = Math.max(1, auction.bidIncrement);
        const offset = Math.max(0, converted - auction.openingBid);
        const snappedSteps = Math.ceil(offset / step);
        return Math.max(minRequiredBid, auction.openingBid + snappedSteps * step);
      };

      const numericBid = resolveSubmittedIdr(bidAmount);
      const numericMax =
        autoBidEnabled && autoBidMax ? resolveSubmittedIdr(autoBidMax) : undefined;
      const res = await api.placeBid(auction.id, numericBid, numericMax);
      onAuctionUpdated(res.auction);
      setBidFeedback({ type: 'ok', text: res.message });
    } catch (err) {
      setBidFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Bid rejected.',
      });
    } finally {
      setBidLoading(false);
    }
  };

  const handleShareArtwork = async () => {
    const shareUrl = `${window.location.origin}/?artwork=${encodeURIComponent(artwork.id)}`;
    const shareData = {
      title: `${artwork.title} — soullmongallery`,
      text: `${artwork.title} (${artwork.medium}, ${artwork.dimensions.label}) at soullmongallery`,
      url: shareUrl,
    };
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // Fall back to clipboard copy if user dismissed or platform blocked share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2200);
    } catch {
      setShareCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-0 sm:p-4 lg:p-6">
      <div className="bg-white border border-stone-200 w-full max-w-5xl h-[100dvh] sm:h-auto sm:max-h-[92vh] lg:h-[85vh] overflow-y-auto lg:overflow-hidden relative shadow-2xl grid grid-cols-1 lg:grid-cols-12">
        <button
          onClick={onClose}
          aria-label="Close artwork details"
          className="no-print absolute top-2.5 right-2.5 z-30 bg-white/95 border border-stone-200 text-stone-700 hover:text-stone-900 p-1.5 shadow-sm"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Left Column: High-Res Zoom / Room View / COA */}
        <div className="lg:col-span-7 bg-[#F5F2EB] border-b lg:border-b-0 lg:border-r border-stone-200 flex flex-col lg:h-full lg:overflow-y-auto">
          {/* Compact View Mode Switcher */}
          <div className="no-print flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 pr-12 border-b border-stone-200 bg-white shrink-0">
            <div className="flex items-center gap-1 bg-[#F5F2EB] p-1 overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  viewMode === 'gallery'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Gallery & Zoom
              </button>
              {effectivePreviewMode !== 'none' && (
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
                    viewMode === 'preview'
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {effectivePreviewMode === 'pedestal' ? (
                    <>
                      <Box className="w-3.5 h-3.5" />
                      Display Preview
                    </>
                  ) : (
                    <>
                      <Frame className="w-3.5 h-3.5" />
                      Room Preview
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewMode('coa')}
                className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
                  viewMode === 'coa'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                COA
              </button>
            </div>

            {viewMode === 'gallery' && (
              <button
                type="button"
                onClick={() => setZoomActive((z) => !z)}
                className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-stone-700 hover:text-[#1E3A8A] whitespace-nowrap shrink-0"
              >
                {zoomActive ? (
                  <>
                    <ZoomOut className="w-3.5 h-3.5" /> Exit Zoom
                  </>
                ) : (
                  <>
                    <ZoomIn className="w-3.5 h-3.5" /> Zoom (2.2×)
                  </>
                )}
              </button>
            )}
          </div>

          {/* Gallery Viewport */}
          {viewMode === 'gallery' && (
            <div className="flex-1 flex flex-col">
              <div
                onMouseMove={handleMouseMoveZoom}
                onClick={() => setZoomActive((z) => !z)}
                className={`relative h-[280px] sm:h-[360px] lg:flex-1 lg:min-h-[340px] overflow-hidden bg-[#EFECE5] ${
                  zoomActive ? 'cursor-zoom-out' : 'cursor-zoom-in'
                }`}
              >
                <img
                  src={activeImage}
                  alt={artwork.title}
                  referrerPolicy="no-referrer"
                  style={
                    zoomActive
                      ? {
                          transform: 'scale(2.2)',
                          transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                        }
                      : undefined
                  }
                  className="w-full h-full object-contain p-4 transition-transform duration-150"
                />
              </div>

              {artwork.images.length > 1 && (
                <div className="p-2.5 bg-white border-t border-stone-200 flex gap-2 overflow-x-auto">
                  {artwork.images.map((img, i) => (
                    <button
                      type="button"
                      key={img + i}
                      onClick={() => setSelectedImageIdx(i)}
                      className={`w-16 h-12 shrink-0 border-2 overflow-hidden ${
                        selectedImageIdx === i ? 'border-[#1E3A8A]' : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <ArtworkImage src={img} alt={`${artwork.title} angle ${i + 1}`} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Wall Room Preview — natural image ratio + proportional slider + custom frame color */}
          {viewMode === 'preview' && effectivePreviewMode === 'room' && (
            <div className="p-3 sm:p-4 space-y-3">
              {/* Interactive Wall Viewport (click anywhere to position painting) */}
              <div
                onClick={handleWallClickPosition}
                title="Click anywhere on the wall to reposition the artwork"
                className="relative w-full aspect-video overflow-hidden border border-stone-300 bg-[#EFECE5] cursor-crosshair select-none"
              >
                {wallPreset === 'custom_photo' && customWallPhoto ? (
                  <img
                    src={customWallPhoto}
                    alt="Client uploaded wall"
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                ) : activeWall ? (
                  <img
                    src={resolveWallImageUrl(activeWall.imageUrl)}
                    alt={activeWall.label}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                ) : null}

                {/* Frame hugs exact image natural aspect ratio and expands outward by frameWidthPx */}
                {(() => {
                  const activeFrameWidth = frameEnabled ? Math.max(0, frameWidthPx) : 0;
                  const isFramed = frameEnabled && activeFrameWidth > 0;
                  return (
                    <div
                      style={{
                        width: isFramed
                          ? `calc(${pctWidth}% + ${activeFrameWidth * 2}px)`
                          : `${pctWidth}%`,
                        top: `${framePos.y}%`,
                        left: `${framePos.x}%`,
                        transform: 'translate(-50%, -50%)',
                        backgroundColor: isFramed ? frameColor : 'transparent',
                        padding: isFramed ? `${activeFrameWidth}px` : '0px',
                      }}
                      className={`absolute shadow-[0_14px_30px_rgba(0,0,0,0.4)] transition-all duration-100 pointer-events-none ${
                        isFramed ? 'border border-black/25' : ''
                      }`}
                    >
                      <img
                        src={previewImage}
                        alt={`Room preview ${artwork.title}`}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        onLoad={(e) => {
                          const el = e.currentTarget;
                          if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                            setImageRatio(el.naturalWidth / el.naturalHeight);
                          }
                        }}
                        className="w-full h-auto block"
                      />
                    </div>
                  );
                })()}

                <div className="absolute bottom-2 right-2 bg-black/70 text-white px-2 py-0.5 text-[10px] tabular-nums pointer-events-none">
                  {safeArtWidth} × {derivedHeightCm} cm
                </div>
              </div>

              {/* Compact Room Controls */}
              <div className="bg-white border border-stone-200 p-3 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-stone-600 font-medium mr-0.5">Wall:</span>
                    {roomWalls.map((preset) => (
                      <button
                        type="button"
                        key={preset.id}
                        onClick={() => {
                          setWallPreset(preset.id);
                          setFramePos({
                            x: preset.defaultX ?? 50,
                            y: preset.defaultY ?? 36,
                          });
                          if (preset.defaultWidthCm) {
                            setWallWidthCm(preset.defaultWidthCm);
                          }
                        }}
                        className={`px-2.5 py-1 border text-[11px] transition-colors ${
                          wallPreset === preset.id
                            ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A] font-medium'
                            : 'border-stone-200 text-stone-600 hover:border-stone-400'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                    {customWallPhoto && (
                      <button
                        type="button"
                        onClick={() => setWallPreset('custom_photo')}
                        className={`px-2.5 py-1 border text-[11px] transition-colors ${
                          wallPreset === 'custom_photo'
                            ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A] font-medium'
                            : 'border-stone-200 text-stone-600 hover:border-stone-400'
                        }`}
                      >
                        Your Wall
                      </button>
                    )}
                  </div>

                  {allowCustomUpload && (
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#1C1917] text-stone-900 text-[11px] font-medium cursor-pointer hover:bg-stone-100">
                      <Upload className="w-3 h-3" />
                      Upload Wall
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleWallUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {(allowDimensionControls || allowFrameSelection) && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-stone-100 items-center">
                    {allowDimensionControls && (
                      <div className={`${allowFrameSelection ? 'sm:col-span-5' : 'sm:col-span-10'} space-y-1`}>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-stone-600 font-medium">Artwork Size</span>
                          <span className="tabular-nums font-semibold text-stone-900">
                            {safeArtWidth} × {derivedHeightCm} cm
                          </span>
                        </div>
                        <input
                          type="range"
                          aria-label="Artwork size slider"
                          min={20}
                          max={260}
                          step={2}
                          value={Math.min(260, Math.max(20, safeArtWidth))}
                          onChange={(e) => setSimWidthCm(Number(e.target.value))}
                          className="w-full accent-[#1E3A8A] cursor-pointer"
                        />
                      </div>
                    )}

                    {allowFrameSelection && (
                      <div className={`${allowDimensionControls ? 'sm:col-span-5' : 'sm:col-span-10'} space-y-1`}>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-stone-600 font-medium">Frame Size</span>
                          <span className="tabular-nums font-semibold text-stone-900">
                            {frameEnabled ? frameWidthPx : 0} px
                          </span>
                        </div>
                        <input
                          type="range"
                          aria-label="Frame size slider"
                          min={0}
                          max={24}
                          step={1}
                          value={frameEnabled ? frameWidthPx : 0}
                          onChange={(e) => {
                            const next = Number(e.target.value);
                            setFrameWidthPx(next);
                            setFrameEnabled(next > 0);
                          }}
                          className="w-full accent-[#1C1917] cursor-pointer"
                        />
                      </div>
                    )}

                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        onClick={() => {
                          const targetWall =
                            wallPreset === 'custom_photo'
                              ? null
                              : roomWalls.find((w) => w.id === wallPreset) || roomWalls[0];
                          const initialFrame = resolveInitialFrameColor(
                            artwork.previewSettings?.defaultFrameTone
                          );
                          setSimWidthCm(artwork.dimensions.widthCm || 100);
                          setWallWidthCm(
                            artwork.previewSettings?.defaultWallWidthCm ||
                              targetWall?.defaultWidthCm ||
                              360
                          );
                          setFrameEnabled(initialFrame.enabled);
                          setFrameColor(initialFrame.color);
                          setFrameWidthPx(initialFrame.enabled ? 6 : 0);
                          setFramePos({
                            x: targetWall?.defaultX ?? 50,
                            y: targetWall?.defaultY ?? 36,
                          });
                        }}
                        className="w-full inline-flex items-center justify-center gap-1 border border-stone-300 px-2 py-1.5 text-[11px] text-stone-700 hover:bg-stone-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                    </div>
                  </div>
                )}

                {allowFrameSelection && (
                  <div className="pt-2 border-t border-stone-100">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-stone-600 font-medium">Frame Color:</span>
                        <button
                          type="button"
                          onClick={() => setFrameEnabled(false)}
                          className={`px-2 py-1 border text-[11px] transition-colors ${
                            !frameEnabled || frameWidthPx === 0
                              ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A] font-medium'
                              : 'border-stone-200 text-stone-600 hover:border-stone-400'
                          }`}
                        >
                          Unframed
                        </button>

                        <div className="flex items-center gap-1.5">
                          {FRAME_COLOR_PRESETS.map((preset) => {
                            const isSelected =
                              frameEnabled &&
                              frameWidthPx > 0 &&
                              frameColor.toLowerCase() === preset.color.toLowerCase();
                            return (
                              <button
                                type="button"
                                key={preset.id}
                                title={preset.label}
                                aria-label={`Frame color ${preset.label}`}
                                onClick={() => {
                                  setFrameEnabled(true);
                                  if (frameWidthPx === 0) setFrameWidthPx(6);
                                  setFrameColor(preset.color);
                                }}
                                style={{ backgroundColor: preset.color }}
                                className={`w-6 h-6 border transition-transform ${
                                  isSelected
                                    ? 'border-[#1E3A8A] ring-2 ring-[#1E3A8A] ring-offset-1 scale-105'
                                    : 'border-stone-300 hover:scale-105'
                                }`}
                              />
                            );
                          })}

                          <label
                            title="Choose custom frame color"
                            className={`inline-flex items-center gap-1.5 pl-1.5 pr-2 py-0.5 border text-[11px] cursor-pointer ${
                              frameEnabled && frameWidthPx > 0
                                ? 'border-stone-300 text-stone-700 hover:border-stone-500'
                                : 'border-stone-200 text-stone-500'
                            }`}
                          >
                            <input
                              type="color"
                              aria-label="Custom frame color picker"
                              value={frameColor}
                              onChange={(e) => {
                                setFrameEnabled(true);
                                if (frameWidthPx === 0) setFrameWidthPx(6);
                                setFrameColor(e.target.value);
                              }}
                              className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                            />
                            <span>Custom</span>
                          </label>
                        </div>
                      </div>

                      <span className="text-[11px] text-stone-500">
                        Click wall to move artwork.
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Pedestal Display Preview — proportional size slider locked to natural image ratio */}
          {viewMode === 'preview' && effectivePreviewMode === 'pedestal' && (
            <div className="p-3 sm:p-4 space-y-3">
              {/* Interactive Pedestal / Tabletop Showcase Viewport */}
              <div
                onClick={handleSurfaceClickPosition}
                title="Click on the pedestal or tabletop to reposition the object"
                className="relative w-full aspect-video overflow-hidden border border-stone-300 bg-[#EFECE5] cursor-crosshair select-none"
              >
                {pedestalPreset === 'pedestal' && (
                  <img
                    src={GALLERY_ASSETS.pedestalPlinthBg}
                    alt="Gallery Pedestal"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                )}
                {pedestalPreset === 'table' && (
                  <img
                    src={GALLERY_ASSETS.collectorTableBg}
                    alt="Collector Table"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                )}
                {pedestalPreset === 'vitrine' && (
                  <img
                    src={GALLERY_ASSETS.vitrineStudioBg}
                    alt="Studio Vitrine"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                )}
                {pedestalPreset === 'custom_photo' && customSurfacePhoto && (
                  <img
                    src={customSurfacePhoto}
                    alt="Client table or display photo"
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                )}

                {/* Proportional Object Placement anchored by bottom base */}
                <div
                  style={{
                    width: `${pctObjectWidth}%`,
                    top: `${pedestalPos.y}%`,
                    left: `${pedestalPos.x}%`,
                    transform: 'translate(-50%, -100%)',
                  }}
                  className="absolute transition-all duration-100 pointer-events-none flex items-end justify-center drop-shadow-[0_12px_20px_rgba(0,0,0,0.45)]"
                >
                  <img
                    src={previewImage}
                    alt={`Display preview ${artwork.title}`}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onLoad={(e) => {
                      const el = e.currentTarget;
                      if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                        setImageRatio(el.naturalWidth / el.naturalHeight);
                      }
                    }}
                    className="w-full h-auto block"
                  />
                </div>

                <div className="absolute bottom-2 right-2 bg-black/70 text-white px-2 py-0.5 text-[10px] tabular-nums pointer-events-none">
                  Object {safeArtWidth} × {derivedHeightCm} cm · Surface {safeSurfaceWidth} cm
                </div>
              </div>

              {/* Compact Pedestal Controls */}
              <div className="bg-white border border-stone-200 p-3 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-stone-600 font-medium mr-0.5">Display:</span>
                    {[
                      { id: 'pedestal' as const, label: 'Gallery Pedestal', pos: { x: 50, y: 53 } },
                      { id: 'table' as const, label: 'Collector Table', pos: { x: 50, y: 54 } },
                      { id: 'vitrine' as const, label: 'Studio Vitrine', pos: { x: 50, y: 54 } },
                    ].map((preset) => (
                      <button
                        type="button"
                        key={preset.id}
                        onClick={() => {
                          setPedestalPreset(preset.id);
                          setPedestalPos(preset.pos);
                        }}
                        className={`px-2.5 py-1 border text-[11px] transition-colors ${
                          pedestalPreset === preset.id
                            ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A] font-medium'
                            : 'border-stone-200 text-stone-600 hover:border-stone-400'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {allowCustomUpload && (
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#1C1917] text-stone-900 text-[11px] font-medium cursor-pointer hover:bg-stone-100">
                      <Upload className="w-3 h-3" />
                      Upload Surface
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleSurfaceUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {allowDimensionControls && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-stone-100 items-center">
                    <div className="sm:col-span-5 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-stone-600 font-medium">Object Size</span>
                        <span className="tabular-nums font-semibold text-stone-900">
                          {safeArtWidth} × {derivedHeightCm} cm
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label="Object size slider"
                        min={10}
                        max={200}
                        step={2}
                        value={Math.min(200, Math.max(10, safeArtWidth))}
                        onChange={(e) => setSimWidthCm(Number(e.target.value))}
                        className="w-full accent-[#1E3A8A] cursor-pointer"
                      />
                    </div>

                    <div className="sm:col-span-5 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-stone-600 font-medium">Surface Width</span>
                        <span className="tabular-nums font-semibold text-stone-900">
                          {safeSurfaceWidth} cm
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label="Surface width slider"
                        min={80}
                        max={360}
                        step={10}
                        value={Math.min(360, Math.max(80, safeSurfaceWidth))}
                        onChange={(e) => setSurfaceWidthCm(Number(e.target.value))}
                        className="w-full accent-[#1C1917] cursor-pointer"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSimWidthCm(artwork.dimensions.widthCm || 40);
                          setSurfaceWidthCm(
                            artwork.previewSettings?.defaultSurfaceWidthCm ||
                              Math.max(120, Math.round(artwork.dimensions.widthCm * 3.5))
                          );
                          setPedestalPos(
                            pedestalPreset === 'pedestal'
                              ? { x: 50, y: 53 }
                              : { x: 50, y: 54 }
                          );
                        }}
                        className="w-full inline-flex items-center justify-center gap-1 border border-stone-300 px-2 py-1.5 text-[11px] text-stone-700 hover:bg-stone-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-stone-500 pt-1 border-t border-stone-100">
                  Click on the pedestal or tabletop area to reposition the object.
                </p>
              </div>
            </div>
          )}

          {/* COA View */}
          {viewMode === 'coa' && (
            <div
              onContextMenu={(e) => e.preventDefault()}
              className="flex-1 p-4 sm:p-6 flex flex-col items-center justify-center select-none"
            >
              {artwork.coa.documentUrl ? (
                <div className="w-full max-w-lg bg-white border border-stone-300 shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 border-b border-stone-200 bg-[#FBF9F5]">
                    <div>
                      <p className="text-[10px] uppercase tracking-widest text-stone-500">
                        Official Certificate of Authenticity
                      </p>
                      <p className="text-xs font-semibold text-stone-900">
                        {artwork.coa.certificateNo} · {artwork.accessionNumber}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-stone-600 font-medium">
                      <Lock className="w-3.5 h-3.5 text-[#9A3412]" />
                      View Only
                    </span>
                  </div>

                  <div
                    onContextMenu={(e) => e.preventDefault()}
                    className="relative bg-stone-100"
                  >
                    {artwork.coa.documentMimeType === 'application/pdf' ||
                    artwork.coa.documentUrl.toLowerCase().endsWith('.pdf') ? (
                      <>
                        <iframe
                          src={`${artwork.coa.documentUrl}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
                          title={`Certificate of Authenticity ${artwork.coa.certificateNo}`}
                          className="w-full h-[280px] sm:h-[380px] border-0 bg-white"
                        />
                        <div
                          onContextMenu={(e) => e.preventDefault()}
                          className="absolute top-0 inset-x-0 h-11 z-10 bg-transparent"
                        />
                      </>
                    ) : (
                      <div className="relative flex items-center justify-center p-4 min-h-[240px] sm:min-h-[280px]">
                        <img
                          src={artwork.coa.documentUrl}
                          alt={`Certificate of Authenticity ${artwork.title}`}
                          draggable={false}
                          referrerPolicy="no-referrer"
                          onContextMenu={(e) => e.preventDefault()}
                          className="w-full max-h-[300px] sm:max-h-[360px] object-contain pointer-events-none select-none"
                        />
                        <div
                          onContextMenu={(e) => e.preventDefault()}
                          className="absolute inset-0 z-10 flex items-end justify-end p-3 pointer-events-auto"
                        >
                          <span className="bg-black/55 text-white/90 text-[10px] px-2 py-0.5 tracking-wider">
                            SOULLMONGALLERY · PROTECTED ARCHIVE
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="px-4 py-2.5 border-t border-stone-200 bg-white flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
                    <span>
                      Signed by: <strong className="text-stone-900">{artwork.coa.signedBy}</strong> ({artwork.coa.issuedDate})
                    </span>
                    <span className="text-stone-500">
                      View-only archival document.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-stone-300 w-full max-w-md p-4 sm:p-6 shadow-sm space-y-4">
                  <div className="flex items-start justify-between border-b border-stone-200 pb-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-widest text-stone-500">
                        Official Certificate of Authenticity
                      </p>
                      <h3 className="font-serif-display uppercase text-xl font-semibold text-stone-900 mt-0.5">
                        soullmongallery
                      </h3>
                    </div>
                    <Award className="w-7 h-7 text-[#9A3412]" strokeWidth={1.5} />
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                    <div>
                      <dt className="text-stone-500">Certificate No.</dt>
                      <dd className="font-semibold text-stone-900 mt-0.5">
                        {artwork.coa.certificateNo}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Accession No.</dt>
                      <dd className="font-semibold text-stone-900 mt-0.5">
                        {artwork.accessionNumber}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Artwork Title</dt>
                      <dd className="font-semibold text-stone-900 mt-0.5">{artwork.title}</dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Artist</dt>
                      <dd className="font-semibold text-stone-900 mt-0.5">{artwork.artist}</dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Medium & Year</dt>
                      <dd className="text-stone-800 mt-0.5">
                        {artwork.medium} ({artwork.year})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Physical Dimensions</dt>
                      <dd className="tabular-nums text-stone-800 mt-0.5">{artwork.dimensions.label}</dd>
                    </div>
                  </dl>

                  <div className="bg-[#FBF9F5] border border-stone-200 p-3 text-xs space-y-1">
                    <p className="font-medium text-stone-900">Archive Verification Hash</p>
                    <p className="text-stone-700 break-all text-[11px]">{artwork.coa.verificationHash}</p>
                    <p className="text-stone-600 pt-1 text-[11px]">{artwork.coa.notes}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-stone-200 text-xs">
                    <div>
                      <p className="text-stone-500">Issued: {artwork.coa.issuedDate}</p>
                      <p className="font-medium text-stone-900 mt-0.5">
                        Signed by {artwork.coa.signedBy}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
                      <Lock className="w-3.5 h-3.5 text-[#9A3412]" />
                      Non-Downloadable
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Compact Scrollable Specifications, Provenance & Live Auction / Buy Panel */}
        <div className="lg:col-span-5 p-4 sm:p-6 flex flex-col justify-between space-y-4 bg-white lg:h-full lg:overflow-y-auto">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                  <span>{artwork.accessionNumber}</span>
                  <span aria-hidden="true">·</span>
                  <span>{getCategoryLabel(artwork.category)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#1E3A8A]">
                    {ARTWORK_STATUS_LABEL[artwork.status] || artwork.status}
                  </span>
                </div>
                <h2 className="font-serif-display uppercase text-xl sm:text-2xl font-semibold text-stone-900 mt-1.5 leading-snug">
                  {artwork.title}
                </h2>
                <p className="text-xs sm:text-sm text-stone-600 mt-1">
                  By {artwork.artist} · {artwork.year} · {artwork.edition}
                </p>
              </div>
              <button
                type="button"
                onClick={handleShareArtwork}
                title="Share artwork link"
                className="no-print shrink-0 inline-flex items-center gap-1.5 border border-stone-300 px-2.5 py-1.5 text-[11px] font-medium text-stone-700 hover:border-stone-900 hover:text-stone-900 transition-colors"
              >
                {shareCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </>
                )}
              </button>
            </div>

            {/* Physical Specs DL */}
            <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4 py-3 border-y border-stone-200 text-xs">
              <div>
                <dt className="text-stone-500">Medium / Material</dt>
                <dd className="font-medium text-stone-900 mt-0.5">{artwork.medium}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Dimensions</dt>
                <dd className="tabular-nums font-medium text-stone-900 mt-0.5">
                  {artwork.dimensions.label}
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">Actual Weight</dt>
                <dd className="tabular-nums font-medium text-stone-900 mt-0.5">
                  {artwork.weightKg} kg
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">Condition</dt>
                <dd className="font-medium text-stone-900 mt-0.5">{artwork.condition}</dd>
              </div>
            </dl>

            {/* Story & Provenance */}
            {artwork.story && (
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                  Curatorial Story
                </h4>
                <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">{artwork.story}</p>
              </div>
            )}

            {artwork.provenance.length > 0 && (
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1.5">
                  Provenance History
                </h4>
                <ul className="space-y-1 text-xs text-stone-700">
                  {artwork.provenance.map((p, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="tabular-nums text-stone-500 shrink-0 font-medium">{p.year}</span>
                      <span>
                        {p.event} — <strong className="font-medium">{p.holder}</strong>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* INTERACTIVE AUCTION PANEL */}
            {auction && (auction.status === 'active' || auction.status === 'scheduled' || auction.status === 'paused') && (
              <div className="bg-[#FBF9F5] border border-stone-300 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-stone-200 pb-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#9A3412]">
                    <Gavel className="w-3.5 h-3.5" />
                    {AUCTION_STATUS_LABEL[auction.status] || auction.status}
                  </div>
                  <div className="flex items-center gap-1.5 tabular-nums text-xs sm:text-sm font-semibold text-stone-900">
                    <Clock className="w-3.5 h-3.5 text-stone-500" />
                    {auction.status === 'scheduled' ? 'Starts in ' : 'Time left '}
                    {formatCountdown(remainingMs)}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] text-stone-500">
                      {auction.bidCount === 0 ? 'Opening Bid' : 'Highest Bid'}
                    </p>
                    <p className="font-sans tabular-nums text-xl font-semibold text-stone-900 mt-0.5">
                      {formatPrice(auction.bidCount === 0 ? auction.openingBid : auction.currentBid)}
                    </p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      {auction.bidCount} bids
                      {auction.highestBidderAlias ? ` · Leader: ${auction.highestBidderAlias}` : ''}
                    </p>
                  </div>
                  <div className="text-right text-[11px] text-stone-600 space-y-0.5">
                    <p>
                      Increment:{' '}
                      <span className="font-sans tabular-nums font-medium text-stone-900">
                        {formatPrice(auction.bidIncrement)}
                      </span>
                    </p>
                    <p>
                      Anti-Sniping: +{auction.antiSnipeExtendSec}s
                      {auction.extensionsCount > 0 ? ` (${auction.extensionsCount}×)` : ''}
                    </p>
                    <p className="font-medium text-stone-800">
                      {auction.reserveMet ? 'Reserve Price Met' : 'Below Reserve Price'}
                    </p>
                  </div>
                </div>

                {auction.status === 'active' && (
                  <>
                    {/* Bid Bond Gate */}
                    {auction.requireDeposit && !hasHeldDeposit ? (
                      <div className="bg-amber-50 border border-amber-200 p-3 space-y-2">
                        <div className="flex items-start gap-2 text-xs text-amber-900">
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            This auction requires a refundable bid bond deposit of{' '}
                            <strong className="font-sans tabular-nums">{formatPrice(auction.depositAmount)}</strong>{' '}
                            before placing a bid. Fully refunded if you do not win.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleDeposit}
                          disabled={depositLoading}
                          className="w-full bg-[#1C1917] text-white py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A]"
                        >
                          {depositLoading
                            ? 'Verifying Deposit...'
                            : `Pay Bid Bond Deposit (${formatPrice(auction.depositAmount)})`}
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handlePlaceBid} className="space-y-2.5">
                        {auction.requireDeposit && (
                          <div className="flex items-center gap-1.5 text-xs text-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Bid bond active — you are cleared to bid.
                          </div>
                        )}

                        <div>
                          <label className="block text-[11px] font-medium text-stone-700 mb-1">
                            Your Bid Amount ({currency}, min. {formatPrice(minRequiredBid)})
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              required
                              min={toDisplayAmount(minRequiredBid)}
                              step={currency === 'IDR' ? auction.bidIncrement : 'any'}
                              value={bidAmount}
                              onChange={(e) => setBidAmount(e.target.value)}
                              className="flex-1 min-w-0 border border-stone-300 bg-white px-2.5 py-1.5 text-sm tabular-nums focus:outline-none focus:border-[#1E3A8A]"
                            />
                            <button
                              type="submit"
                              disabled={bidLoading}
                              className="bg-[#1E3A8A] text-white px-4 py-1.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1C1917] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              {bidLoading ? 'Placing...' : 'Place Bid'}
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {[0, 1, 2, 5].map((steps) => {
                              const valIdr = minRequiredBid + steps * auction.bidIncrement;
                              return (
                                <button
                                  type="button"
                                  key={steps}
                                  onClick={() => setBidAmount(String(toDisplayAmount(valIdr)))}
                                  className="px-2.5 py-1 border border-stone-300 bg-white text-[11px] tabular-nums text-stone-700 hover:border-[#1E3A8A]"
                                >
                                  {steps === 0 ? 'Min' : `+${steps}×`}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Auto-Bid Option */}
                        <div className="border-t border-stone-200 pt-2">
                          <label className="flex items-center gap-2 text-xs font-medium text-stone-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={autoBidEnabled}
                              onChange={(e) => setAutoBidEnabled(e.target.checked)}
                              className="accent-[#1E3A8A]"
                            />
                            <Sparkles className="w-3.5 h-3.5 text-[#9A3412]" />
                            Enable Auto-Bid (Secret Max Ceiling, {currency})
                          </label>
                          {autoBidEnabled && (
                            <div className="mt-1.5">
                              <input
                                type="number"
                                min={Number(bidAmount) || toDisplayAmount(minRequiredBid)}
                                step={currency === 'IDR' ? auction.bidIncrement : 'any'}
                                value={autoBidMax}
                                onChange={(e) => setAutoBidMax(e.target.value)}
                                placeholder={`e.g. ${toDisplayAmount(minRequiredBid + auction.bidIncrement * 4)}`}
                                className="w-full border border-stone-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                              />
                              <p className="text-[11px] text-stone-500 mt-1">
                                Automatically raises your bid by one increment up to this ceiling.
                              </p>
                            </div>
                          )}
                          {auction.myAutoBidMax && (
                            <p className="text-[11px] font-medium text-[#1E3A8A] mt-1 tabular-nums">
                              Active Auto-Bid ceiling: {formatPrice(auction.myAutoBidMax)}
                            </p>
                          )}
                        </div>
                      </form>
                    )}

                    {/* Buy It Now button */}
                    {auction.buyItNowEnabled && auction.buyItNowPrice && (
                      <div className="pt-2 border-t border-stone-200">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenBuyNowCheckout(
                              artwork,
                              auction,
                              allowFrameSelection ? selectedFrame?.id : undefined
                            )
                          }
                          className="w-full border border-[#1C1917] bg-white text-stone-900 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#1C1917] hover:text-white transition-colors"
                        >
                          Buy It Now — {formatPrice(auction.buyItNowPrice + selectedFramePrice)}
                        </button>
                      </div>
                    )}
                  </>
                )}

                {bidFeedback && (
                  <div
                    className={`text-xs p-2 border ${
                      bidFeedback.type === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {bidFeedback.text}
                  </div>
                )}

                {/* Live Bid History */}
                <div className="pt-2 border-t border-stone-200">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1.5">
                    Live Bid History
                  </p>
                  {auction.bids.length === 0 ? (
                    <p className="text-xs text-stone-500">No bids placed yet.</p>
                  ) : (
                    <div className="max-h-28 overflow-y-auto divide-y divide-stone-200 border border-stone-200 bg-white">
                      {auction.bids.map((b) => (
                        <div
                          key={b.id}
                          className="px-2.5 py-1.5 flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-medium text-stone-900">{b.bidderAlias}</span>
                            {b.isAutoBid && (
                              <span className="ml-1.5 text-[10px] font-medium text-[#1E3A8A]">
                                [Auto-Bid]
                              </span>
                            )}
                            <span className="block text-[10px] text-stone-500">
                              {formatDateTime(b.createdAt)}
                            </span>
                          </div>
                          <span className="font-sans tabular-nums font-semibold text-stone-900">
                            {formatPrice(b.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Frame Add-On Selector (CMS-managed) */}
          {artwork.status !== 'sold' && allowFrameSelection && frameOptions.length > 0 && (
            <div className="border-t border-stone-200 pt-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] uppercase tracking-widest text-stone-500 flex items-center gap-1.5">
                  <Frame className="w-3.5 h-3.5 text-stone-700" />
                  Frame Option
                </span>
                {selectedFrame && (
                  <span className="text-[11px] font-medium text-stone-700 tabular-nums">
                    {selectedFrame.priceIdr > 0
                      ? `+ ${formatPrice(selectedFrame.priceIdr)}`
                      : 'Included'}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {frameOptions.map((opt) => {
                  const isActive = selectedFrame?.id === opt.id;
                  const hasColor = Boolean(opt.colorHex && /^#[0-9a-fA-F]{6}$/.test(opt.colorHex));
                  return (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => handleSelectFrameOption(opt)}
                      className={`w-full px-3 py-2 border text-left flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'border-[#1C1917] bg-[#FBF9F5] text-stone-900'
                          : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {hasColor ? (
                          <span
                            style={{ backgroundColor: opt.colorHex }}
                            className="w-4 h-4 shrink-0 border border-black/20"
                          />
                        ) : (
                          <span className="w-4 h-4 shrink-0 border border-dashed border-stone-400 bg-stone-50" />
                        )}
                        <span className="min-w-0">
                          <span className="block text-xs font-medium truncate">
                            {opt.name}
                          </span>
                          {opt.description && (
                            <span className="block text-[10px] text-stone-500 truncate">
                              {opt.description}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="text-[11px] font-semibold tabular-nums shrink-0 text-stone-900">
                        {opt.priceIdr > 0 ? `+ ${formatPrice(opt.priceIdr)}` : 'Free'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Direct Purchase Footer Action */}
          {artwork.status === 'available' &&
            (artwork.saleMode === 'direct' || artwork.saleMode === 'both') && (
              <div className="border-t border-stone-200 pt-4 space-y-2.5">
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-widest text-stone-500">
                      {selectedFramePrice > 0 ? 'Total Price (Incl. Frame)' : 'Direct Purchase Price'}
                      {(artwork.stockQuantity ?? 1) > 1 && (
                        <span className="ml-2 font-semibold text-[#1E3A8A] normal-case tracking-normal tabular-nums">
                          · {artwork.stockQuantity} pcs available
                        </span>
                      )}
                    </span>
                    <span className="font-sans tabular-nums text-xl font-semibold text-stone-900">
                      {formatPrice(artwork.priceIdr + selectedFramePrice)}
                    </span>
                  </div>
                  {selectedFramePrice > 0 && (
                    <p className="text-[11px] text-stone-500 text-right tabular-nums">
                      Artwork {formatPrice(artwork.priceIdr)} + {selectedFrame?.name}{' '}
                      {formatPrice(selectedFramePrice)}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {onAddToCart && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isInCart && onOpenCart) {
                          if (onUpdateCartFrame && allowFrameSelection && selectedFrame?.id) {
                            onUpdateCartFrame(artwork.id, selectedFrame.id);
                          }
                          onClose();
                          onOpenCart();
                        } else {
                          onAddToCart(
                            artwork,
                            allowFrameSelection ? selectedFrame?.id : undefined
                          );
                        }
                      }}
                      className={`inline-flex items-center justify-center gap-2 border py-3 text-xs font-semibold uppercase tracking-wider transition-colors ${
                        isInCart
                          ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A]'
                          : 'border-[#1C1917] bg-white text-stone-900 hover:bg-stone-100'
                      }`}
                    >
                      <ShoppingBag className="w-4 h-4" />
                      {isInCart ? 'In Cart · View Cart' : 'Add to Cart'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDirectCheckout(
                        artwork,
                        allowFrameSelection ? selectedFrame?.id : undefined
                      )
                    }
                    className={`bg-[#1C1917] text-white py-3 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] transition-colors ${
                      !onAddToCart ? 'sm:col-span-2' : ''
                    }`}
                  >
                    Buy Now
                  </button>
                </div>
              </div>
            )}

          {/* Rental Booking Option */}
          {artwork.rental?.enabled && artwork.status !== 'sold' && onOpenRentalBooking && (
            <div className="border-t border-stone-200 pt-4 space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[11px] uppercase tracking-widest text-stone-500 flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-[#1E3A8A]" />
                  Rent This Piece
                </span>
                <span className="font-sans tabular-nums text-base font-semibold text-stone-900">
                  {artwork.rental.monthlyRateIdr > 0
                    ? `${formatPrice(artwork.rental.monthlyRateIdr)} / mo`
                    : `${formatPrice(artwork.rental.dailyRateIdr)} / day`}
                </span>
              </div>
              <p className="text-[11px] text-stone-600 tabular-nums">
                Daily {formatPrice(artwork.rental.dailyRateIdr)} · Security deposit{' '}
                {formatPrice(artwork.rental.securityDepositIdr)} (refundable) · Min{' '}
                {artwork.rental.minDays} days
              </p>
              {artwork.status === 'rented' && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5">
                  Currently on rental — you can still request future available dates.
                </p>
              )}
              {artwork.rental.notes && (
                <p className="text-[11px] text-stone-500 leading-relaxed whitespace-pre-line">
                  {artwork.rental.notes}
                </p>
              )}
              <button
                type="button"
                onClick={() => onOpenRentalBooking(artwork)}
                className="w-full border border-[#1E3A8A] bg-white text-[#1E3A8A] py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] hover:text-white transition-colors"
              >
                Request Rental
              </button>
            </div>
          )}

          {artwork.status === 'sold' && (
            <div className="border-t border-stone-200 pt-3 text-xs text-stone-600">
              This work has been sold and placed in a private collection. Its Certificate of Authenticity remains verifiable in the gallery archive.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
