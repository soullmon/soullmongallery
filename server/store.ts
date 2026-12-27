import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import mysql from 'mysql2/promise';
import { Pool as PgPool } from 'pg';
import type {
  AdminPermission,
  Artwork,
  ArtworkCategory,
  AuctionSession,
  AuditLog,
  DepositRecord,
  EditorialContent,
  FrameOption,
  GalleryCategory,
  GalleryEvent,
  NewsletterSubscriber,
  Order,
  RentalBooking,
  ResolvedPreviewMode,
  RoomWallPreset,
  SystemSettings,
  UserNotification,
} from '../shared/types';

export const DEFAULT_CATEGORIES: GalleryCategory[] = [
  { id: 'cat-paintings', name: 'Paintings', defaultPreviewMode: 'room' },
  { id: 'cat-sculptures', name: 'Sculptures & Toys', defaultPreviewMode: 'pedestal' },
  { id: 'cat-bags', name: 'Bags & Accessories', defaultPreviewMode: 'pedestal' },
  { id: 'cat-textiles', name: 'Textiles & Fabrics', defaultPreviewMode: 'room' },
  { id: 'cat-prints', name: 'Prints & Editions', defaultPreviewMode: 'room' },
  { id: 'cat-special', name: 'Special Collectibles', defaultPreviewMode: 'pedestal' },
];

export const LEGACY_CATEGORY_TO_ENGLISH: Record<string, string> = {
  Lukisan: 'Paintings',
  'Patung & Toys': 'Sculptures & Toys',
  'Tas & Aksesori': 'Bags & Accessories',
  'Tekstil & Fabric': 'Textiles & Fabrics',
  'Cetakan & Print': 'Prints & Editions',
  'Koleksi Khusus': 'Special Collectibles',
};

export const DEFAULT_CATEGORY_PREVIEW_MODES: Record<string, ResolvedPreviewMode> = Object.fromEntries(
  DEFAULT_CATEGORIES.map((c) => [c.name, c.defaultPreviewMode])
);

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

export const DEFAULT_FRAME_OPTIONS: FrameOption[] = [
  {
    id: 'none',
    name: 'No Frame (Unframed)',
    colorHex: '',
    priceIdr: 0,
    description: 'Artwork delivered unframed',
    enabled: true,
  },
  {
    id: 'walnut',
    name: 'Dark Walnut Frame',
    colorHex: '#3A2618',
    priceIdr: 500000,
    description: 'Solid dark walnut wood profile',
    enabled: true,
  },
  {
    id: 'oak',
    name: 'Natural Oak Frame',
    colorHex: '#C8A97E',
    priceIdr: 500000,
    description: 'Warm natural oak wood profile',
    enabled: true,
  },
  {
    id: 'black',
    name: 'Matte Black Frame',
    colorHex: '#1C1917',
    priceIdr: 450000,
    description: 'Sleek gallery matte black finish',
    enabled: true,
  },
  {
    id: 'gold',
    name: 'Antique Gold Frame',
    colorHex: '#B69145',
    priceIdr: 750000,
    description: 'Brushed antique gold finish',
    enabled: true,
  },
];

export interface StoredAccount {
  id: string;
  name: string;
  email: string;
  alias: string;
  role: 'owner' | 'staff' | 'buyer';
  cmsRole?: 'manager' | 'curator';
  permissions: AdminPermission[];
  passwordHash: string;
  emailVerified?: boolean;
  profileImageUrl?: string;
  bio?: string;
  socialLinks?: {
    instagram?: string;
    facebook?: string;
    tiktok?: string;
    website?: string;
  };
  createdAt: string;
}

