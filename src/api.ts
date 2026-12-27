import type {
  Artwork,
  AuctionSession,
  AuditLog,
  AuthSessionUser,
  CollectorAccount,
  DepositRecord,
  EditorialContent,
  GalleryCategory,
  GalleryEvent,
  Order,
  PaymentCapabilities,
  PublicCollectorEntry,
  ReadinessReport,
  RentalBooking,
  RentalPaymentStage,
  RentalQuote,
  RentalShippingMode,
  RentalStatus,
  ResolvedPreviewMode,
  RoomWallPreset,
  ShippingMethod,
  ShippingQuote,
  StaffAccount,
  SupportedCurrency,
  SystemSettings,
  UserNotification,
} from '../shared/types';

export interface PublicAuction extends Omit<AuctionSession, 'reservePrice'> {
  reserveMet: boolean;
  myAutoBidMax: number | null;
}

export interface BootstrapResponse {
  artworks: Artwork[];
  auctions: PublicAuction[];
  collectors: PublicCollectorEntry[];
  events?: GalleryEvent[];
  editorial: EditorialContent;
  settings: SystemSettings;
  paymentCapabilities?: PaymentCapabilities;
  serverTime: number;
}

export interface BuyerOverviewResponse {
  deposits: DepositRecord[];
  orders: Order[];
  rentals?: RentalBooking[];
  notifications: UserNotification[];
  myAutoBids: Record<string, number>;
}

export interface AdminOverviewResponse {
  artworks: Artwork[];
  auctions: AuctionSession[];
  deposits: DepositRecord[];
  orders: Order[];
  rentals?: RentalBooking[];
  events?: GalleryEvent[];
  editorial: EditorialContent;
  settings: SystemSettings;
  auditLogs: AuditLog[];
  staffAccounts: StaffAccount[];
  buyerAccounts?: CollectorAccount[];
  readiness?: ReadinessReport;
  serverTime: number;
}

const ADMIN_TOKEN_STORAGE_KEY = 'soullmon_admin_session';
const BUYER_TOKEN_STORAGE_KEY = 'soullmon_buyer_session';

const readStoredToken = (key: string): string | null => {
  try {
    const token = localStorage.getItem(key);
    return token?.trim() || null;
  } catch {
    return null;
  }
};

