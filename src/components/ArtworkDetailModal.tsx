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
} from 'lucide-react';
import { api, type PublicAuction } from '../api';
import {
  ARTWORK_STATUS_LABEL,
  AUCTION_STATUS_LABEL,
  formatCountdown,
  formatDateTime,
  formatIdr,
  GALLERY_ASSETS,
  getCategoryLabel,
  resolveArtworkPreviewMode,
} from '../assets';
import type {
  Artwork,
  AuthSessionUser,
  DepositRecord,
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
  onClose: () => void;
  onRequireAuth: () => void;
  onDepositConfirmed: (dep: DepositRecord) => void;
  onAuctionUpdated: (auc: PublicAuction) => void;
  onOpenDirectCheckout: (artwork: Artwork) => void;
  onOpenBuyNowCheckout: (artwork: Artwork, auction: PublicAuction) => void;
  onAddToCart?: (artwork: Artwork) => void;
  onOpenCart?: () => void;
}

export const ArtworkDetailModal: React.FC<ArtworkDetailModalProps> = ({
  artwork,
  auction,
  settings,
  serverOffsetMs,
  user,
  myDeposits,
  cartIds = [],
  onClose,
  onRequireAuth,
  onDepositConfirmed,
  onAuctionUpdated,
  onOpenDirectCheckout,
  onOpenBuyNowCheckout,
  onAddToCart,
  onOpenCart,
}) => {
  const [viewMode, setViewMode] = useState<'gallery' | 'preview' | 'coa'>('gallery');
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [zoomActive, setZoomActive] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [frameTone, setFrameTone] = useState<'oak' | 'walnut' | 'none'>('walnut');
  const [wallPreset, setWallPreset] = useState<
    'living_room' | 'bedroom' | 'museum' | 'custom_photo'
  >('living_room');
  const [customWallPhoto, setCustomWallPhoto] = useState<string | null>(null);
  const [wallWidthCm, setWallWidthCm] = useState<number>(340);
  const [pedestalPreset, setPedestalPreset] = useState<
    'pedestal' | 'table' | 'vitrine' | 'custom_photo'
  >('pedestal');
  const [customSurfacePhoto, setCustomSurfacePhoto] = useState<string | null>(null);
  const [surfaceWidthCm, setSurfaceWidthCm] = useState<number>(140);
  const [pedestalPos, setPedestalPos] = useState<{ x: number; y: number }>({ x: 50, y: 53 });
  const [simWidthCm, setSimWidthCm] = useState<number>(100);
  const [simHeightCm, setSimHeightCm] = useState<number>(100);
  const [framePos, setFramePos] = useState<{ x: number; y: number }>({ x: 50, y: 34 });

  const [nowMs, setNowMs] = useState(() => Date.now() + serverOffsetMs);
  const [bidAmount, setBidAmount] = useState<string>('');
  const [autoBidEnabled, setAutoBidEnabled] = useState(false);
  const [autoBidMax, setAutoBidMax] = useState<string>('');
  const [bidLoading, setBidLoading] = useState(false);
  const [depositLoading, setDepositLoading] = useState(false);
  const [bidFeedback, setBidFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setViewMode('gallery');
    setSelectedImageIdx(0);
    setZoomActive(false);
    setBidFeedback(null);
    if (artwork) {
      const ps = artwork.previewSettings;
      const wPreset = ps?.defaultWallPreset || 'living_room';
      const pPreset = ps?.defaultPedestalPreset || 'pedestal';
      setSimWidthCm(artwork.dimensions.widthCm);
      setSimHeightCm(artwork.dimensions.heightCm);
      setWallPreset(wPreset);
      setWallWidthCm(ps?.defaultWallWidthCm || 340);
      setFrameTone(ps?.defaultFrameTone || 'walnut');
      setFramePos(
        wPreset === 'bedroom'
          ? { x: 61, y: 31 }
          : wPreset === 'museum'
            ? { x: 40, y: 42 }
            : { x: 50, y: 34 }
      );
      setPedestalPreset(pPreset);
      setPedestalPos(pPreset === 'pedestal' ? { x: 50, y: 53 } : { x: 50, y: 54 });
      setSurfaceWidthCm(
        ps?.defaultSurfaceWidthCm || Math.max(120, Math.round(artwork.dimensions.widthCm * 3.5))
      );
    }
  }, [artwork?.id]);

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
    setBidAmount(String(minNext));
  }, [auction?.id, auction?.currentBid, auction?.bidCount, auction?.openingBid, auction?.bidIncrement]);

  if (!artwork) return null;

  const activeImage = artwork.images[selectedImageIdx] || artwork.images[0];
  const previewImage = artwork.previewImageUrl || activeImage;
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
  const allowCustomUpload = artwork.previewSettings?.allowCustomUpload !== false;
  const allowDimensionControls = artwork.previewSettings?.allowDimensionControls !== false;
  const allowFrameSelection = artwork.previewSettings?.allowFrameSelection !== false;
  const isInCart = cartIds.includes(artwork.id);

  // Calculate artwork preview box dimensions proportionally from inputted cm dimensions & wall/display width
  const safeWallWidth = Math.max(120, wallWidthCm || 340);
  const safeSurfaceWidth = Math.max(60, surfaceWidthCm || 140);
  const safeArtWidth = Math.max(10, simWidthCm || artwork.dimensions.widthCm);
  const safeArtHeight = Math.max(10, simHeightCm || artwork.dimensions.heightCm);
  const pctWidth = Math.min(82, Math.max(6, (safeArtWidth / safeWallWidth) * 100));
  const pctObjectWidth = Math.min(62, Math.max(8, (safeArtWidth / safeSurfaceWidth) * 100));
  const aspectRatio = safeArtWidth / safeArtHeight;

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
        text: `Bid bond deposit ${formatIdr(res.deposit.amount)} active (${res.deposit.paymentRef}).`,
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
      const numericBid = Number(bidAmount);
      const numericMax = autoBidEnabled && autoBidMax ? Number(autoBidMax) : undefined;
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

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 md:p-6">
      <div className="bg-white border border-stone-200 w-full max-w-6xl max-h-[92vh] overflow-y-auto relative shadow-2xl grid grid-cols-1 lg:grid-cols-12">
        <button
          onClick={onClose}
          aria-label="Close artwork details"
          className="no-print fixed lg:absolute top-5 right-5 z-30 bg-white/95 border border-stone-200 text-stone-700 hover:text-stone-900 p-2"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Left Column: High-Res Zoom / Room View / COA */}
        <div className="lg:col-span-7 bg-[#F5F2EB] border-b lg:border-b-0 lg:border-r border-stone-200 flex flex-col">
          {/* View Mode Switcher */}
          <div className="no-print flex items-center justify-between px-5 py-3.5 border-b border-stone-200 bg-white">
            <div className="flex items-center gap-1 bg-[#F5F2EB] p-1">
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  viewMode === 'gallery'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Gallery & Detail Zoom
              </button>
              {effectivePreviewMode !== 'none' && (
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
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
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                  viewMode === 'coa'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                COA Certificate
              </button>
            </div>

            {viewMode === 'gallery' && (
              <button
                type="button"
                onClick={() => setZoomActive((z) => !z)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700 hover:text-[#1E3A8A]"
              >
                {zoomActive ? (
                  <>
                    <ZoomOut className="w-4 h-4" /> Exit Zoom
                  </>
                ) : (
                  <>
                    <ZoomIn className="w-4 h-4" /> Detail Zoom (2.2×)
                  </>
                )}
              </button>
            )}
          </div>

          {/* Main Viewport */}
          {viewMode === 'gallery' && (
            <div className="flex-1 flex flex-col">
              <div
                onMouseMove={handleMouseMoveZoom}
                onClick={() => setZoomActive((z) => !z)}
                className={`relative h-[380px] md:h-[490px] overflow-hidden bg-[#EFECE5] ${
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
                  className="w-full h-full object-contain p-6 transition-transform duration-150"
                />
              </div>

              {artwork.images.length > 1 && (
                <div className="p-4 bg-white border-t border-stone-200 flex gap-3 overflow-x-auto">
                  {artwork.images.map((img, i) => (
                    <button
                      type="button"
                      key={img + i}
                      onClick={() => setSelectedImageIdx(i)}
                      className={`w-20 h-16 shrink-0 border-2 overflow-hidden ${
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

          {viewMode === 'preview' && effectivePreviewMode === 'room' && (
            <div className="flex-1 flex flex-col justify-between p-5 space-y-4">
              {/* Interactive Wall Viewport (click anywhere to position painting) */}
              <div
                onClick={handleWallClickPosition}
                title="Click anywhere on the wall to reposition the artwork"
                className="relative w-full aspect-video overflow-hidden border border-stone-300 bg-[#EFECE5] cursor-crosshair select-none"
              >
                {wallPreset === 'living_room' && (
                  <img
                    src={GALLERY_ASSETS.livingRoomWall}
                    alt="Living Room Wall"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                )}
                {wallPreset === 'bedroom' && (
                  <img
                    src={GALLERY_ASSETS.bedroomWall}
                    alt="Bedroom Wall"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                )}
                {wallPreset === 'museum' && (
                  <img
                    src={GALLERY_ASSETS.museumWall}
                    alt="Museum Wall"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                )}
                {wallPreset === 'custom_photo' && customWallPhoto && (
                  <img
                    src={customWallPhoto}
                    alt="Client uploaded wall"
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                )}

                {/* Proportional Artwork Overlay driven by exact cm width/height ratio */}
                <div
                  style={{
                    width: `${pctWidth}%`,
                    aspectRatio: `${aspectRatio}`,
                    top: `${framePos.y}%`,
                    left: `${framePos.x}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className={`absolute shadow-[0_18px_38px_rgba(0,0,0,0.38)] transition-all duration-150 pointer-events-none ${
                    frameTone === 'walnut'
                      ? 'p-2 bg-[#3A2618] border border-[#23150C]'
                      : frameTone === 'oak'
                        ? 'p-2 bg-[#C8A97E] border border-[#9E7B4F]'
                        : ''
                  }`}
                >
                  <ArtworkImage
                    src={previewImage}
                    alt={`Room preview ${artwork.title}`}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="absolute bottom-2 right-2 bg-black/65 text-white px-2.5 py-1 text-[10px] tabular-nums pointer-events-none">
                  Ratio {safeArtWidth}×{safeArtHeight} cm · Wall {safeWallWidth} cm
                </div>
              </div>

              {/* Wall Switcher, Client Upload & Dimension Ratio Controls */}
              <div className="bg-white border border-stone-200 p-4 space-y-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-stone-600 font-medium mr-1">Wall:</span>
                    {[
                      { id: 'living_room' as const, label: 'Living Room', pos: { x: 50, y: 34 } },
                      { id: 'bedroom' as const, label: 'Bedroom', pos: { x: 61, y: 31 } },
                      { id: 'museum' as const, label: 'Museum', pos: { x: 40, y: 42 } },
                    ].map((preset) => (
                      <button
                        type="button"
                        key={preset.id}
                        onClick={() => {
                          setWallPreset(preset.id);
                          setFramePos(preset.pos);
                        }}
                        className={`px-3 py-1.5 border text-xs transition-colors ${
                          wallPreset === preset.id
                            ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A] font-medium'
                            : 'border-stone-200 text-stone-600 hover:border-stone-400'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {allowCustomUpload && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#1C1917] text-stone-900 font-medium cursor-pointer hover:bg-stone-100">
                      <Upload className="w-3.5 h-3.5" />
                      Upload Your Wall Photo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleWallUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {allowDimensionControls && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-stone-100 items-end">
                    <div>
                      <label className="block text-[11px] text-stone-500 mb-1">
                        Wall Width (cm)
                      </label>
                      <input
                        type="number"
                        min={120}
                        max={800}
                        value={wallWidthCm}
                        onChange={(e) => setWallWidthCm(Number(e.target.value) || 340)}
                        className="w-full border border-stone-300 px-2.5 py-1.5 tabular-nums text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-stone-500 mb-1">
                        Frame Width (cm)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={400}
                        value={simWidthCm}
                        onChange={(e) => setSimWidthCm(Number(e.target.value) || 10)}
                        className="w-full border border-stone-300 px-2.5 py-1.5 tabular-nums text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-stone-500 mb-1">
                        Frame Height (cm)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={400}
                        value={simHeightCm}
                        onChange={(e) => setSimHeightCm(Number(e.target.value) || 10)}
                        className="w-full border border-stone-300 px-2.5 py-1.5 tabular-nums text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSimWidthCm(artwork.dimensions.widthCm);
                          setSimHeightCm(artwork.dimensions.heightCm);
                          setWallWidthCm(artwork.previewSettings?.defaultWallWidthCm || 340);
                          setFramePos(
                            wallPreset === 'bedroom'
                              ? { x: 61, y: 31 }
                              : wallPreset === 'museum'
                                ? { x: 40, y: 42 }
                                : { x: 50, y: 34 }
                          );
                        }}
                        className="w-full inline-flex items-center justify-center gap-1 border border-stone-300 px-2.5 py-1.5 text-xs text-stone-700 hover:bg-stone-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset Ratio
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                  {allowFrameSelection ? (
                    <div className="flex items-center gap-2">
                      <span className="text-stone-600">Frame:</span>
                      {(['walnut', 'oak', 'none'] as const).map((tone) => (
                        <button
                          type="button"
                          key={tone}
                          onClick={() => setFrameTone(tone)}
                          className={`px-2.5 py-1 border text-xs ${
                            frameTone === tone
                              ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A] font-medium'
                              : 'border-stone-200 text-stone-600'
                          }`}
                        >
                          {tone === 'walnut'
                            ? 'Dark Walnut'
                            : tone === 'oak'
                              ? 'Natural Oak'
                              : 'Unframed'}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[11px] text-stone-500">Curated studio presentation</span>
                  )}
                  <span className="text-[11px] text-stone-500">
                    Click anywhere on the wall to reposition the painting.
                  </span>
                </div>
              </div>
            </div>
          )}

          {viewMode === 'preview' && effectivePreviewMode === 'pedestal' && (
            <div className="flex-1 flex flex-col justify-between p-5 space-y-4">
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
                    aspectRatio: `${aspectRatio}`,
                    top: `${pedestalPos.y}%`,
                    left: `${pedestalPos.x}%`,
                    transform: 'translate(-50%, -100%)',
                  }}
                  className="absolute transition-all duration-150 pointer-events-none flex items-end justify-center"
                >
                  <div className="w-full h-full relative drop-shadow-[0_14px_22px_rgba(0,0,0,0.45)]">
                    <ArtworkImage
                      src={previewImage}
                      alt={`Display preview ${artwork.title}`}
                      className="w-full h-full object-contain"
                    />
                  </div>
                </div>

                <div className="absolute bottom-2 right-2 bg-black/65 text-white px-2.5 py-1 text-[10px] tabular-nums pointer-events-none">
                  Object {safeArtWidth}×{safeArtHeight}×{artwork.dimensions.depthCm} cm · Surface{' '}
                  {safeSurfaceWidth} cm
                </div>
              </div>

              {/* Pedestal / Surface Switcher & Dimension Controls */}
              <div className="bg-white border border-stone-200 p-4 space-y-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-stone-600 font-medium mr-1">Display:</span>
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
                        className={`px-3 py-1.5 border text-xs transition-colors ${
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
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#1C1917] text-stone-900 font-medium cursor-pointer hover:bg-stone-100">
                      <Upload className="w-3.5 h-3.5" />
                      Upload Your Surface Photo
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
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-stone-100 items-end">
                    <div>
                      <label className="block text-[11px] text-stone-500 mb-1">
                        Surface Width (cm)
                      </label>
                      <input
                        type="number"
                        min={60}
                        max={400}
                        value={surfaceWidthCm}
                        onChange={(e) => setSurfaceWidthCm(Number(e.target.value) || 140)}
                        className="w-full border border-stone-300 px-2.5 py-1.5 tabular-nums text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-stone-500 mb-1">
                        Object Width (cm)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={300}
                        value={simWidthCm}
                        onChange={(e) => setSimWidthCm(Number(e.target.value) || 10)}
                        className="w-full border border-stone-300 px-2.5 py-1.5 tabular-nums text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-stone-500 mb-1">
                        Object Height (cm)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={300}
                        value={simHeightCm}
                        onChange={(e) => setSimHeightCm(Number(e.target.value) || 10)}
                        className="w-full border border-stone-300 px-2.5 py-1.5 tabular-nums text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSimWidthCm(artwork.dimensions.widthCm);
                          setSimHeightCm(artwork.dimensions.heightCm);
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
                        className="w-full inline-flex items-center justify-center gap-1 border border-stone-300 px-2.5 py-1.5 text-xs text-stone-700 hover:bg-stone-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset Scale
                      </button>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-stone-500 pt-1 border-t border-stone-100">
                  Click on the pedestal or tabletop area to reposition sculptures, bags, or collectible objects.
                </p>
              </div>
            </div>
          )}

          {viewMode === 'coa' && (
            <div
              onContextMenu={(e) => e.preventDefault()}
              className="flex-1 p-5 md:p-7 flex flex-col items-center justify-center select-none"
            >
              {artwork.coa.documentUrl ? (
                <div className="w-full max-w-xl bg-white border border-stone-300 shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-stone-200 bg-[#FBF9F5]">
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
                          className="w-full h-[440px] border-0 bg-white"
                        />
                        {/* Protective top strip blocking browser PDF floating toolbar */}
                        <div
                          onContextMenu={(e) => e.preventDefault()}
                          className="absolute top-0 inset-x-0 h-11 z-10 bg-transparent"
                        />
                      </>
                    ) : (
                      <div className="relative flex items-center justify-center p-4 min-h-[340px]">
                        <img
                          src={artwork.coa.documentUrl}
                          alt={`Certificate of Authenticity ${artwork.title}`}
                          draggable={false}
                          referrerPolicy="no-referrer"
                          onContextMenu={(e) => e.preventDefault()}
                          className="w-full max-h-[430px] object-contain pointer-events-none select-none"
                        />
                        {/* Transparent shield blocking right-click save & drag */}
                        <div
                          onContextMenu={(e) => e.preventDefault()}
                          className="absolute inset-0 z-10 flex items-end justify-end p-3 pointer-events-auto"
                        >
                          <span className="bg-black/55 text-white/90 text-[10px] px-2 py-0.5 tracking-wider">
                            SOULLMON GALLERY · PROTECTED ARCHIVE
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="px-4 py-3 border-t border-stone-200 bg-white flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
                    <span>
                      Signed by: <strong className="text-stone-900">{artwork.coa.signedBy}</strong> ({artwork.coa.issuedDate})
                    </span>
                    <span className="text-stone-500">
                      Certificate document is view-only and cannot be downloaded.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-stone-300 w-full max-w-lg p-8 shadow-sm space-y-6">
                  <div className="flex items-start justify-between border-b border-stone-200 pb-4">
                    <div>
                      <p className="text-[11px] uppercase tracking-widest text-stone-500">
                        Official Certificate of Authenticity
                      </p>
                      <h3 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 mt-1">
                        SOULLMON GALLERY
                      </h3>
                    </div>
                    <Award className="w-8 h-8 text-[#9A3412]" strokeWidth={1.5} />
                  </div>

                  <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-xs">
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

                  <div className="bg-[#FBF9F5] border border-stone-200 p-4 text-xs space-y-1.5">
                    <p className="font-medium text-stone-900">Archive Verification Hash</p>
                    <p className="text-stone-700 break-all">{artwork.coa.verificationHash}</p>
                    <p className="text-stone-600 pt-1">{artwork.coa.notes}</p>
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

        {/* Right Column: Specifications, Provenance & Live Auction / Buy Panel */}
        <div className="lg:col-span-5 p-6 md:p-8 flex flex-col justify-between space-y-6 bg-white">
          <div className="space-y-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                <span>{artwork.accessionNumber}</span>
                <span aria-hidden="true">·</span>
                <span>{getCategoryLabel(artwork.category)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#1E3A8A]">
                  {ARTWORK_STATUS_LABEL[artwork.status] || artwork.status}
                </span>
              </div>
              <h2 className="font-serif-display uppercase text-3xl font-semibold text-stone-900 mt-2">
                {artwork.title}
              </h2>
              <p className="text-sm text-stone-600 mt-1">
                By {artwork.artist} · {artwork.year} · {artwork.edition}
              </p>
            </div>

            {/* Physical Specs DL */}
            <dl className="grid grid-cols-2 gap-y-3 gap-x-4 py-4 border-y border-stone-200 text-xs">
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
                <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1.5">
                  Curatorial Story
                </h4>
                <p className="text-sm text-stone-700 leading-relaxed">{artwork.story}</p>
              </div>
            )}

            {artwork.provenance.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
                  Provenance History
                </h4>
                <ul className="space-y-1.5 text-xs text-stone-700">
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
              <div className="bg-[#FBF9F5] border border-stone-300 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-stone-200 pb-3">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9A3412]">
                    <Gavel className="w-4 h-4" />
                    {AUCTION_STATUS_LABEL[auction.status] || auction.status}
                  </div>
                  <div className="flex items-center gap-1.5 tabular-nums text-sm font-semibold text-stone-900">
                    <Clock className="w-4 h-4 text-stone-500" />
                    {auction.status === 'scheduled' ? 'Starts in ' : 'Time left '}
                    {formatCountdown(remainingMs)}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-stone-500">
                      {auction.bidCount === 0 ? 'Opening Bid' : 'Highest Bid'}
                    </p>
                    <p className="font-sans tabular-nums text-2xl font-semibold text-stone-900 mt-0.5">
                      {formatIdr(auction.bidCount === 0 ? auction.openingBid : auction.currentBid)}
                    </p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      {auction.bidCount} bids
                      {auction.highestBidderAlias ? ` · Leader: ${auction.highestBidderAlias}` : ''}
                    </p>
                  </div>
                  <div className="text-right text-xs text-stone-600 space-y-1">
                    <p>
                      Increment:{' '}
                      <span className="font-sans tabular-nums font-medium text-stone-900">
                        {formatIdr(auction.bidIncrement)}
                      </span>
                    </p>
                    <p>
                      Anti-Sniping: +{auction.antiSnipeExtendSec}s
                      {auction.extensionsCount > 0 ? ` (${auction.extensionsCount}× extended)` : ''}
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
                      <div className="bg-amber-50 border border-amber-200 p-4 space-y-2.5">
                        <div className="flex items-start gap-2 text-xs text-amber-900">
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            This auction requires a refundable bid bond deposit of{' '}
                            <strong className="font-sans tabular-nums">{formatIdr(auction.depositAmount)}</strong>{' '}
                            before placing a bid. Fully refunded if you do not win.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleDeposit}
                          disabled={depositLoading}
                          className="w-full bg-[#1C1917] text-white py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A]"
                        >
                          {depositLoading
                            ? 'Verifying Deposit...'
                            : `Pay Bid Bond Deposit (${formatIdr(auction.depositAmount)})`}
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handlePlaceBid} className="space-y-3">
                        {auction.requireDeposit && (
                          <div className="flex items-center gap-1.5 text-xs text-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Bid bond active — you are cleared to bid.
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-medium text-stone-700 mb-1">
                            Your Bid Amount (min. {formatIdr(minRequiredBid)})
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              required
                              min={minRequiredBid}
                              step={auction.bidIncrement}
                              value={bidAmount}
                              onChange={(e) => setBidAmount(e.target.value)}
                              className="flex-1 border border-stone-300 bg-white px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#1E3A8A]"
                            />
                            <button
                              type="submit"
                              disabled={bidLoading}
                              className="bg-[#1E3A8A] text-white px-5 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#1C1917] transition-colors disabled:opacity-50 whitespace-nowrap"
                            >
                              {bidLoading ? 'Placing...' : 'Place Bid'}
                            </button>
                          </div>

                          <div className="flex gap-2 mt-2">
                            {[0, 1, 2, 5].map((steps) => {
                              const val = minRequiredBid + steps * auction.bidIncrement;
                              return (
                                <button
                                  type="button"
                                  key={steps}
                                  onClick={() => setBidAmount(String(val))}
                                  className="px-2.5 py-1 border border-stone-300 bg-white text-[11px] tabular-nums text-stone-700 hover:border-[#1E3A8A]"
                                >
                                  {steps === 0 ? 'Min' : `+${steps}×`}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Auto-Bid Option */}
                        <div className="border-t border-stone-200 pt-2.5">
                          <label className="flex items-center gap-2 text-xs font-medium text-stone-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={autoBidEnabled}
                              onChange={(e) => setAutoBidEnabled(e.target.checked)}
                              className="accent-[#1E3A8A]"
                            />
                            <Sparkles className="w-3.5 h-3.5 text-[#9A3412]" />
                            Enable Auto-Bid (Secret Max Ceiling)
                          </label>
                          {autoBidEnabled && (
                            <div className="mt-2">
                              <input
                                type="number"
                                min={Number(bidAmount) || minRequiredBid}
                                step={auction.bidIncrement}
                                value={autoBidMax}
                                onChange={(e) => setAutoBidMax(e.target.value)}
                                placeholder={`e.g. ${minRequiredBid + auction.bidIncrement * 4}`}
                                className="w-full border border-stone-300 bg-white px-3 py-1.5 text-xs tabular-nums"
                              />
                              <p className="text-[11px] text-stone-500 mt-1">
                                Automatically raises your bid by one increment up to this ceiling.
                              </p>
                            </div>
                          )}
                          {auction.myAutoBidMax && (
                            <p className="text-[11px] font-medium text-[#1E3A8A] mt-1 tabular-nums">
                              Active Auto-Bid ceiling: {formatIdr(auction.myAutoBidMax)}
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
                          onClick={() => onOpenBuyNowCheckout(artwork, auction)}
                          className="w-full border border-[#1C1917] bg-white text-stone-900 py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1C1917] hover:text-white transition-colors"
                        >
                          Buy It Now — {formatIdr(auction.buyItNowPrice)}
                        </button>
                      </div>
                    )}
                  </>
                )}

                {bidFeedback && (
                  <div
                    className={`text-xs p-2.5 border ${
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
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
                    Live Bid History
                  </p>
                  {auction.bids.length === 0 ? (
                    <p className="text-xs text-stone-500">No bids placed yet.</p>
                  ) : (
                    <div className="max-h-36 overflow-y-auto divide-y divide-stone-200 border border-stone-200 bg-white">
                      {auction.bids.map((b) => (
                        <div
                          key={b.id}
                          className="px-3 py-2 flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-medium text-stone-900">{b.bidderAlias}</span>
                            {b.isAutoBid && (
                              <span className="ml-2 text-[10px] font-medium text-[#1E3A8A]">
                                [Auto-Bid]
                              </span>
                            )}
                            <span className="block text-[10px] text-stone-500">
                              {formatDateTime(b.createdAt)}
                            </span>
                          </div>
                          <span className="font-sans tabular-nums font-semibold text-stone-900">
                            {formatIdr(b.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Direct Purchase Footer Action */}
          {artwork.status === 'available' &&
            (artwork.saleMode === 'direct' || artwork.saleMode === 'both') && (
              <div className="border-t border-stone-200 pt-5 space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs uppercase tracking-widest text-stone-500">
                    Direct Purchase Price
                  </span>
                  <span className="font-sans tabular-nums text-2xl font-semibold text-stone-900">
                    {formatIdr(artwork.priceIdr)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {onAddToCart && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isInCart && onOpenCart) {
                          onClose();
                          onOpenCart();
                        } else {
                          onAddToCart(artwork);
                        }
                      }}
                      className={`inline-flex items-center justify-center gap-2 border py-3.5 text-xs font-semibold uppercase tracking-wider transition-colors ${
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
                    onClick={() => onOpenDirectCheckout(artwork)}
                    className={`bg-[#1C1917] text-white py-3.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] transition-colors ${
                      !onAddToCart ? 'sm:col-span-2' : ''
                    }`}
                  >
                    Buy Now
                  </button>
                </div>
              </div>
            )}

          {artwork.status === 'sold' && (
            <div className="border-t border-stone-200 pt-4 text-xs text-stone-600">
              This work has been sold and placed in a private collection. Its Certificate of Authenticity remains verifiable in the gallery archive.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