export interface GalleryDatabase {
  artworks: Artwork[];
  auctions: AuctionSession[];
  autoBidLimits: Record<string, Record<string, number>>;
  deposits: DepositRecord[];
  orders: Order[];
  rentals?: RentalBooking[];
  editorial: EditorialContent;
  settings: SystemSettings;
  notifications: UserNotification[];
  auditLogs: AuditLog[];
  accounts: StoredAccount[];
  events?: GalleryEvent[];
  newsletterSubscribers?: NewsletterSubscriber[];
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const MEDIA_DIR = path.join(DATA_DIR, 'media');
export const COA_DIR = path.join(DATA_DIR, 'coa');
const DB_FILE = path.join(DATA_DIR, 'gallery-db.json');

function createSeedDatabase(): GalleryDatabase {
  const now = Date.now();
  const min = 60 * 1000;
  const hour = 60 * min;

  const artworks: Artwork[] = [
    {
      id: 'art-1',
      accessionNumber: 'SG-2023-001',
      title: 'Bonfirefiles',
      artist: 'Soullmon',
      category: 'Paintings',
      medium: 'Oil Paint on Linen Canvas',
      year: '2023',
      dimensions: { widthCm: 100, heightCm: 100, depthCm: 4, label: '100 × 100 × 4 cm' },
      weightKg: 6.5,
      condition: 'Mint — Studio Original, Teak Wood Frame Installed',
      edition: 'Unique Work (1/1)',
      priceIdr: 28500000,
      saleMode: 'both',
      status: 'available',
      images: ['/gallery/featured.jpeg', '/gallery/featured2.jpeg'],
      story:
        'Inspired by the dying embers of a coastal bonfire along Northern Java slowly dissolving into nocturnal blue mist. Layered palette knife strokes build thick impasto textures that catch ambient room light.',
      provenance: [
        { year: '2023', event: 'Completed at Soullmon Studio', holder: 'Soullmon Studio' },
        { year: '2024', event: 'Selected Exhibition "Layers of Light", Kemang Art Space', holder: 'Soullmon Studio' },
        { year: '2026', event: 'Released for This Season’s Curated Auction', holder: 'soullmongallery' },
      ],
      coa: {
        certificateNo: 'COA-SG-2023-001',
        issuedDate: '2023-11-14',
        signedBy: 'Soullmon (Artist & Curator)',
        verificationHash: 'SG-SHA256-8F9A21C04B',
        notes: 'Hand-signed on canvas verso with embossed studio seal and archival micro-tag.',
      },
      rental: {
        enabled: true,
        dailyRateIdr: 450000,
        weeklyRateIdr: 2200000,
        monthlyRateIdr: 4500000,
        securityDepositIdr: 3000000,
        minDays: 3,
        maxDays: 180,
        notes: 'Includes protective gallery hanging hardware. Return in original condition.',
      },
      featured: true,
      createdAt: new Date(now - 90 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 2 * hour).toISOString(),
    },
    {
      id: 'art-2',
      accessionNumber: 'SG-2024-002',
      title: 'Silent Observer',
      artist: 'Soullmon',
      category: 'Sculptures & Toys',
      medium: 'Hand-Cast Resin & Matte Acrylic',
      year: '2024',
      dimensions: { widthCm: 32, heightCm: 48, depthCm: 28, label: '32 × 48 × 28 cm' },
      weightKg: 4.8,
      condition: 'Mint — Includes Archival Wooden Box',
      edition: 'Limited Edition #02 / 05',
      priceIdr: 14500000,
      saleMode: 'both',
      status: 'available',
      images: ['/gallery/sculpt1.jpeg'],
      story:
        'Collectible figurative sculpture blending serene geometric forms with hand-layered matte acrylic pigments. Each edition bears unique hand-brushed surface detailing.',
      provenance: [
        { year: '2024', event: 'Cast and hand-painted at Jakarta Studio', holder: 'Soullmon Studio' },
        { year: '2026', event: 'Entered Limited Collectible Auction Catalog', holder: 'soullmongallery' },
      ],
      coa: {
        certificateNo: 'COA-SG-2024-002',
        issuedDate: '2024-05-20',
        signedBy: 'Soullmon',
        verificationHash: 'SG-SHA256-3D4E98A11F',
        notes: 'Serial number engraved on the sculpture base alongside archival printed certificate.',
      },
      featured: false,
      createdAt: new Date(now - 60 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 4 * hour).toISOString(),
    },
    {
      id: 'art-3',
      accessionNumber: 'SG-2024-003',
      title: 'Color Field V',
      artist: 'Soullmon',
      category: 'Paintings',
      medium: 'Oil Paint & Mineral Pigments on Belgian Linen',
      year: '2024',
      dimensions: { widthCm: 140, heightCm: 160, depthCm: 5, label: '140 × 160 × 5 cm' },
      weightKg: 11.2,
      condition: 'Mint — Ready to Hang',
      edition: 'Unique Work (1/1)',
      priceIdr: 36000000,
      saleMode: 'direct',
      status: 'available',
      images: ['/gallery/paint3.png'],
      story:
        'An exploration of contrasting color fields between deep lapis blue and warm ochre, examining spatial tension and the density of natural mineral pigments.',
      provenance: [
        { year: '2024', event: 'Created for the Color Field study series', holder: 'Soullmon Studio' },
      ],
      coa: {
        certificateNo: 'COA-SG-2024-003',
        issuedDate: '2024-09-12',
        signedBy: 'Soullmon',
        verificationHash: 'SG-SHA256-7B12C4E89A',
        notes: 'Hologrammed physical certificate and verified digital archival record.',
      },
      featured: false,
      createdAt: new Date(now - 50 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 10 * hour).toISOString(),
    },
    {
      id: 'art-4',
      accessionNumber: 'SG-2023-004',
      title: 'Dream State Tapestry',
      artist: 'Soullmon',
      category: 'Textiles & Fabrics',
      medium: 'Natural-Dyed Woven Cotton & Hand Embroidery',
      year: '2023',
      dimensions: { widthCm: 110, heightCm: 150, depthCm: 3, label: '110 × 150 × 3 cm' },
      weightKg: 3.4,
      condition: 'Mint — Mounted with Sungkai Wood Hanging Rod',
      edition: 'Unique Work (1/1)',
      priceIdr: 18500000,
      saleMode: 'direct',
      status: 'available',
      images: ['/gallery/fabric1.jpeg'],
      story:
        'Wall textile uniting traditional handloom weaving with expressive contemporary embroidery dyed in natural indigo and sappanwood.',
      provenance: [
        { year: '2023', event: 'Natural-dye collaboration in Bandung & Jakarta Studio', holder: 'Soullmon Studio' },
      ],
      coa: {
        certificateNo: 'COA-SG-2023-004',
        issuedDate: '2023-08-03',
        signedBy: 'Soullmon',
        verificationHash: 'SG-SHA256-9A2C11F50D',
        notes: 'Woven textile label hand-stitched on the reverse side of the piece.',
      },
      featured: false,
      createdAt: new Date(now - 40 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 12 * hour).toISOString(),
    },
    {
      id: 'art-5',
      accessionNumber: 'SG-2025-005',
      title: 'Urban Decay — Archival Print',
      artist: 'Soullmon',
      category: 'Prints & Editions',
      medium: 'Archival Pigment Giclée on Hahnemühle Photo Rag 308gsm',
      year: '2025',
      dimensions: { widthCm: 50, heightCm: 70, depthCm: 2, label: '50 × 70 × 2 cm' },
      weightKg: 1.8,
      condition: 'Mint — Unframed (Shipped in Archival Protective Tube)',
      edition: 'Numbered Edition 04 / 20',
      priceIdr: 4200000,
      saleMode: 'direct',
      status: 'available',
      images: ['/gallery/print1.jpeg', '/gallery/print2.jpeg'],
      story:
        'A documentary series of urban architectural fragments reworked through museum-grade pigment printing rated for over 100 years of color stability.',
      provenance: [
        { year: '2025', event: 'Printed and hand-signed at Soullmon Print Lab', holder: 'Soullmon Studio' },
      ],
      coa: {
        certificateNo: 'COA-SG-2025-005',
        issuedDate: '2025-02-18',
        signedBy: 'Soullmon',
        verificationHash: 'SG-SHA256-4E77B2D901',
        notes: 'Edition number inscribed in archival pencil with blind studio emboss.',
      },
      featured: false,
      createdAt: new Date(now - 30 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 5 * hour).toISOString(),
    },
    {
      id: 'art-6',
      accessionNumber: 'SG-2025-006',
      title: 'Nocturne Fragments',
      artist: 'Soullmon',
      category: 'Paintings',
      medium: 'Acrylic, Charcoal & Oil Pastel on Canvas',
      year: '2025',
      dimensions: { widthCm: 90, heightCm: 120, depthCm: 4, label: '90 × 120 × 4 cm' },
      weightKg: 5.9,
      condition: 'Mint — Studio Original',
      edition: 'Unique Work (1/1)',
      priceIdr: 22000000,
      saleMode: 'both',
      status: 'available',
      images: ['/gallery/paint2.jpeg'],
      story:
        'Spontaneous charcoal gestures layered beneath translucent acrylic washes capturing the nocturnal pulse of the metropolis.',
      provenance: [
        { year: '2025', event: 'Soullmon Studio Jakarta', holder: 'Soullmon Studio' },
      ],
      coa: {
        certificateNo: 'COA-SG-2025-006',
        issuedDate: '2025-11-01',
        signedBy: 'Soullmon',
        verificationHash: 'SG-SHA256-6C30F1A78E',
        notes: 'Official Certificate of Authenticity issued upon transfer of ownership.',
      },
      featured: false,
      createdAt: new Date(now - 20 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 1 * hour).toISOString(),
    },
    {
      id: 'art-7',
      accessionNumber: 'SG-2023-007',
      title: 'To You Live Again',
      artist: 'Soullmon',
      category: 'Paintings',
      medium: 'Oil Paint on Canvas',
      year: '2023',
      dimensions: { widthCm: 80, heightCm: 80, depthCm: 4, label: '80 × 80 × 4 cm' },
      weightKg: 5.2,
      condition: 'Private Collection',
      edition: 'Unique Work (1/1)',
      priceIdr: 19500000,
      saleMode: 'direct',
      status: 'sold',
      images: ['/gallery/paint1.jpeg'],
      story:
        'An early Jakarta-period painting balancing warm-cool tonal contrasts with raw spontaneous brushwork.',
      provenance: [
        { year: '2023', event: 'Created at Soullmon Studio', holder: 'Soullmon Studio' },
        { year: '2024', event: 'Acquired by Private Collector — Jakarta', holder: 'Private Collection (M. Pratama)' },
      ],
      coa: {
        certificateNo: 'COA-SG-2023-007',
        issuedDate: '2023-06-15',
        signedBy: 'Soullmon',
        verificationHash: 'SG-SHA256-1A55D9C33B',
        notes: 'Delivered with full archival provenance documentation.',
      },
      featured: false,
      createdAt: new Date(now - 120 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 30 * 24 * hour).toISOString(),
    },
  ];

  const auctions: AuctionSession[] = [];

  const editorial: EditorialContent = {
    heroTitle: 'THE EYES OF SOULLMON',
    heroSubtitle:
      'A private curated platform for original paintings, collectible sculptures, and archival editions — available through direct acquisition and certified real-time auctions.',
    heroBannerImage: '/gallery/featured.jpeg',
    featuredArtworkId: 'art-1',
    featuredBannerImage: '',
    curatorialNote:
      'Every work at soullmongallery originates from physical material exploration in our Jakarta studio. From thick impasto oil canvases to hand-cast resin sculptures, each piece includes a serialized Certificate of Authenticity (COA) and full provenance archive.',
    collectionStatement:
      'We pair transparent live bidding with anti-sniping protection and museum-grade wooden crating so every piece arrives safely in your private collection.',
    artistBio:
      'Soullmon (b. 2001, West Java) is a contemporary visual artist based in North Jakarta. His practice explores the tension between organic expressive brushwork, raw tactile matter, and architectural spatial structure. Alongside linen canvas paintings, he produces limited-edition sculptures and natural-dyed textiles.',
    artistOrigin: 'West Java, Indonesia',
    artistResidence: 'North Jakarta, Indonesia',
    artistImage: '/profile.jpeg',
    auctionRules: [
      'Auction clocks are synchronized to the central server time. Bids placed within the final 2 minutes automatically extend the closing timer by 2 minutes (anti-sniping).',
      'Lots marked Deposit Required require a verified bid bond before placing bids. Deposits are refunded in full if you do not win.',
      'Auto-Bid automatically increments your bid by the minimum step up to your configured maximum limit.',
      'Auction winners must complete settlement within 48 hours after closing; non-payment may result in forfeiture of the security deposit.',
      'Buy It Now immediately closes the auction session and secures the work for the first collector to confirm acquisition.',
    ],
    seoTitle: 'soullmongallery — Fine Art, Collectibles & Auctions',
    seoDescription:
      'Official platform for soullmongallery original paintings and collectibles with direct acquisition, auctions, and verified COA records.',
  };

  const settings: SystemSettings = {
    volumetricDivisor: 6000,
    ratePerKgIdr: 22000,
    woodenCrateBaseIdr: 250000,
    woodenCratePerM2Idr: 180000,
    insuranceRatePercent: 1.5,
    pickupAddress: 'soullmongallery Studio, Jl. Kemang Timur No. 42, North Jakarta 12730',
    galleryDomain: 'soullmongallery.com',
    studioEmail: 'studio@soullmongallery.com',
    orderEmail: 'order@soullmongallery.com',
    defaultCurrency: 'USD',
    currencyRates: {
      USD: 16000,
      IDR: 1,
      SGD: 11900,
      EUR: 17400,
      GBP: 20400,
    },
    paymentMethods: [
      {
        id: 'stripe_card',
        label: 'Credit / Debit Card & Apple Pay (USD / Global)',
        enabled: true,
        instructions: 'International Visa, Mastercard, Amex & digital card payments via Stripe.',
      },
      {
        id: 'va_bca',
        label: 'Bank Virtual Account',
        enabled: true,
        instructions: 'Automated verification via Midtrans / gallery payment gateway.',
      },
      {
        id: 'qris',
        label: 'QRIS National',
        enabled: true,
        instructions: 'Supports all major digital wallets & mobile banking up to IDR 10 million.',
      },
      {
        id: 'cc_escrow',
        label: 'Credit Card / Deposit Hold',
        enabled: true,
        instructions: 'Ideal for temporary authorization of auction security deposits (bid bond).',
      },
      {
        id: 'wire_transfer',
        label: 'Collector Bank Wire (High-Value)',
        enabled: true,
        instructions: 'Recommended for acquisitions above IDR 25 million with curator confirmation.',
      },
    ],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    categoryPreviewModes: { ...DEFAULT_CATEGORY_PREVIEW_MODES },
    roomWalls: DEFAULT_ROOM_WALLS.map((w) => ({ ...w })),
    frameOptions: DEFAULT_FRAME_OPTIONS.map((f) => ({ ...f })),
  };

  const notifications: UserNotification[] = [];

  const auditLogs: AuditLog[] = [
    {
      id: 'audit-seed-1',
      actorId: 'system',
      actorName: 'Gallery System',
      actorRole: 'system',
      action: 'INITIALIZE_CATALOG',
      targetType: 'system',
      targetId: 'seed',
      details: 'Initialized catalog with 7 artworks.',
      createdAt: new Date(now - 2 * hour).toISOString(),
    },
  ];

  return {
    artworks,
    auctions,
    autoBidLimits: {},
    deposits: [],
    orders: [],
    editorial,
    settings,
    notifications,
    auditLogs,
    accounts: [],
  };
}

function migrateIndonesianSeedToEnglish(db: GalleryDatabase): boolean {
  let changed = false;
  const seed = createSeedDatabase();

  // 1. Migrate default editorial if it still matches original Indonesian defaults
  if (
    db.editorial.heroTitle === 'Karya Orisinal Studio Soullmon' ||
    db.editorial.artistResidence === 'Jakarta Utara, Indonesia'
  ) {
    db.editorial = {
      ...seed.editorial,
      heroBannerImage: db.editorial.heroBannerImage || seed.editorial.heroBannerImage,
      featuredArtworkId: db.editorial.featuredArtworkId || '',
      featuredBannerImage: db.editorial.featuredBannerImage || '',
      artistImage: db.editorial.artistImage || seed.editorial.artistImage,
    };
    changed = true;
  }

  // 2. Migrate default seed artworks art-1..art-7 fields while preserving status/uploads
  const seedArtworkMap = new Map(seed.artworks.map((a) => [a.id, a]));
  const legacyArtworkMarkers = new Set([
    'Cat Minyak di atas Kanvas Linen',
    'Resin Cor Tangan & Akrilik Matte',
    'Cat Minyak & Pigmen Mineral di atas Linen Belgia',
    'Tenun Katun Pewarna Alami & Sulam Tangan',
    'Giclée Pigmen Arsip di atas Hahnemühle Photo Rag 308gsm',
    'Akrilik, Arang & Pastel Minyak di atas Kanvas',
    'Cat Minyak di atas Kanvas',
  ]);
  for (const art of db.artworks) {
    const enSeed = seedArtworkMap.get(art.id);
    if (enSeed && legacyArtworkMarkers.has(art.medium)) {
      art.medium = enSeed.medium;
      art.condition = enSeed.condition;
      art.edition = enSeed.edition;
      art.story = enSeed.story;
      art.provenance = enSeed.provenance;
      art.coa = {
        ...art.coa,
        signedBy: enSeed.coa.signedBy,
        notes: enSeed.coa.notes,
      };
      changed = true;
    }
  }

  // 3. Migrate default auction titles & Kolektor aliases
  const seedAuctionTitleMap = new Map<string, string>([
    ['Lelang Karya Utama — Bonfire Fade Out', 'Featured Lot Auction — Bonfire Fade Out'],
    ['Lelang Koleksi — Silent Observer #02/05', 'Collectible Auction — Silent Observer #02/05'],
    ['Jadwal Lelang Mendatang — Nocturne Fragments', 'Upcoming Auction — Nocturne Fragments'],
  ]);
  for (const auc of db.auctions) {
    const newTitle = seedAuctionTitleMap.get(auc.title);
    if (newTitle) {
      auc.title = newTitle;
      changed = true;
    }
    if (auc.highestBidderAlias && auc.highestBidderAlias.startsWith('Kolektor #')) {
      auc.highestBidderAlias = auc.highestBidderAlias.replace('Kolektor #', 'Collector #');
      changed = true;
    }
    for (const bid of auc.bids) {
      if (bid.bidderAlias && bid.bidderAlias.startsWith('Kolektor #')) {
        bid.bidderAlias = bid.bidderAlias.replace('Kolektor #', 'Collector #');
        changed = true;
      }
    }
  }

  // 4. Migrate default order text if present
  for (const ord of db.orders) {
    if (ord.buyerName && ord.buyerName.startsWith('Kolektor #')) {
      ord.buyerName = ord.buyerName.replace('Kolektor #', 'Collector #');
      changed = true;
    }
    if (ord.shippingDetails?.address === 'Menunggu konfirmasi alamat kolektor') {
      ord.shippingDetails.address = 'Awaiting collector delivery address confirmation';
      changed = true;
    }
  }

  // 5. Migrate default settings text
  if (db.settings.pickupAddress.includes('Jakarta Selatan 12730')) {
    db.settings.pickupAddress = seed.settings.pickupAddress;
    changed = true;
  }
  const seedPmMap = new Map(seed.settings.paymentMethods.map((m) => [m.id, m]));
  for (const pm of db.settings.paymentMethods) {
    const enPm = seedPmMap.get(pm.id);
    if (
      enPm &&
      (pm.label.includes('Kartu Kredit') ||
        pm.label.includes('Transfer Bank Kolektor') ||
        pm.instructions.includes('Verifikasi otomatis'))
    ) {
      pm.label = enPm.label;
      pm.instructions = enPm.instructions;
      changed = true;
    }
  }

  // 6. Migrate seed notifications & audit logs
  for (const notif of db.notifications) {
    if (notif.title === 'Lelang Karya Utama Sedang Berlangsung') {
      notif.title = 'Featured Auction Now Live';
      notif.message = 'Bidding for "Bonfire Fade Out" is currently live with anti-sniping protection and Buy It Now.';
      changed = true;
    } else if (notif.title === 'Sesi Lelang Berakhir') {
      notif.title = 'Auction Session Ended';
      notif.message = notif.message.replace('Lelang ', 'Auction for ').replace(' dimenangkan oleh Kolektor ', ' was won by Collector ').replace(' pada Rp ', ' at IDR ');
      changed = true;
    } else if (notif.title === 'Selamat! Anda Memenangkan Lelang') {
      notif.title = 'Congratulations! You Won the Auction';
      notif.message = notif.message.replace('Anda memenangkan ', 'You won ').replace(' senilai Rp ', ' for IDR ').replace('. Silakan selesaikan pelunasan & pengiriman.', '. Please complete settlement & shipping.');
      changed = true;
    } else if (notif.title === 'Lelang Segera Berakhir (< 5 Menit)') {
      notif.title = 'Auction Ending Soon (< 5 Min)';
      notif.message = notif.message.replace('Segera ajukan penawaran terakhir untuk ', 'Place your final bids soon for ').replace('Lelang Karya Utama — ', 'Featured Lot Auction — ');
      changed = true;
    }
  }

  for (const log of db.auditLogs) {
    if (log.actorName === 'Sistem Galeri') {
      log.actorName = 'Gallery System';
      log.details = 'Initialized catalog with 7 artworks and 3 curated auction sessions.';
      changed = true;
    } else if (log.actorName === 'Scheduler Lelang') {
      log.actorName = 'Auction Scheduler';
      log.details = log.details
        .replace('Lelang selesai (expired). Pemenang: Kolektor ', 'Auction settled (expired). Winner: Collector ')
        .replace(' @ Rp ', ' @ IDR ');
      changed = true;
    }
  }

  // 7. Migrate legacy Indonesian categories & ensure settings.categories exists
  if (!Array.isArray(db.settings.categories) || db.settings.categories.length === 0) {
    const legacyModes = db.settings.categoryPreviewModes || {};
    db.settings.categories = DEFAULT_CATEGORIES.map((c) => {
      const legacyKey = Object.entries(LEGACY_CATEGORY_TO_ENGLISH).find(
        ([, en]) => en === c.name
      )?.[0];
      const overrideMode =
        legacyModes[c.name] || (legacyKey ? legacyModes[legacyKey] : undefined);
      return {
        ...c,
        defaultPreviewMode: overrideMode || c.defaultPreviewMode,
      };
    });
    changed = true;
  }

  for (const art of db.artworks) {
    const mapped = LEGACY_CATEGORY_TO_ENGLISH[art.category];
    if (mapped) {
      art.category = mapped;
      changed = true;
    }
  }

  // 8. Ensure settings.roomWalls uses latest uploaded default walls when untouched
  const hasLegacyBuiltinWalls =
    Array.isArray(db.settings.roomWalls) &&
    db.settings.roomWalls.some(
      (w) =>
        w.imageUrl === 'builtin:living_room' ||
        w.imageUrl === 'builtin:bedroom' ||
        w.imageUrl === 'builtin:museum'
    );
  if (
    !Array.isArray(db.settings.roomWalls) ||
    db.settings.roomWalls.length === 0 ||
    hasLegacyBuiltinWalls
  ) {
    db.settings.roomWalls = DEFAULT_ROOM_WALLS.map((w) => ({ ...w }));
    for (const art of db.artworks) {
      if (art.previewSettings?.defaultWallPreset === 'living_room') {
        art.previewSettings.defaultWallPreset = 'museum';
      }
    }
    changed = true;
  }

  // 8b. Seed default frameOptions if not yet configured
  if (!Array.isArray(db.settings.frameOptions)) {
    db.settings.frameOptions = DEFAULT_FRAME_OPTIONS.map((f) => ({ ...f }));
    changed = true;
  }

  // 9. Remove legacy seeded synthetic auctions (auc-1, auc-2, auc-3) & any synthetic bidder records
  const seedAuctionIds = new Set(['auc-1', 'auc-2', 'auc-3']);
  const removedAuctionIds = new Set(
    db.auctions.filter((a) => seedAuctionIds.has(a.id)).map((a) => a.id)
  );
  if (removedAuctionIds.size > 0) {
    db.auctions = db.auctions.filter((a) => !removedAuctionIds.has(a.id));
    for (const id of removedAuctionIds) {
      if (db.autoBidLimits && db.autoBidLimits[id]) {
        delete db.autoBidLimits[id];
      }
    }
    db.orders = db.orders.filter(
      (o) =>
        !(o.auctionId && removedAuctionIds.has(o.auctionId)) &&
        !o.buyerId.startsWith('seed-collector-')
    );
    db.deposits = db.deposits.filter(
      (d) =>
        !removedAuctionIds.has(d.auctionId) &&
        !d.userId.startsWith('seed-collector-')
    );
    db.notifications = db.notifications.filter(
      (n) =>
        n.id !== 'notif-1' &&
        !(n.auctionId && removedAuctionIds.has(n.auctionId))
    );
    for (const art of db.artworks) {
      const hasRealAuction = db.auctions.some(
        (a) =>
          a.artworkId === art.id &&
          (a.status === 'active' || a.status === 'scheduled' || a.status === 'paused')
      );
      if (!hasRealAuction && (art.status === 'in_auction' || art.status === 'upcoming')) {
        art.status = 'available';
        if (art.saleMode === 'auction') art.saleMode = 'both';
      } else if (!hasRealAuction && art.id === 'art-1' && art.status === 'sold') {
        const hasRealPaidOrder = db.orders.some((o) => o.artworkId === 'art-1');
        if (!hasRealPaidOrder) {
          art.status = 'available';
          if (art.saleMode === 'auction') art.saleMode = 'both';
        }
      }
    }
    changed = true;
  }

  // 10. Configure primary domain soullmongallery.com, owner email we@soullmongallery.com, and aliases
  if (!db.settings.galleryDomain || db.settings.galleryDomain === 'soullmongallery.id') {
    db.settings.galleryDomain = 'soullmongallery.com';
    changed = true;
  }
  if (!db.settings.studioEmail || db.settings.studioEmail.endsWith('@soullmongallery.id')) {
    db.settings.studioEmail = 'studio@soullmongallery.com';
    changed = true;
  }
  if (!db.settings.orderEmail || db.settings.orderEmail.endsWith('@soullmongallery.id')) {
    db.settings.orderEmail = 'order@soullmongallery.com';
    changed = true;
  }
  for (const acc of db.accounts) {
    if (acc.role === 'owner' && acc.email === 'owner@soullmongallery.id') {
      acc.email = 'we@soullmongallery.com';
      changed = true;
    }
  }

  // 11. Ensure defaultCurrency (USD) and currencyRates exist
  if (!db.settings.defaultCurrency) {
    db.settings.defaultCurrency = 'USD';
    changed = true;
  }
  if (!db.settings.currencyRates || !db.settings.currencyRates.USD) {
    db.settings.currencyRates = {
      USD: 16000,
      IDR: 1,
      SGD: 11900,
      EUR: 17400,
      GBP: 20400,
      ...(db.settings.currencyRates || {}),
    };
    changed = true;
  }

  // 12. Ensure stripe_card payment option exists for USD/global checkout
  if (
    Array.isArray(db.settings.paymentMethods) &&
    !db.settings.paymentMethods.some((p) => p.id === 'stripe_card')
  ) {
    db.settings.paymentMethods.unshift({
      id: 'stripe_card',
      label: 'Credit / Debit Card & Apple Pay (USD / Global)',
      enabled: true,
      instructions: 'International Visa, Mastercard, Amex & digital card payments via Stripe.',
    });
    changed = true;
  }

  return changed;
}

type SqlDriver =
  | { kind: 'json' }
  | { kind: 'mysql'; pool: mysql.Pool }
  | { kind: 'postgres'; pool: PgPool };

let dbInstance: GalleryDatabase | null = null;
let sqlDriver: SqlDriver = { kind: 'json' };
let storageStatus: { mode: 'mysql' | 'postgres' | 'json'; detail: string } = {
  mode: 'json',
  detail: 'Local JSON store (data/gallery-db.json)',
};
const auctionLocks = new Map<string, Promise<unknown>>();
let dbWriteQueue: Promise<void> = Promise.resolve();

function resolveSqlConfig(): {
  kind: 'mysql' | 'postgres';
  connectionString?: string;
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  ssl?: boolean;
} | null {
  const url = (process.env.DATABASE_URL || process.env.MYSQL_URL || '').trim();
  const ssl = process.env.DB_SSL === 'true';

  if (url) {
    if (url.startsWith('postgres://') || url.startsWith('postgresql://')) {
      return { kind: 'postgres', connectionString: url, ssl };
    }
    if (url.startsWith('mysql://') || url.startsWith('mariadb://')) {
      return { kind: 'mysql', connectionString: url, ssl };
    }
  }

  const host = (process.env.DB_HOST || process.env.MYSQL_HOST || '').trim();
  const database = (process.env.DB_NAME || process.env.MYSQL_DATABASE || '').trim();
  const user = (process.env.DB_USER || process.env.MYSQL_USER || '').trim();
  const password = process.env.DB_PASSWORD ?? process.env.MYSQL_PASSWORD ?? '';
  const dbType = (process.env.DB_TYPE || '').trim().toLowerCase();
  const rawPort = Number(process.env.DB_PORT || process.env.MYSQL_PORT);

  if (host && database && user) {
    const kind: 'mysql' | 'postgres' =
      dbType === 'postgres' || dbType === 'postgresql' || rawPort === 5432
        ? 'postgres'
        : 'mysql';
    const port =
      Number.isFinite(rawPort) && rawPort > 0
        ? Math.floor(rawPort)
        : kind === 'postgres'
          ? 5432
          : 3306;
    return { kind, host, port, user, password, database, ssl };
  }

  return null;
}

function hydrateAndMigrateDb(parsed: GalleryDatabase): { db: GalleryDatabase; migrated: boolean } {
  const migrated = migrateIndonesianSeedToEnglish(parsed);
  if (parsed.editorial.featuredArtworkId === undefined) {
    parsed.editorial.featuredArtworkId = '';
  }
  if (parsed.editorial.featuredBannerImage === undefined) {
    parsed.editorial.featuredBannerImage = '';
  }
  if (!Array.isArray(parsed.rentals)) {
    parsed.rentals = [];
  }
  parsed.settings.categoryPreviewModes = Object.fromEntries(
    (parsed.settings.categories || DEFAULT_CATEGORIES).map((c) => [c.name, c.defaultPreviewMode])
  );
  return { db: parsed, migrated };
}

function readLocalJsonDb(): GalleryDatabase | null {
  try {
    if (!fs.existsSync(DB_FILE)) return null;
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as GalleryDatabase;
    const { db } = hydrateAndMigrateDb(parsed);
    return db;
  } catch {
    return null;
  }
}

async function persistSqlState(driver: SqlDriver, db: GalleryDatabase): Promise<void> {
  const jsonPayload = JSON.stringify(db);
  if (driver.kind === 'mysql') {
    await driver.pool.execute(
      `INSERT INTO soullmon_gallery_store (id, payload, updated_at)
       VALUES (?, ?, NOW(3))
       ON DUPLICATE KEY UPDATE payload = VALUES(payload), updated_at = NOW(3)`,
      ['primary', jsonPayload]
    );
  } else if (driver.kind === 'postgres') {
    await driver.pool.query(
      `INSERT INTO soullmon_gallery_store (id, payload, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
      ['primary', jsonPayload]
    );
  }
}

export function getStorageStatus() {
  return storageStatus;
}

export async function initStore(): Promise<GalleryDatabase> {
  const cfg = resolveSqlConfig();
  if (!cfg) {
    return loadDb();
  }

  try {
    if (cfg.kind === 'mysql') {
      const pool = cfg.connectionString
        ? mysql.createPool({
            uri: cfg.connectionString,
            waitForConnections: true,
            connectionLimit: 5,
            ssl: cfg.ssl ? { rejectUnauthorized: false } : undefined,
          })
        : mysql.createPool({
            host: cfg.host,
            port: cfg.port,
            user: cfg.user,
            password: cfg.password,
            database: cfg.database,
            waitForConnections: true,
            connectionLimit: 5,
            ssl: cfg.ssl ? { rejectUnauthorized: false } : undefined,
          });

      await pool.execute(
        `CREATE TABLE IF NOT EXISTS soullmon_gallery_store (
          id VARCHAR(64) NOT NULL PRIMARY KEY,
          payload LONGTEXT NOT NULL,
          updated_at DATETIME(3) NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
      );
      await pool.execute(
        `CREATE TABLE IF NOT EXISTS soullmon_gallery_media (
          filename VARCHAR(128) NOT NULL PRIMARY KEY,
          mime_type VARCHAR(64) NOT NULL,
          data LONGBLOB NOT NULL,
          updated_at DATETIME(3) NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
      );

      const [rows] = await pool.execute(
        'SELECT payload FROM soullmon_gallery_store WHERE id = ? LIMIT 1',
        ['primary']
      );
      const list = Array.isArray(rows) ? (rows as Array<{ payload?: string }>) : [];
      sqlDriver = { kind: 'mysql', pool };
      storageStatus = {
        mode: 'mysql',
        detail: `MySQL connected (${cfg.host || 'URI'}:${cfg.port || 3306}/${cfg.database || ''})`,
      };

      if (list[0]?.payload) {
        const parsed = JSON.parse(list[0].payload) as GalleryDatabase;
        const { db, migrated } = hydrateAndMigrateDb(parsed);
        dbInstance = db;
        if (migrated) {
          await persistSqlState(sqlDriver, db);
        }
      } else {
        const initial = readLocalJsonDb() || createSeedDatabase();
        dbInstance = initial;
        await persistSqlState(sqlDriver, initial);
      }

      persistDbSync(dbInstance);
      console.log(`[Store] ${storageStatus.detail}`);
      return dbInstance;
    } else {
      const pool = cfg.connectionString
        ? new PgPool({
            connectionString: cfg.connectionString,
            max: 5,
            ssl: cfg.ssl ? { rejectUnauthorized: false } : undefined,
          })
        : new PgPool({
            host: cfg.host,
            port: cfg.port,
            user: cfg.user,
            password: cfg.password,
            database: cfg.database,
            max: 5,
            ssl: cfg.ssl ? { rejectUnauthorized: false } : undefined,
          });

      await pool.query(
        `CREATE TABLE IF NOT EXISTS soullmon_gallery_store (
          id VARCHAR(64) PRIMARY KEY,
          payload TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`
      );
      await pool.query(
        `CREATE TABLE IF NOT EXISTS soullmon_gallery_media (
          filename VARCHAR(128) PRIMARY KEY,
          mime_type VARCHAR(64) NOT NULL,
          data BYTEA NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`
      );

      const res = await pool.query<{ payload: string }>(
        'SELECT payload FROM soullmon_gallery_store WHERE id = $1 LIMIT 1',
        ['primary']
      );
      sqlDriver = { kind: 'postgres', pool };
      storageStatus = {
        mode: 'postgres',
        detail: `PostgreSQL connected (${cfg.host || 'URI'}:${cfg.port || 5432}/${cfg.database || ''})`,
      };

      if (res.rows[0]?.payload) {
        const parsed = JSON.parse(res.rows[0].payload) as GalleryDatabase;
        const { db, migrated } = hydrateAndMigrateDb(parsed);
        dbInstance = db;
        if (migrated) {
          await persistSqlState(sqlDriver, db);
        }
      } else {
        const initial = readLocalJsonDb() || createSeedDatabase();
        dbInstance = initial;
        await persistSqlState(sqlDriver, initial);
      }

      persistDbSync(dbInstance);
      console.log(`[Store] ${storageStatus.detail}`);
      return dbInstance;
    }
  } catch (err) {
    console.error(
      '[Store] Failed to connect to configured SQL database; falling back to local JSON store:',
      err instanceof Error ? err.message : err
    );
    sqlDriver = { kind: 'json' };
    storageStatus = {
      mode: 'json',
      detail: 'Fallback to local JSON store (SQL connection failed)',
    };
    return loadDb();
  }
}

export function loadDb(): GalleryDatabase {
  if (dbInstance) return dbInstance;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as GalleryDatabase;
      const { db, migrated } = hydrateAndMigrateDb(parsed);
      dbInstance = db;
      if (migrated) {
        persistDbSync(dbInstance);
      }
      return dbInstance;
    }
  } catch (err) {
    console.warn('[Store] Failed to load DB file, recreating seed:', err);
  }
  dbInstance = createSeedDatabase();
  persistDbSync(dbInstance);
  return dbInstance;
}

export function persistDbSync(db: GalleryDatabase): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error('[Store] Failed to save DB:', err);
  }
}

export function saveDb(): Promise<void> {
  const db = loadDb();
  dbWriteQueue = dbWriteQueue.then(async () => {
    persistDbSync(db);
    if (sqlDriver.kind !== 'json') {
      try {
        await persistSqlState(sqlDriver, db);
      } catch (err) {
        console.error('[Store] Failed to persist state to SQL database:', err);
      }
    }
  });
  return dbWriteQueue;
}

export async function saveMediaBlob(
  filename: string,
  mimeType: string,
  data: Buffer
): Promise<{ ok: boolean; error?: string }> {
  if (sqlDriver.kind === 'mysql') {
    try {
      await sqlDriver.pool.execute(
        `INSERT INTO soullmon_gallery_media (filename, mime_type, data, updated_at)
         VALUES (?, ?, ?, NOW(3))
         ON DUPLICATE KEY UPDATE mime_type = VALUES(mime_type), data = VALUES(data), updated_at = NOW(3)`,
        [filename, mimeType, data]
      );
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Database media write failed.';
      console.error('[Store] Failed to persist media blob to MySQL:', err);
      return { ok: false, error: message };
    }
  } else if (sqlDriver.kind === 'postgres') {
    try {
      await sqlDriver.pool.query(
        `INSERT INTO soullmon_gallery_media (filename, mime_type, data, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (filename) DO UPDATE SET mime_type = EXCLUDED.mime_type, data = EXCLUDED.data, updated_at = NOW()`,
        [filename, mimeType, data]
      );
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Database media write failed.';
      console.error('[Store] Failed to persist media blob to PostgreSQL:', err);
      return { ok: false, error: message };
    }
  }
  return { ok: true };
}

function toNodeBuffer(value: unknown): Buffer | null {
  if (!value) return null;
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  return null;
}

export async function readMediaBlob(
  filename: string
): Promise<{ data: Buffer; mimeType: string } | null> {
  if (sqlDriver.kind === 'mysql') {
    try {
      const [rows] = await sqlDriver.pool.execute(
        'SELECT mime_type, data FROM soullmon_gallery_media WHERE filename = ? LIMIT 1',
        [filename]
      );
      const list = Array.isArray(rows)
        ? (rows as Array<{ mime_type?: string; data?: unknown }>)
        : [];
      const row = list[0];
      const buf = toNodeBuffer(row?.data);
      if (buf && buf.length > 0) {
        return { data: buf, mimeType: row?.mime_type || 'application/octet-stream' };
      }
    } catch (err) {
      console.error('[Store] Failed to read media blob from MySQL:', err);
    }
  } else if (sqlDriver.kind === 'postgres') {
    try {
      const res = await sqlDriver.pool.query<{ mime_type: string; data: unknown }>(
        'SELECT mime_type, data FROM soullmon_gallery_media WHERE filename = $1 LIMIT 1',
        [filename]
      );
      const row = res.rows[0];
      const buf = toNodeBuffer(row?.data);
      if (buf && buf.length > 0) {
        return { data: buf, mimeType: row?.mime_type || 'application/octet-stream' };
      }
    } catch (err) {
      console.error('[Store] Failed to read media blob from PostgreSQL:', err);
    }
  }
  return null;
}

export function withAuctionLock<T>(auctionId: string, task: () => Promise<T> | T): Promise<T> {
  const previous = auctionLocks.get(auctionId) || Promise.resolve();
  const next = previous.then(
    () => task(),
    () => task()
  );
  auctionLocks.set(
    auctionId,
    next.catch(() => undefined)
  );
  return next;
}
