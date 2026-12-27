export type ArtworkStatus =
  | 'draft'
  | 'available'
  | 'in_auction'
  | 'upcoming'
  | 'rented'
  | 'sold'
  | 'archived';

export type SaleMode = 'direct' | 'auction' | 'both' | 'rent';

export type ArtworkCategory = string;

export type ResolvedPreviewMode = 'room' | 'pedestal' | 'none';
export type ArtworkPreviewMode = 'auto' | ResolvedPreviewMode;

export interface GalleryCategory {
  id: string;
  name: string;
  defaultPreviewMode: ResolvedPreviewMode;
}

export interface RoomWallPreset {
  id: string;
  label: string;
  imageUrl: string;
  defaultX?: number;
  defaultY?: number;
  defaultWidthCm?: number;
}

export interface ArtworkPreviewSettings {
  defaultWallPreset?: string;
  defaultPedestalPreset?: 'pedestal' | 'table' | 'vitrine';
  defaultWallWidthCm?: number;
  defaultSurfaceWidthCm?: number;
  defaultFrameTone?: 'walnut' | 'oak' | 'none';
  allowCustomUpload?: boolean;
  allowDimensionControls?: boolean;
  allowFrameSelection?: boolean;
}

export interface ProvenanceEntry {
  year: string;
  event: string;
  holder: string;
}

export interface CertificateOfAuthenticity {
  certificateNo: string;
  issuedDate: string;
  signedBy: string;
  verificationHash: string;
  notes: string;
  documentUrl?: string;
  documentMimeType?: string;
}

export interface ArtworkDimensions {
  widthCm: number;
  heightCm: number;
  depthCm: number;
  label: string;
}

export interface ArtworkRentalConfig {
  enabled: boolean;
  dailyRateIdr: number;
  weeklyRateIdr?: number;
  monthlyRateIdr: number;
  securityDepositIdr: number;
  minDays: number;
  maxDays?: number;
  notes?: string;
}

