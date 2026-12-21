import type {
  Artwork,
  GalleryCategory,
  ResolvedPreviewMode,
  RoomWallPreset,
  SupportedCurrency,
  SystemSettings,
} from '../shared/types';
import roomPreviewWallImg from './assets/images/room_preview_wall_1796894804345.jpg';
import heroStudioAtelierImg from './assets/images/hero_studio_atelier_1796894803766.jpg';
import pedestalPlinthBgImg from './assets/images/pedestal_plinth_bg_1796897276177.jpg';
import collectorTableBgImg from './assets/images/collector_table_bg_1796897277086.jpg';
import vitrineStudioBgImg from './assets/images/vitrine_studio_bg_1796897276973.jpg';

export const GALLERY_ASSETS = {
  roomPreviewWall: roomPreviewWallImg,
  heroStudioAtelier: heroStudioAtelierImg,
  livingRoomWall: '/assets/aistudio/office_523ef558.jpeg',
  officeWall: '/assets/aistudio/office_523ef558.jpeg',
  bedroomWall: '/assets/aistudio/bedroom_32460765.jpeg',
  museumWall: '/assets/aistudio/museum_0c2eaa3e.jpeg',
  pedestalPlinthBg: pedestalPlinthBgImg,
  collectorTableBg: collectorTableBgImg,
  vitrineStudioBg: vitrineStudioBgImg,
};

export const DEFAULT_CATEGORIES: GalleryCategory[] = [
  { id: 'cat-paintings', name: 'Paintings', defaultPreviewMode: 'room' },
  { id: 'cat-sculptures', name: 'Sculptures & Toys', defaultPreviewMode: 'pedestal' },
  { id: 'cat-bags', name: 'Bags & Accessories', defaultPreviewMode: 'pedestal' },
  { id: 'cat-textiles', name: 'Textiles & Fabrics', defaultPreviewMode: 'room' },
  { id: 'cat-prints', name: 'Prints & Editions', defaultPreviewMode: 'room' },
  { id: 'cat-special', name: 'Special Collectibles', defaultPreviewMode: 'pedestal' },
];

export const LEGACY_CATEGORY_LABEL: Record<string, string> = {
  Lukisan: 'Paintings',
  'Patung & Toys': 'Sculptures & Toys',
  'Tas & Aksesori': 'Bags & Accessories',
  'Tekstil & Fabric': 'Textiles & Fabrics',
  'Cetakan & Print': 'Prints & Editions',
  'Koleksi Khusus': 'Special Collectibles',
};

export const CATEGORY_LABEL: Record<string, string> = {
  ...LEGACY_CATEGORY_LABEL,
  Paintings: 'Paintings',
  'Sculptures & Toys': 'Sculptures & Toys',
  'Bags & Accessories': 'Bags & Accessories',
  'Textiles & Fabrics': 'Textiles & Fabrics',
  'Prints & Editions': 'Prints & Editions',
  'Special Collectibles': 'Special Collectibles',
};

export function getCategoryLabel(category: string): string {
  return LEGACY_CATEGORY_LABEL[category] || category;
}

export function getGalleryCategories(settings?: SystemSettings | null): GalleryCategory[] {
  if (settings?.categories && settings.categories.length > 0) {
    return settings.categories;
  }
  return DEFAULT_CATEGORIES;
}

export const DEFAULT_ROOM_WALLS: RoomWallPreset[] = [
  {
    id: 'museum',
    label: 'Museum',
    imageUrl: '/assets/aistudio/museum_0c2eaa3e.jpeg',
    defaultX: 50,
    defaultY: 47,
    defaultWidthCm: 360,
  },
  {
    id: 'office',
    label: 'Office',
    imageUrl: '/assets/aistudio/office_523ef558.jpeg',
    defaultX: 66,
    defaultY: 45,
    defaultWidthCm: 420,
  },
  {
    id: 'bedroom',
    label: 'Bedroom',
    imageUrl: '/assets/aistudio/bedroom_32460765.jpeg',
    defaultX: 48,
    defaultY: 31,
    defaultWidthCm: 360,
  },
];

export function resolveWallImageUrl(imageUrl?: string): string {
  if (!imageUrl || imageUrl === 'builtin:museum') return GALLERY_ASSETS.museumWall;
  if (imageUrl === 'builtin:office' || imageUrl === 'builtin:living_room') {
    return GALLERY_ASSETS.officeWall;
  }
  if (imageUrl === 'builtin:bedroom') return GALLERY_ASSETS.bedroomWall;
  return imageUrl;
}

export function getRoomWalls(settings?: SystemSettings | null): RoomWallPreset[] {
  if (settings?.roomWalls && settings.roomWalls.length > 0) {
    return settings.roomWalls;
  }
  return DEFAULT_ROOM_WALLS;
}