const storeToken = (key: string, token: string | null): void => {
  try {
    if (token) {
      localStorage.setItem(key, token);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // The session can still work in memory when browser storage is unavailable.
  }
};

let adminTokenInMemory: string | null = readStoredToken(ADMIN_TOKEN_STORAGE_KEY);
let buyerTokenInMemory: string | null = readStoredToken(BUYER_TOKEN_STORAGE_KEY);

export function setAdminToken(token: string | null): void {
  adminTokenInMemory = token;
  storeToken(ADMIN_TOKEN_STORAGE_KEY, token);
}

export function setBuyerToken(token: string | null): void {
  buyerTokenInMemory = token;
  storeToken(BUYER_TOKEN_STORAGE_KEY, token);
}

export function getActiveToken(preferAdmin = false): string | null {
  if (preferAdmin) return adminTokenInMemory || buyerTokenInMemory;
  return buyerTokenInMemory || adminTokenInMemory;
}

async function apiRequest<T>(
  url: string,
  options: RequestInit & { tokenMode?: 'buyer' | 'admin' | 'none' } = {}
): Promise<T> {
  const { tokenMode = 'buyer', headers, ...rest } = options;
  const reqHeaders = new Headers(headers);
  if (!reqHeaders.has('Content-Type') && rest.body) {
    reqHeaders.set('Content-Type', 'application/json');
  }

  if (tokenMode === 'admin' && adminTokenInMemory) {
    reqHeaders.set('Authorization', `Bearer ${adminTokenInMemory}`);
  } else if (tokenMode === 'buyer') {
    const t = buyerTokenInMemory || adminTokenInMemory;
    if (t) reqHeaders.set('Authorization', `Bearer ${t}`);
  }

  const res = await fetch(url, { ...rest, headers: reqHeaders });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  bootstrap: () => apiRequest<BootstrapResponse>('/api/bootstrap'),

  verifyCoa: (certNo: string) =>
    apiRequest<{
      verified: boolean;
      accessionNumber: string;
      title: string;
      artist: string;
      year: string;
      medium: string;
      dimensions: string;
      coa: Artwork['coa'];
      provenance: Artwork['provenance'];
    }>(`/api/coa/${encodeURIComponent(certNo)}`, { tokenMode: 'none' }),

  calculateShipping: (payload: {
    artworkId?: string;
    artworkIds?: string[];
    method: ShippingMethod;
    destinationCity: string;
    woodenCrateSelected: boolean;
    insuranceSelected: boolean;
    declaredValue?: number;
  }) =>
    apiRequest<ShippingQuote>('/api/shipping/calculate', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'none',
    }),

  subscribeNewsletter: (email: string) =>
    apiRequest<{ subscribed: boolean; alreadySubscribed: boolean }>('/api/newsletter', {
      method: 'POST',
      body: JSON.stringify({ email }),
      tokenMode: 'none',
    }),

  getAuthStatus: (preferAdmin = false) =>
    apiRequest<{
      ownerConfigured: boolean;
      envPasscodeActive: boolean;
      user: AuthSessionUser | null;
    }>('/api/auth/status', { tokenMode: preferAdmin ? 'admin' : 'buyer' }),

  setupOwner: (payload: { name: string; email: string; password: string }) =>
    apiRequest<{ token: string; user: AuthSessionUser }>('/api/auth/setup-owner', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'none',
    }),

  adminLogin: (payload: { email?: string; password: string }) =>
    apiRequest<{ token: string; user: AuthSessionUser }>('/api/auth/admin-login', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'none',
    }),

  buyerAuth: (payload: {
    mode: 'login' | 'register';
    name?: string;
    email: string;
    password: string;
  }) =>
    apiRequest<{ token: string; user: AuthSessionUser }>('/api/auth/buyer-session', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'none',
    }),

  buyerLogin: (payload: { email: string; password: string }) =>
    apiRequest<{ token: string; user: AuthSessionUser }>('/api/auth/buyer-login', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'none',
    }),

  buyerRegisterRequest: (payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) =>
    apiRequest<{ ok: boolean; email: string; expiresInSeconds: number }>(
      '/api/auth/buyer-register-request',
      {
        method: 'POST',
        body: JSON.stringify(payload),
        tokenMode: 'none',
      }
    ),

  buyerRegisterVerify: (payload: { email: string; code: string }) =>
    apiRequest<{ token: string; user: AuthSessionUser }>('/api/auth/buyer-register-verify', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'none',
    }),

  getBuyerOverview: () => apiRequest<BuyerOverviewResponse>('/api/my/overview'),

  updateCollectorProfile: (payload: {
    name?: string;
    alias?: string;
    bio?: string;
    profileImageUrl?: string;
    socialLinks?: {
      instagram?: string;
      facebook?: string;
      tiktok?: string;
      website?: string;
    };
  }) =>
    apiRequest<{ user: AuthSessionUser }>('/api/my/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
      tokenMode: 'buyer',
    }),

  uploadCollectorAvatar: (payload: {
    fileName: string;
    mimeType: string;
    base64Data: string;
  }) =>
    apiRequest<{ imageUrl: string; user?: AuthSessionUser }>('/api/my/upload-avatar', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'buyer',
    }),

  markNotificationsRead: () =>
    apiRequest<{ ok: boolean }>('/api/my/notifications/read', { method: 'POST' }),

  depositBidBond: (auctionId: string) =>
    apiRequest<{ deposit: DepositRecord; alreadyHeld?: boolean }>(
      `/api/auctions/${auctionId}/deposit`,
      { method: 'POST' }
    ),

  placeBid: (auctionId: string, amount: number, maxAutoBid?: number) =>
    apiRequest<{ auction: PublicAuction; extended: boolean; message: string }>(
      `/api/auctions/${auctionId}/bid`,
      {
        method: 'POST',
        body: JSON.stringify({ amount, maxAutoBid }),
      }
    ),

  buyItNow: (
    auctionId: string,
    payload: {
      buyerName: string;
      buyerEmail: string;
      buyerPhone: string;
      paymentMethod: string;
      frameOptionId?: string;
      shipping: {
        method: ShippingMethod;
        destinationCity: string;
        address: string;
        woodenCrateSelected: boolean;
        insuranceSelected: boolean;
        pickupDate?: string;
        pickupSlot?: string;
      };
    }
  ) =>
    apiRequest<{ order: Order; auction: AuctionSession }>(
      `/api/auctions/${auctionId}/buy-now`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  createDirectOrder: (payload: {
    artworkId: string;
    buyerName: string;
    buyerEmail: string;
    buyerPhone: string;
    paymentMethod: string;
    frameOptionId?: string;
    shipping: {
      method: ShippingMethod;
      destinationCity: string;
      address: string;
      woodenCrateSelected: boolean;
      insuranceSelected: boolean;
      pickupDate?: string;
      pickupSlot?: string;
    };
  }) =>
    apiRequest<{ order: Order }>('/api/orders/direct', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createCartOrders: (payload: {
    artworkIds: string[];
    frameSelections?: Record<string, string>;
    buyerName: string;
    buyerEmail: string;
    buyerPhone: string;
    paymentMethod: string;
    paymentStage?: RentalPaymentStage;
    shippingMode?: RentalShippingMode;
    currency?: SupportedCurrency;
    shipping: {
      method: ShippingMethod;
      destinationCity: string;
      address: string;
      woodenCrateSelected: boolean;
      insuranceSelected: boolean;
      pickupDate?: string;
      pickupSlot?: string;
    };
  }) =>
    apiRequest<{
      orders: Order[];
      shippingQuote: ShippingQuote;
      grandTotal: number;
      gateway?: 'stripe' | 'midtrans' | 'manual_wire' | 'simulation';
      paymentRedirectUrl?: string;
    }>('/api/orders/cart', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  payOrder: (
    orderId: string,
    payload: {
      paymentMethod?: string;
      paymentStage?: RentalPaymentStage;
      shippingMode?: RentalShippingMode;
      buyerPhone?: string;
      frameOptionId?: string;
      currency?: SupportedCurrency;
      shipping?: {
        method: ShippingMethod;
        destinationCity: string;
        address: string;
        woodenCrateSelected: boolean;
        insuranceSelected: boolean;
        pickupDate?: string;
        pickupSlot?: string;
      };
    }
  ) =>
    apiRequest<{
      order: Order;
      gateway?: 'stripe' | 'midtrans' | 'manual_wire' | 'simulation';
      paymentRedirectUrl?: string;
    }>(`/api/orders/${orderId}/pay`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  uploadOrderProof: (
    orderId: string,
    payload: { fileName: string; mimeType: string; base64Data: string }
  ) =>
    apiRequest<{ order: Order; proofUrl: string }>(
      `/api/orders/${encodeURIComponent(orderId)}/proof`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  saveOrderComment: (orderId: string, comment: string) =>
    apiRequest<{ order: Order }>(`/api/orders/${encodeURIComponent(orderId)}/comment`, {
      method: 'PUT',
      body: JSON.stringify({ comment }),
      tokenMode: 'buyer',
    }),

  getOrderStatus: (orderId: string) =>
    apiRequest<{ order: Order }>(`/api/orders/${encodeURIComponent(orderId)}/status`),

  // --- Rental APIs ---
  getRentalAvailability: (artworkId: string) =>
    apiRequest<{
      artworkId: string;
      bookedRanges: Array<{ startDate: string; endDate: string; status: string }>;
    }>(`/api/rentals/availability/${encodeURIComponent(artworkId)}`, { tokenMode: 'none' }),

  getRentalQuote: (payload: {
    artworkId: string;
    startDate: string;
    endDate: string;
    shippingMethod: ShippingMethod;
    destinationCity: string;
  }) =>
    apiRequest<{ quote: RentalQuote }>('/api/rentals/quote', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'none',
    }),

  createRentalBooking: (payload: {
    artworkId: string;
    startDate: string;
    endDate: string;
    shippingMethod: ShippingMethod;
    shippingMode?: RentalShippingMode;
    paymentStage?: RentalPaymentStage;
    destinationCity: string;
    deliveryAddress: string;
    renterPhone: string;
    organization?: string;
    eventType?: string;
    notes?: string;
  }) =>
    apiRequest<{ rental: RentalBooking }>('/api/rentals', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  uploadRentalProof: (
    rentalId: string,
    payload: { fileName: string; mimeType: string; base64Data: string }
  ) =>
    apiRequest<{ rental: RentalBooking; proofUrl: string }>(
      `/api/rentals/${encodeURIComponent(rentalId)}/proof`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  // --- Admin CMS APIs ---
  adminOverview: () =>
    apiRequest<AdminOverviewResponse>('/api/admin/overview', { tokenMode: 'admin' }),

  adminCreateArtwork: (payload: Record<string, unknown>) =>
    apiRequest<{ artwork: Artwork }>('/api/admin/artworks', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminUpdateArtwork: (id: string, payload: Record<string, unknown>) =>
    apiRequest<{ artwork: Artwork }>(`/api/admin/artworks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminChangeArtworkStatus: (id: string, status: string) =>
    apiRequest<{ artwork: Artwork }>(`/api/admin/artworks/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
      tokenMode: 'admin',
    }),

  adminToggleArtworkFeatured: (id: string, featured?: boolean) =>
    apiRequest<{ artwork: Artwork; editorial?: EditorialContent }>(
      `/api/admin/artworks/${id}/featured`,
      {
        method: 'PATCH',
        body: JSON.stringify({ featured }),
        tokenMode: 'admin',
      }
    ),

  adminDeleteArtwork: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/artworks/${id}`, {
      method: 'DELETE',
      tokenMode: 'admin',
    }),

  adminCreateCategory: (payload: { name: string; defaultPreviewMode: ResolvedPreviewMode }) =>
    apiRequest<{ category: GalleryCategory; categories: GalleryCategory[] }>(
      '/api/admin/categories',
      {
        method: 'POST',
        body: JSON.stringify(payload),
        tokenMode: 'admin',
      }
    ),

  adminDeleteCategory: (id: string) =>
    apiRequest<{ categories: GalleryCategory[] }>(`/api/admin/categories/${id}`, {
      method: 'DELETE',
      tokenMode: 'admin',
    }),

  adminCreateWall: (payload: {
    label: string;
    imageUrl: string;
    defaultX?: number;
    defaultY?: number;
    defaultWidthCm?: number;
  }) =>
    apiRequest<{ wall: RoomWallPreset; roomWalls: RoomWallPreset[] }>('/api/admin/walls', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminUpdateWall: (
    id: string,
    payload: {
      label?: string;
      imageUrl?: string;
      defaultX?: number;
      defaultY?: number;
      defaultWidthCm?: number;
    }
  ) =>
    apiRequest<{ wall: RoomWallPreset; roomWalls: RoomWallPreset[] }>(`/api/admin/walls/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminDeleteWall: (id: string) =>
    apiRequest<{ roomWalls: RoomWallPreset[] }>(`/api/admin/walls/${id}`, {
      method: 'DELETE',
      tokenMode: 'admin',
    }),

  adminUploadCoa: (payload: { fileName: string; mimeType: string; base64Data: string }) =>
    apiRequest<{ documentUrl: string; documentMimeType: string }>('/api/admin/upload-coa', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminUploadPreviewImage: (payload: { fileName: string; mimeType: string; base64Data: string }) =>
    apiRequest<{ imageUrl: string }>('/api/admin/upload-preview-image', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminUploadArtworkImage: (payload: { fileName: string; mimeType: string; base64Data: string }) =>
    apiRequest<{ imageUrl: string }>('/api/admin/upload-artwork-image', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminUploadEditorialImage: (payload: { fileName: string; mimeType: string; base64Data: string }) =>
    apiRequest<{ imageUrl: string }>('/api/admin/upload-editorial-image', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminCreateAuction: (payload: Record<string, unknown>) =>
    apiRequest<{ auction: AuctionSession }>('/api/admin/auctions', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminAuctionAction: (id: string, action: string, extraSeconds?: number) =>
    apiRequest<{ auction: AuctionSession }>(`/api/admin/auctions/${id}/action`, {
      method: 'POST',
      body: JSON.stringify({ action, extraSeconds }),
      tokenMode: 'admin',
    }),

  adminUpdateEditorial: (payload: Partial<EditorialContent>) =>
    apiRequest<{ editorial: EditorialContent }>('/api/admin/editorial', {
      method: 'PUT',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminCreateEvent: (payload: {
    title: string;
    status: GalleryEvent['status'];
    startDate: string;
    endDate?: string;
    location: string;
    description: string;
    imageUrl?: string;
    externalUrl?: string;
    linkedArtworkIds?: string[];
    featured?: boolean;
  }) =>
    apiRequest<{ event: GalleryEvent }>('/api/admin/events', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminUpdateEvent: (
    id: string,
    payload: Partial<{
      title: string;
      status: GalleryEvent['status'];
      startDate: string;
      endDate?: string;
      location: string;
      description: string;
      imageUrl?: string;
      externalUrl?: string;
      linkedArtworkIds?: string[];
      featured?: boolean;
    }>
  ) =>
    apiRequest<{ event: GalleryEvent }>(`/api/admin/events/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminDeleteEvent: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/admin/events/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      tokenMode: 'admin',
    }),

  adminDepositAction: (id: string, action: 'refund' | 'forfeit') =>
    apiRequest<{ deposit: DepositRecord }>(`/api/admin/deposits/${id}/action`, {
      method: 'POST',
      body: JSON.stringify({ action }),
      tokenMode: 'admin',
    }),

  adminUpdateOrder: (
    id: string,
    payload: {
      paymentStatus?: Order['paymentStatus'];
      paymentStage?: RentalPaymentStage;
      amountPaidIdr?: number;
      balanceDueDate?: string;
      fulfillmentStatus?: Order['fulfillmentStatus'];
      shippingMode?: RentalShippingMode;
      courierName?: string;
      trackingNumber?: string;
      trackingNotes?: string;
      etaText?: string;
    }
  ) =>
    apiRequest<{ order: Order }>(`/api/admin/orders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminUploadOrderPhoto: (
    id: string,
    payload: { fileName: string; mimeType: string; base64Data: string }
  ) =>
    apiRequest<{ order: Order; imageUrl: string }>(
      `/api/admin/orders/${encodeURIComponent(id)}/photos`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        tokenMode: 'admin',
      }
    ),

  adminDeleteOrderPhoto: (id: string, payload: { imageUrl: string }) =>
    apiRequest<{ order: Order }>(
      `/api/admin/orders/${encodeURIComponent(id)}/photos`,
      {
        method: 'DELETE',
        body: JSON.stringify(payload),
        tokenMode: 'admin',
      }
    ),

  adminUpdateRental: (
    id: string,
    payload: {
      status?: RentalStatus;
      paymentStatus?: 'unpaid' | 'dp_paid' | 'paid' | 'refunded';
      paymentStage?: RentalPaymentStage;
      amountPaidIdr?: number;
      balanceDueDate?: string;
      depositStatus?: 'pending' | 'held' | 'refunded' | 'forfeited';
      shippingMode?: RentalShippingMode;
      courierName?: string;
      trackingCode?: string;
      trackingNotes?: string;
      etaText?: string;
      adminNotes?: string;
    }
  ) =>
    apiRequest<{ rental: RentalBooking }>(`/api/admin/rentals/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminUploadRentalPhoto: (
    id: string,
    payload: {
      kind: 'pre_ship' | 'return';
      fileName: string;
      mimeType: string;
      base64Data: string;
    }
  ) =>
    apiRequest<{ rental: RentalBooking; imageUrl: string }>(
      `/api/admin/rentals/${encodeURIComponent(id)}/photos`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        tokenMode: 'admin',
      }
    ),

  adminDeleteRentalPhoto: (
    id: string,
    payload: { kind: 'pre_ship' | 'return'; imageUrl: string }
  ) =>
    apiRequest<{ rental: RentalBooking }>(
      `/api/admin/rentals/${encodeURIComponent(id)}/photos`,
      {
        method: 'DELETE',
        body: JSON.stringify(payload),
        tokenMode: 'admin',
      }
    ),

  adminSendOrderPaymentInstructions: (
    id: string,
    payload: { subject?: string; message: string }
  ) =>
    apiRequest<{ ok: boolean; emailed: boolean; reason?: string }>(
      `/api/admin/orders/${id}/payment-instructions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        tokenMode: 'admin',
      }
    ),

  adminUpdateSettings: (payload: Partial<SystemSettings>) =>
    apiRequest<{ settings: SystemSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminSendTestEmail: (email?: string) =>
    apiRequest<{ ok: boolean; to: string; messageId?: string }>('/api/admin/test-email', {
      method: 'POST',
      body: JSON.stringify({ email }),
      tokenMode: 'admin',
    }),

  adminCreateStaff: (payload: {
    name: string;
    email: string;
    password: string;
    permissions: string[];
    cmsRole?: 'manager' | 'curator';
  }) =>
    apiRequest<{ ok: boolean }>('/api/admin/staff', {
      method: 'POST',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminDeleteStaff: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/staff/${id}`, {
      method: 'DELETE',
      tokenMode: 'admin',
    }),

  adminUpdateStaff: (
    id: string,
    payload: { name?: string; email?: string; password?: string; cmsRole: 'manager' | 'curator' }
  ) =>
    apiRequest<{ ok: boolean }>(`/api/admin/staff/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminDeleteBuyer: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/buyers/${id}`, {
      method: 'DELETE',
      tokenMode: 'admin',
    }),

  adminUpdateBuyer: (
    id: string,
    payload: { name?: string; alias?: string; emailVerified?: boolean; password?: string }
  ) =>
    apiRequest<{ ok: boolean }>(`/api/admin/buyers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
      tokenMode: 'admin',
    }),

  adminNotifyBuyer: (id: string, payload: { subject: string; message: string }) =>
    apiRequest<{ ok: boolean; emailed: boolean; reason?: string }>(
      `/api/admin/buyers/${id}/notification`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        tokenMode: 'admin',
      }
    ),
};