export interface Artwork {
  id: string;
  accessionNumber: string;
  title: string;
  artist: string;
  category: ArtworkCategory;
  medium: string;
  year: string;
  dimensions: ArtworkDimensions;
  weightKg: number;
  condition: string;
  edition: string;
  priceIdr: number;
  saleMode: SaleMode;
  status: ArtworkStatus;
  stockQuantity?: number;
  images: string[];
  story: string;
  provenance: ProvenanceEntry[];
  coa: CertificateOfAuthenticity;
  previewMode?: ArtworkPreviewMode;
  previewImageUrl?: string;
  previewSettings?: ArtworkPreviewSettings;
  rental?: ArtworkRentalConfig;
  featured: boolean;
  signatureStyle?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AuctionStatus =
  | 'scheduled'
  | 'active'
  | 'paused'
  | 'ended'
  | 'settled'
  | 'cancelled';

export interface BidRecord {
  id: string;
  auctionId: string;
  bidderId: string;
  bidderAlias: string;
  amount: number;
  isAutoBid: boolean;
  createdAt: string;
}

export interface AuctionSession {
  id: string;
  artworkId: string;
  title: string;
  status: AuctionStatus;
  startTime: string;
  endTime: string;
  originalEndTime: string;
  openingBid: number;
  bidIncrement: number;
  reservePrice: number;
  buyItNowPrice: number | null;
  buyItNowEnabled: boolean;
  requireDeposit: boolean;
  depositAmount: number;
  antiSnipeWindowSec: number;
  antiSnipeExtendSec: number;
  extensionsCount: number;
  currentBid: number;
  highestBidderId: string | null;
  highestBidderAlias: string | null;
  bidCount: number;
  winnerOrderId?: string;
  bids: BidRecord[];
  endingSoonNotified?: boolean;
}

export type DepositStatus = 'pending' | 'held' | 'refunded' | 'forfeited' | 'applied';

export interface DepositRecord {
  id: string;
  auctionId: string;
  artworkTitle: string;
  userId: string;
  userName: string;
  userEmail: string;
  amount: number;
  status: DepositStatus;
  paymentRef: string;
  createdAt: string;
  updatedAt: string;
}

export type ShippingMethod = 'cargo_volumetric' | 'self_pickup';

export interface ShippingQuote {
  method: ShippingMethod;
  destinationCity: string;
  volumetricWeightKg: number;
  actualWeightKg: number;
  chargeableWeightKg: number;
  baseShippingCost: number;
  woodenCrateSelected: boolean;
  woodenCrateCost: number;
  insuranceSelected: boolean;
  insuranceCost: number;
  totalShippingCost: number;
}

export interface Order {
  id: string;
  orderCode: string;
  type: 'direct_buy' | 'auction_win';
  artworkId: string;
  artworkTitle: string;
  artworkImage: string;
  auctionId?: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  itemPrice: number;
  selectedFrame?: SelectedFrameInfo;
  framePrice?: number;
  depositApplied: number;
  shippingMethod: ShippingMethod;
  shippingDetails: {
    destinationCity: string;
    address: string;
    volumetricWeightKg: number;
    actualWeightKg: number;
    chargeableWeightKg: number;
    baseShippingCost: number;
    woodenCrateSelected: boolean;
    woodenCrateCost: number;
    insuranceSelected: boolean;
    insuranceCost: number;
    pickupDate?: string;
    pickupSlot?: string;
  };
  totalAmount: number;
  paymentStatus: 'pending' | 'dp_paid' | 'paid' | 'failed' | 'refunded';
  fulfillmentStatus:
    | 'awaiting_payment'
    | 'crating'
    | 'packed'
    | 'ready_for_pickup'
    | 'shipped'
    | 'completed';
  trackingNumber?: string;
  paymentMethod: string;
  paymentGatewayRef: string;
  paymentStage?: RentalPaymentStage;
  amountPaidIdr?: number;
  remainingBalanceIdr?: number;
  balanceDueDate?: string;
  proofUrl?: string;
  proofUploadedAt?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  shippingMode?: RentalShippingMode;
  courierName?: string;
  trackingNotes?: string;
  etaText?: string;
  preShipPhotos?: string[];
  shippedAt?: string;
  paymentExpiresAt?: string;
  autoExpired?: boolean;
  stockReserved?: boolean;
  buyerComment?: string;
  buyerCommentAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type RentalStatus =
  | 'pending_approval'
  | 'pending_payment'
  | 'awaiting_payment'
  | 'dp_confirmed'
  | 'paid_in_full'
  | 'packed'
  | 'shipped'
  | 'active'
  | 'active_rental'
  | 'return_inspection'
  | 'returned'
  | 'completed'
  | 'cancelled';

export type RentalPaymentStage = 'dp' | 'full';
export type RentalShippingMode = 'self_courier' | 'external_cargo' | 'pickup';

export interface RentalQuote {
  artworkId: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  billingMode: 'daily' | 'weekly' | 'monthly';
  rentalFeeIdr: number;
  securityDepositIdr: number;
  shippingMethod: ShippingMethod;
  destinationCity: string;
  shippingCostIdr: number;
  totalDueIdr: number;
}

export interface RentalBooking {
  id: string;
  rentalCode: string;
  artworkId: string;
  artworkTitle: string;
  artworkImage: string;
  accessionNumber: string;
  renterId: string;
  renterName: string;
  renterEmail: string;
  renterPhone: string;
  organization?: string;
  eventType?: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  billingMode: 'daily' | 'weekly' | 'monthly';
  rentalFeeIdr: number;
  securityDepositIdr: number;
  shippingMethod: ShippingMethod;
  destinationCity: string;
  deliveryAddress: string;
  shippingCostIdr: number;
  totalDueIdr: number;
  status: RentalStatus;
  paymentStatus: 'unpaid' | 'dp_paid' | 'paid' | 'refunded';
  depositStatus: 'pending' | 'held' | 'refunded' | 'forfeited';
  paymentMethod?: 'bank_transfer';
  paymentStage?: RentalPaymentStage;
  amountPaidIdr?: number;
  remainingBalanceIdr?: number;
  balanceDueDate?: string;
  proofUrl?: string;
  proofUploadedAt?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  shippingMode?: RentalShippingMode;
  courierName?: string;
  trackingCode?: string;
  trackingNotes?: string;
  etaText?: string;
  preShipPhotos?: string[];
  returnPhotos?: string[];
  shippedAt?: string;
  notes?: string;
  adminNotes?: string;
  paymentExpiresAt?: string;
  autoExpired?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EditorialContent {
  heroTitle: string;
  heroSubtitle: string;
  heroBannerImage: string;
  featuredArtworkId?: string;
  featuredBannerImage?: string;
  curatorialNote: string;
  collectionStatement: string;
  artistBio: string;
  artistOrigin: string;
  artistResidence: string;
  artistImage: string;
  auctionRules: string[];
  seoTitle: string;
  seoDescription: string;
}

export interface PaymentMethodConfig {
  id: string;
  label: string;
  enabled: boolean;
  instructions: string;
}

export type SupportedCurrency = 'USD' | 'IDR' | 'SGD' | 'EUR' | 'GBP';

export interface PaymentCapabilities {
  stripeConfigured: boolean;
  midtransConfigured: boolean;
  smtpConfigured: boolean;
  liveGatewayAvailable: boolean;
}

export interface ReadinessReport {
  storageMode: 'mysql' | 'postgres' | 'json';
  storageDetail: string;
  ownerConfigured: boolean;
  stripeConfigured: boolean;
  midtransConfigured: boolean;
  smtpConfigured: boolean;
  webhookSecretConfigured: boolean;
  appUrl: string;
}

export interface SystemSettings {
  volumetricDivisor: number;
  ratePerKgIdr: number;
  woodenCrateBaseIdr: number;
  woodenCratePerM2Idr: number;
  insuranceRatePercent: number;
  pickupAddress: string;
  galleryDomain?: string;
  studioEmail?: string;
  orderEmail?: string;
  defaultCurrency?: SupportedCurrency;
  currencyRates?: Record<SupportedCurrency, number>;
  paymentMethods: PaymentMethodConfig[];
  categories: GalleryCategory[];
  categoryPreviewModes?: Record<string, ResolvedPreviewMode>;
  roomWalls?: RoomWallPreset[];
  bankTransfer?: {
    bankName: string;
    accountNumber: string;
    accountHolder: string;
    whatsappNumber?: string;
    instructions?: string;
  };
  defaultRentalDpPercent?: number;
  socialLinks?: GallerySocialLinks;
  frameOptions?: FrameOption[];
}

export interface FrameOption {
  id: string;
  name: string;
  colorHex?: string;
  priceIdr: number;
  description?: string;
  enabled: boolean;
}

export interface SelectedFrameInfo {
  id: string;
  name: string;
  colorHex?: string;
  priceIdr: number;
}

export interface GallerySocialLinks {
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  youtube?: string;
  x?: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  createdAt: string;
}

export type GalleryEventStatus = 'upcoming' | 'ongoing' | 'past';

export interface GalleryEvent {
  id: string;
  title: string;
  status: GalleryEventStatus;
  startDate: string;
  endDate?: string;
  location: string;
  description: string;
  imageUrl?: string;
  externalUrl?: string;
  linkedArtworkIds?: string[];
  featured?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserNotification {
  id: string;
  userId: string;
  type: 'outbid' | 'ending_soon' | 'won' | 'lost' | 'deposit' | 'order' | 'system';
  title: string;
  message: string;
  artworkId?: string;
  auctionId?: string;
  orderId?: string;
  read: boolean;
  createdAt: string;
}

export type AdminPermission = 'catalog' | 'auctions' | 'editorial' | 'orders' | 'settings';

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: 'owner' | 'staff' | 'buyer' | 'system';
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface StaffAccount {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'staff';
  cmsRole?: 'manager' | 'curator';
  permissions: AdminPermission[];
  createdAt: string;
}

export interface CollectorAccount {
  id: string;
  name: string;
  email: string;
  alias: string;
  emailVerified: boolean;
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

export interface AuthSessionUser {
  id: string;
  name: string;
  email: string;
  alias?: string;
  role: 'owner' | 'staff' | 'buyer';
  permissions: AdminPermission[];
  profileImageUrl?: string;
  bio?: string;
  socialLinks?: {
    instagram?: string;
    facebook?: string;
    tiktok?: string;
    website?: string;
  };
}

export interface PublicCollectorEntry {
  id: string;
  collectorName: string;
  collectorAvatarUrl?: string;
  collectorComment?: string;
  collectorCommentAt?: string;
  city?: string;
  artworkId: string;
  artworkTitle: string;
  artworkYear: string;
  artworkImage: string;
  accessionNumber: string;
  acquisitionType: 'direct_buy' | 'auction_win';
  acquiredYear: string;
  acquiredAt?: string;
  certificateNo: string;
}