export function resolveArtworkPreviewMode(
  artwork: Artwork,
  settings?: SystemSettings | null
): ResolvedPreviewMode {
  if (artwork.previewMode && artwork.previewMode !== 'auto') {
    return artwork.previewMode;
  }
  const normalizedCat = getCategoryLabel(artwork.category);
  const categories = getGalleryCategories(settings);
  const matched = categories.find(
    (c) => c.name.toLowerCase() === normalizedCat.toLowerCase()
  );
  if (matched) return matched.defaultPreviewMode;

  const map = settings?.categoryPreviewModes || {};
  return map[normalizedCat] || map[artwork.category] || 'room';
}

export const SUPPORTED_CURRENCIES: Array<{
  code: SupportedCurrency;
  label: string;
  symbol: string;
}> = [
  { code: 'USD', label: 'USD ($)', symbol: '$' },
  { code: 'IDR', label: 'IDR (Rp)', symbol: 'Rp' },
  { code: 'SGD', label: 'SGD (S$)', symbol: 'S$' },
  { code: 'EUR', label: 'EUR (€)', symbol: '€' },
  { code: 'GBP', label: 'GBP (£)', symbol: '£' },
];

export const DEFAULT_CURRENCY_RATES: Record<SupportedCurrency, number> = {
  USD: 16000,
  IDR: 1,
  SGD: 11900,
  EUR: 17400,
  GBP: 20400,
};

export function convertIdrToCurrency(
  amountIdr: number,
  currency: SupportedCurrency = 'USD',
  rates: Partial<Record<SupportedCurrency, number>> = DEFAULT_CURRENCY_RATES
): number {
  if (currency === 'IDR') return Math.round(amountIdr || 0);
  const rate = rates[currency] || DEFAULT_CURRENCY_RATES[currency] || 16000;
  const raw = (amountIdr || 0) / rate;
  return raw >= 10 ? Math.round(raw) : Math.round(raw * 100) / 100;
}

export function convertCurrencyToIdr(
  amount: number,
  currency: SupportedCurrency = 'USD',
  rates: Partial<Record<SupportedCurrency, number>> = DEFAULT_CURRENCY_RATES
): number {
  if (currency === 'IDR') return Math.round(amount || 0);
  const rate = rates[currency] || DEFAULT_CURRENCY_RATES[currency] || 16000;
  return Math.round((amount || 0) * rate);
}

export function formatCurrencyFromIdr(
  amountIdr: number,
  currency: SupportedCurrency = 'USD',
  rates: Partial<Record<SupportedCurrency, number>> = DEFAULT_CURRENCY_RATES
): string {
  const safeIdr = Number.isFinite(amountIdr) ? amountIdr : 0;
  if (currency === 'IDR') {
    return `Rp ${Math.round(safeIdr).toLocaleString('id-ID')}`;
  }
  const rate = rates[currency] || DEFAULT_CURRENCY_RATES[currency] || 16000;
  const converted = safeIdr / rate;
  const decimals = converted > 0 && converted < 10 ? 2 : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(decimals === 0 ? Math.round(converted) : converted);

  if (currency === 'SGD') return `S$${formatted}`;
  if (currency === 'EUR') return `€${formatted}`;
  if (currency === 'GBP') return `£${formatted}`;
  return `$${formatted}`;
}

export function formatIdr(amount: number): string {
  return `Rp ${Math.round(amount || 0).toLocaleString('id-ID')}`;
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return '00:00:00';
  const totalSec = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return days > 0 ? `${days}d ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}

export const ARTWORK_STATUS_LABEL: Record<string, string> = {
  draft: 'Internal Draft',
  available: 'Available',
  in_auction: 'Live Auction',
  upcoming: 'Upcoming Auction',
  rented: 'On Rental',
  sold: 'Sold',
  archived: 'Archived',
};

export const RENTAL_STATUS_LABEL: Record<string, string> = {
  pending_approval: 'Pending Approval',
  pending_payment: 'Pending Payment',
  awaiting_payment: 'Awaiting Payment',
  dp_confirmed: 'DP Confirmed',
  paid_in_full: 'Paid in Full',
  packed: 'Packed & Ready',
  shipped: 'Shipped / In Transit',
  active: 'Active Rental',
  active_rental: 'Active Rental',
  return_inspection: 'Return Inspection',
  returned: 'Returned',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const RENTAL_PAYMENT_STATUS_LABEL: Record<string, string> = {
  unpaid: 'Unpaid',
  dp_paid: 'DP Paid',
  paid: 'Paid in Full',
  refunded: 'Refunded',
};

export const RENTAL_SHIPPING_MODE_LABEL: Record<string, string> = {
  self_courier: 'Gallery Courier / Van',
  external_cargo: 'External Fragile Cargo',
  pickup: 'Studio Self-Pickup',
};

export const AUCTION_STATUS_LABEL: Record<string, string> = {
  scheduled: 'Scheduled',
  active: 'Live',
  paused: 'Paused',
  ended: 'Ended (No Winner)',
  settled: 'Settled (Sold)',
  cancelled: 'Cancelled',
};
