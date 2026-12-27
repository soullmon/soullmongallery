import express from 'express';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  COA_DIR,
  MEDIA_DIR,
  getStorageStatus,
  initStore,
  loadDb,
  readMediaBlob,
  saveDb,
  saveMediaBlob,
  withAuctionLock,
  LEGACY_CATEGORY_TO_ENGLISH,
} from './server/store';
import {
  extractBearerUser,
  hashOtpCode,
  hashPassword,
  rateLimit,
  requireAdmin,
  requireAuth,
  sanitizeImageOrDocUrl,
  sanitizeText,
  signAuthToken,
  validateAndNormalizeEmail,
  validateStrongPassword,
  verifyEmailDomainMx,
  verifyOtpCode,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/security';
import {
  PAYMENT_EXPIRY_MS,
  addAuditLog,
  buyItNowAtomic,
  calculateShippingQuote,
  createNotification,
  getArtworkStock,
  placeBidAtomic,
  reserveOneArtworkUnit,
  settleAuctionAtomic,
  startAuctionScheduler,
} from './server/auctionEngine';
import {
  createMidtransSnapTransaction,
  createStripeCheckoutSession,
  getPaymentCapabilities,
  resolvePublicAppUrl,
  verifyMidtransSignature,
  verifyStripeWebhookSignature,
} from './server/payments';
import {
  sendCustomAccountEmail,
  sendOrderConfirmationEmail,
  sendOrderPaymentInstructionEmail,
  sendRegistrationOtpEmail,
  sendShippingTrackingEmail,
  sendTestEmail,
} from './server/mailer';
import type {
  AdminPermission,
  Artwork,
  ArtworkRentalConfig,
  AuthSessionUser,
  ArtworkPreviewMode,
  ArtworkPreviewSettings,
  ArtworkStatus,
  AuctionSession,
  FrameOption,
  GalleryCategory,
  GalleryEvent,
  GalleryEventStatus,
  SelectedFrameInfo,
  Order,
  ProvenanceEntry,
  PublicCollectorEntry,
  RentalBooking,
  RentalPaymentStage,
  RentalQuote,
  RentalShippingMode,
  RentalStatus,
  ResolvedPreviewMode,
  RoomWallPreset,
  ShippingMethod,
  ShippingQuote,
  SupportedCurrency,
} from './shared/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load local .env if present (useful on Hostinger / VPS where env file is uploaded)
const envFilePath = path.resolve(__dirname, '.env');
if (fs.existsSync(envFilePath)) {
  try {
    const lines = fs.readFileSync(envFilePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore malformed .env
  }
}

const app = express();
app.set('trust proxy', true);
app.use(
  express.json({
    limit: '20mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);

app.get('/api/health', (_req, res) => {
  const storage = getStorageStatus();
  res.json({ ok: true, storageMode: storage.mode });
});

const LEGACY_COA_DIR = path.resolve(__dirname, 'data', 'coa');
if (!fs.existsSync(COA_DIR)) {
  fs.mkdirSync(COA_DIR, { recursive: true });
}
const LEGACY_MEDIA_DIR = path.resolve(__dirname, 'data', 'media');
if (!fs.existsSync(MEDIA_DIR)) {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

// --- SSE Real-Time Broadcaster ---
const sseClients = new Set<express.Response>();

function broadcastSse(event: string, data: unknown): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

app.get('/api/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.add(res);
  res.write(`event: time_sync\ndata: ${JSON.stringify({ serverTime: Date.now() })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(res);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

// --- Helper: sanitize public auction payload ---
function toPublicAuction(auction: AuctionSession, userId?: string, myAutoBid?: number) {
  const { reservePrice: _reserve, ...rest } = auction;
  return {
    ...rest,
    reserveMet: auction.currentBid >= auction.reservePrice,
    myAutoBidMax: userId ? myAutoBid ?? null : null,
  };
}

// --- Public Catalog & Bootstrap ---
app.get('/api/bootstrap', (req, res) => {
  const db = loadDb();
  const user = extractBearerUser(req);
  const visibleArtworks = db.artworks.filter(
    (a) => a.status !== 'draft' && a.status !== 'archived'
  );
  const publicAuctions = db.auctions
    .filter((a) => a.status !== 'cancelled')
    .map((auc) =>
      toPublicAuction(
        auc,
        user?.id,
        user ? db.autoBidLimits[auc.id]?.[user.id] : undefined
      )
    );

  const collectors: PublicCollectorEntry[] = [];

  for (const order of db.orders) {
    if (order.paymentStatus !== 'paid') continue;
    const art = db.artworks.find((a) => a.id === order.artworkId);
    const buyerAccount = db.accounts.find((a) => a.id === order.buyerId);
    collectors.push({
      id: `col-ord-${order.id}`,
      collectorName: order.buyerName,
      collectorAvatarUrl: buyerAccount?.profileImageUrl || undefined,
      collectorComment: order.buyerComment || undefined,
      collectorCommentAt: order.buyerCommentAt || undefined,
      city:
        order.shippingMethod === 'self_pickup'
          ? 'North Jakarta (Self-Pickup)'
          : order.shippingDetails?.destinationCity || undefined,
      artworkId: order.artworkId,
      artworkTitle: art?.title || order.artworkTitle,
      artworkYear: art?.year || new Date(order.createdAt).getFullYear().toString(),
      artworkImage: art?.images[0] || order.artworkImage || '/gallery/featured.jpeg',
      accessionNumber: art?.accessionNumber || order.orderCode,
      acquisitionType: order.type,
      acquiredYear: new Date(order.updatedAt || order.createdAt).getFullYear().toString(),
      acquiredAt: order.updatedAt || order.createdAt,
      certificateNo: art?.coa.certificateNo || '-',
    });
  }

  collectors.sort((a, b) => {
    const yearDiff = Number(b.acquiredYear || 0) - Number(a.acquiredYear || 0);
    if (yearDiff !== 0) return yearDiff;
    return (b.acquiredAt || '').localeCompare(a.acquiredAt || '');
  });

  res.json({
    artworks: visibleArtworks,
    auctions: publicAuctions,
    collectors,
    events: db.events || [],
    editorial: db.editorial,
    settings: db.settings,
    paymentCapabilities: getPaymentCapabilities(),
    serverTime: Date.now(),
  });
});

app.get('/api/coa/:certificateNo', (req, res) => {
  const db = loadDb();
  const certNo = sanitizeText(req.params.certificateNo, 80);
  const artwork = db.artworks.find(
    (a) => a.coa.certificateNo.toLowerCase() === certNo.toLowerCase()
  );
  if (!artwork) {
    res.status(404).json({ error: 'Certificate number was not found in the archive.' });
    return;
  }
  res.json({
    verified: true,
    accessionNumber: artwork.accessionNumber,
    title: artwork.title,
    artist: artwork.artist,
    year: artwork.year,
    medium: artwork.medium,
    dimensions: artwork.dimensions.label,
    coa: artwork.coa,
    provenance: artwork.provenance,
  });
});

function computeCombinedCartQuote(
  artworks: Artwork[],
  db: ReturnType<typeof loadDb>,
  options: {
    method: ShippingMethod;
    destinationCity: string;
    woodenCrateSelected: boolean;
    insuranceSelected: boolean;
  }
): ShippingQuote {
  const quotes = artworks.map((art) =>
    calculateShippingQuote(art, db.settings, {
      method: options.method,
      destinationCity: options.destinationCity,
      woodenCrateSelected: options.woodenCrateSelected,
      insuranceSelected: options.insuranceSelected,
      declaredValue: art.priceIdr,
    })
  );
  const volumetricWeightKg = Number(
    quotes.reduce((sum, q) => sum + q.volumetricWeightKg, 0).toFixed(2)
  );
  const actualWeightKg = Number(
    quotes.reduce((sum, q) => sum + q.actualWeightKg, 0).toFixed(2)
  );
  const chargeableWeightKg = Number(
    quotes.reduce((sum, q) => sum + q.chargeableWeightKg, 0).toFixed(2)
  );
  const baseShippingCost = quotes.reduce((sum, q) => sum + q.baseShippingCost, 0);
  const woodenCrateCost = quotes.reduce((sum, q) => sum + q.woodenCrateCost, 0);
  const insuranceCost = quotes.reduce((sum, q) => sum + q.insuranceCost, 0);
  return {
    method: options.method,
    destinationCity: options.destinationCity,
    volumetricWeightKg,
    actualWeightKg,
    chargeableWeightKg,
    baseShippingCost,
    woodenCrateSelected: options.woodenCrateSelected,
    woodenCrateCost,
    insuranceSelected: options.insuranceSelected,
    insuranceCost,
    totalShippingCost: baseShippingCost + woodenCrateCost + insuranceCost,
  };
}

app.post('/api/shipping/calculate', (req, res) => {
  const db = loadDb();
  const {
    artworkId,
    artworkIds,
    method,
    destinationCity,
    woodenCrateSelected,
    insuranceSelected,
    declaredValue,
  } = req.body || {};

  const shippingMethod: ShippingMethod =
    method === 'self_pickup' ? 'self_pickup' : 'cargo_volumetric';
  const cleanCity = sanitizeText(destinationCity, 80) || 'Jabodetabek (Greater Jakarta)';

  if (Array.isArray(artworkIds) && artworkIds.length > 0) {
    const selectedArtworks = artworkIds
      .map((id: unknown) => db.artworks.find((a) => a.id === id))
      .filter((a): a is Artwork => Boolean(a));
    if (selectedArtworks.length === 0) {
      res.status(404).json({ error: 'Artworks not found.' });
      return;
    }
    const quote = computeCombinedCartQuote(selectedArtworks, db, {
      method: shippingMethod,
      destinationCity: cleanCity,
      woodenCrateSelected: Boolean(woodenCrateSelected),
      insuranceSelected: Boolean(insuranceSelected),
    });
    res.json(quote);
    return;
  }

  const artwork = db.artworks.find((a) => a.id === artworkId);
  if (!artwork) {
    res.status(404).json({ error: 'Artwork not found.' });
    return;
  }

  const quote = calculateShippingQuote(artwork, db.settings, {
    method: shippingMethod,
    destinationCity: cleanCity,
    woodenCrateSelected: Boolean(woodenCrateSelected),
    insuranceSelected: Boolean(insuranceSelected),
    declaredValue:
      typeof declaredValue === 'number' && declaredValue > 0 ? declaredValue : artwork.priceIdr,
  });

  res.json(quote);
});

// --- Auth & Account Endpoints ---
function toBuyerSessionUser(account: {
  id: string;
  name: string;
  email: string;
  alias: string;
  profileImageUrl?: string;
  bio?: string;
  socialLinks?: AuthSessionUser['socialLinks'];
}): AuthSessionUser {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    alias: account.alias,
    role: 'buyer',
    permissions: [],
    profileImageUrl: account.profileImageUrl,
    bio: account.bio,
    socialLinks: account.socialLinks,
  };
}

app.get('/api/auth/status', (req, res) => {
  const db = loadDb();
  const tokenUser = extractBearerUser(req);
  const account =
    tokenUser &&
    db.accounts.find(
      (candidate) => candidate.id === tokenUser.id && candidate.role === tokenUser.role
    );
  const user =
    tokenUser && tokenUser.role === 'buyer' && account
      ? toBuyerSessionUser(account)
      : tokenUser && account
        ? {
            id: account.id,
            name: account.name,
            email: account.email,
            alias: account.alias,
            role: account.role,
            permissions: account.permissions,
          }
        : tokenUser && tokenUser.role !== 'buyer'
          ? tokenUser
          : null;
  const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
  const hasOwnerAccount = db.accounts.some((a) => a.role === 'owner');
  res.json({
    ownerConfigured: hasEnvPasscode || hasOwnerAccount,
    envPasscodeActive: hasEnvPasscode,
    user,
  });
});

app.post(
  '/api/auth/setup-owner',
  rateLimit({ windowMs: 60000, max: 10, keyPrefix: 'setup_owner' }),
  async (req, res) => {
    const db = loadDb();
    const hasEnvPasscode = Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim()
    );
    const existingOwner = db.accounts.find((a) => a.role === 'owner');
    if (hasEnvPasscode || existingOwner) {
      res.status(409).json({ error: 'Gallery owner account is already configured.' });
      return;
    }

    const name = sanitizeText(req.body?.name, 80) || 'Gallery Owner';
    const email = sanitizeText(req.body?.email, 120).toLowerCase() || 'we@soullmongallery.com';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 6) {
      res.status(400).json({ error: 'Owner password must be at least 6 characters.' });
      return;
    }

    const ownerId = `usr-owner-${crypto.randomBytes(4).toString('hex')}`;
    const permissions: AdminPermission[] = ['catalog', 'auctions', 'editorial', 'orders', 'settings'];
    db.accounts.push({
      id: ownerId,
      name,
      email,
      alias: 'Owner',
      role: 'owner',
      permissions,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    });

    addAuditLog(db, {
      actorId: ownerId,
      actorName: name,
      actorRole: 'owner',
      action: 'OWNER_CLAIMED',
      targetType: 'account',
      targetId: ownerId,
      details: `Initial owner account activated (${email}).`,
    });
    await saveDb();

    const sessionUser = { id: ownerId, name, email, alias: 'Owner', role: 'owner' as const, permissions };
    const token = signAuthToken(sessionUser);
    res.json({ token, user: sessionUser });
  }
);

app.post(
  '/api/auth/admin-login',
  rateLimit({ windowMs: 60000, max: 15, keyPrefix: 'admin_login' }),
  async (req, res) => {
    const db = loadDb();
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode && password === envPasscode) {
      const ownerAccount = db.accounts.find((a) => a.role === 'owner');
      const sessionUser = {
        id: ownerAccount?.id || 'usr-owner-env',
        name: ownerAccount?.name || 'Gallery Owner',
        email: ownerAccount?.email || email || 'we@soullmongallery.com',
        alias: 'Owner',
        role: 'owner' as const,
        permissions: ['catalog', 'auctions', 'editorial', 'orders', 'settings'] as AdminPermission[],
      };
      addAuditLog(db, {
        actorId: sessionUser.id,
        actorName: sessionUser.name,
        actorRole: 'owner',
        action: 'ADMIN_LOGIN',
        targetType: 'session',
        targetId: sessionUser.id,
        details: 'CMS signed in using environment passcode.',
      });
      await saveDb();
      res.json({ token: signAuthToken(sessionUser), user: sessionUser });
      return;
    }

    const account = db.accounts.find(
      (a) => (a.role === 'owner' || a.role === 'staff') && (!email || a.email === email)
    );
    if (!account || !verifyPassword(password, account.passwordHash)) {
      res.status(401).json({ error: 'Invalid CMS email or password.' });
      return;
    }

    const sessionUser = {
      id: account.id,
      name: account.name,
      email: account.email,
      alias: account.alias,
      role: account.role,
      permissions: account.permissions,
    };

    addAuditLog(db, {
      actorId: account.id,
      actorName: account.name,
      actorRole: account.role === 'owner' ? 'owner' : 'staff',
      action: 'ADMIN_LOGIN',
      targetType: 'session',
      targetId: account.id,
      details: `CMS login (${account.email}).`,
    });
    await saveDb();

    res.json({ token: signAuthToken(sessionUser), user: sessionUser });
  }
);

interface PendingBuyerRegistration {
  name: string;
  email: string;
  passwordHash: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}

const pendingBuyerRegistrations = new Map<string, PendingBuyerRegistration>();

function pruneExpiredPendingRegistrations() {
  const now = Date.now();
  for (const [key, entry] of pendingBuyerRegistrations.entries()) {
    if (entry.expiresAt <= now) {
      pendingBuyerRegistrations.delete(key);
    }
  }
}

app.post(
  '/api/auth/buyer-login',
  rateLimit({ windowMs: 60000, max: 25, keyPrefix: 'buyer_login' }),
  async (req, res) => {
    const db = loadDb();
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !email.includes('@') || !password) {
      res.status(400).json({ error: 'Please enter your collector email and password.' });
      return;
    }

    const existing = db.accounts.find((a) => a.email === email && a.role === 'buyer');
    if (!existing || !verifyPassword(password, existing.passwordHash)) {
      res.status(401).json({ error: 'Incorrect collector email or password.' });
      return;
    }

    const user = toBuyerSessionUser(existing);
    res.json({ token: signAuthToken(user), user });
  }
);

app.post(
  '/api/auth/buyer-register-request',
  rateLimit({ windowMs: 10 * 60000, max: 12, keyPrefix: 'buyer_reg_req' }),
  async (req, res) => {
    pruneExpiredPendingRegistrations();
    const db = loadDb();

    const name = sanitizeText(req.body?.name, 80);
    if (!name || name.length < 2 || !/[a-zA-Z]/.test(name)) {
      res.status(400).json({ error: 'Please enter your full real name (at least 2 letters).' });
      return;
    }

    const emailCheck = validateAndNormalizeEmail(req.body?.email);
    if (!emailCheck.ok) {
      res.status(400).json({ error: emailCheck.error });
      return;
    }
    const { email, domain } = emailCheck;

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
    const pwCheck = validateStrongPassword(password);
    if (!pwCheck.ok) {
      res.status(400).json({ error: pwCheck.error });
      return;
    }
    if (confirmPassword !== password) {
      res.status(400).json({ error: 'Password and confirm password do not match.' });
      return;
    }

    const alreadyExists = db.accounts.some((a) => a.email === email && a.role === 'buyer');
    if (alreadyExists) {
      res.status(409).json({
        error: 'This email is already registered. Please switch to the Sign In tab.',
      });
      return;
    }

    const mxCheck = await verifyEmailDomainMx(domain);
    if (!mxCheck.ok) {
      res.status(400).json({ error: mxCheck.error });
      return;
    }

    const caps = getPaymentCapabilities();
    if (!caps.smtpConfigured) {
      res.status(503).json({
        error:
          'Email verification (SMTP) is not active on this server yet. Account registration requires SMTP configuration so a 6-digit verification code can be sent to your real email.',
      });
      return;
    }

    const existingPending = pendingBuyerRegistrations.get(email);
    const now = Date.now();
    if (existingPending && now - existingPending.lastSentAt < 45 * 1000) {
      const waitSec = Math.ceil((45 * 1000 - (now - existingPending.lastSentAt)) / 1000);
      res.status(429).json({
        error: `Verification code was just sent. Please wait ${waitSec}s before requesting a new code.`,
      });
      return;
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const entry: PendingBuyerRegistration = {
      name,
      email,
      passwordHash: hashPassword(password),
      codeHash: hashOtpCode(email, otpCode),
      expiresAt: now + 10 * 60 * 1000,
      attempts: 0,
      lastSentAt: now,
    };
    pendingBuyerRegistrations.set(email, entry);

    const mailRes = await sendRegistrationOtpEmail({
      to: email,
      name,
      code: otpCode,
      settings: db.settings,
    });
    if (!mailRes.sent) {
      pendingBuyerRegistrations.delete(email);
      res.status(502).json({
        error:
          mailRes.reason ||
          'Failed to deliver verification email to that address. Please check your email and try again.',
      });
      return;
    }

    res.json({ ok: true, email, expiresInSeconds: 600 });
  }
);

app.post(
  '/api/auth/buyer-register-verify',
  rateLimit({ windowMs: 10 * 60000, max: 20, keyPrefix: 'buyer_reg_verify' }),
  async (req, res) => {
    pruneExpiredPendingRegistrations();
    const db = loadDb();

    const emailCheck = validateAndNormalizeEmail(req.body?.email);
    if (!emailCheck.ok) {
      res.status(400).json({ error: emailCheck.error });
      return;
    }
    const { email } = emailCheck;
    const code = sanitizeText(req.body?.code, 12).replace(/\s+/g, '');
    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Please enter the 6-digit verification code sent to your email.' });
      return;
    }

    const pending = pendingBuyerRegistrations.get(email);
    if (!pending) {
      res.status(410).json({
        error: 'Verification session expired or was not found. Please request a new code.',
      });
      return;
    }
    if (pending.expiresAt <= Date.now()) {
      pendingBuyerRegistrations.delete(email);
      res.status(410).json({
        error: 'Verification code has expired. Please request a new code.',
      });
      return;
    }
    if (pending.attempts >= 5) {
      pendingBuyerRegistrations.delete(email);
      res.status(429).json({
        error: 'Too many invalid verification attempts. Please register again to get a new code.',
      });
      return;
    }

    if (!verifyOtpCode(email, code, pending.codeHash)) {
      pending.attempts += 1;
      const remaining = Math.max(0, 5 - pending.attempts);
      if (remaining === 0) {
        pendingBuyerRegistrations.delete(email);
        res.status(429).json({
          error: 'Too many invalid verification attempts. Please request a new code.',
        });
        return;
      }
      res.status(400).json({
        error: `Incorrect verification code (${remaining} attempts remaining).`,
      });
      return;
    }

    if (db.accounts.some((a) => a.email === email && a.role === 'buyer')) {
      pendingBuyerRegistrations.delete(email);
      res.status(409).json({ error: 'Email already registered. Please sign in.' });
      return;
    }

    pendingBuyerRegistrations.delete(email);

    const buyerId = `usr-buy-${crypto.randomBytes(4).toString('hex')}`;
    const aliasCode = crypto.randomBytes(2).toString('hex').toUpperCase();
    const alias = `${pending.name.split(' ')[0]} #${aliasCode}`;
    db.accounts.push({
      id: buyerId,
      name: pending.name,
      email,
      alias,
      role: 'buyer',
      permissions: [],
      passwordHash: pending.passwordHash,
      emailVerified: true,
      createdAt: new Date().toISOString(),
    });

    addAuditLog(db, {
      actorId: buyerId,
      actorName: pending.name,
      actorRole: 'buyer',
      action: 'BUYER_REGISTERED',
      targetType: 'account',
      targetId: buyerId,
      details: `Verified collector account created (${email}).`,
    });
    await saveDb();

    const createdAccount = db.accounts.find((a) => a.id === buyerId);
    const user = createdAccount
      ? toBuyerSessionUser(createdAccount)
      : ({
          id: buyerId,
          name: pending.name,
          email,
          alias,
          role: 'buyer',
          permissions: [],
        } as AuthSessionUser);
    res.json({ token: signAuthToken(user), user });
  }
);

app.post(
  '/api/auth/buyer-session',
  rateLimit({ windowMs: 60000, max: 25, keyPrefix: 'buyer_auth' }),
  async (req, res) => {
    const db = loadDb();
    const mode = req.body?.mode === 'login' ? 'login' : 'register';
    if (mode !== 'login') {
      res.status(400).json({
        error: 'Account registration requires email verification. Please use the Create Account verification flow.',
      });
      return;
    }
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const existing = db.accounts.find((a) => a.email === email && a.role === 'buyer');
    if (!existing || !verifyPassword(password, existing.passwordHash)) {
      res.status(401).json({ error: 'Incorrect collector email or password.' });
      return;
    }
    const user = toBuyerSessionUser(existing);
    res.json({ token: signAuthToken(user), user });
  }
);

// --- Buyer Actions & History ---
app.get('/api/my/overview', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  const uid = req.user!.id;

  const deposits = db.deposits.filter((d) => d.userId === uid);
  const orders = db.orders.filter((o) => o.buyerId === uid);
  const rentals = (db.rentals || []).filter((r) => r.renterId === uid);
  const notifications = db.notifications.filter(
    (n) => n.userId === uid || n.userId === 'all'
  );
  const myAutoBids: Record<string, number> = {};
  for (const [auctionId, map] of Object.entries(db.autoBidLimits)) {
    if (map[uid]) myAutoBids[auctionId] = map[uid];
  }

  res.json({ deposits, orders, rentals, notifications, myAutoBids });
});

app.post('/api/my/notifications/read', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  const uid = req.user!.id;
  for (const n of db.notifications) {
    if (n.userId === uid || n.userId === 'all') {
      n.read = true;
    }
  }
  await saveDb();
  res.json({ ok: true });
});

app.put('/api/my/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  const account = db.accounts.find(
    (candidate) => candidate.id === req.user!.id && candidate.role === 'buyer'
  );
  if (!account) {
    res.status(404).json({ error: 'Collector account not found.' });
    return;
  }

  if (req.body?.name !== undefined) {
    account.name = sanitizeText(req.body.name, 80);
    if (!account.name) {
      res.status(400).json({ error: 'Username / display name is required.' });
      return;
    }
  }
  if (req.body?.alias !== undefined) {
    account.alias = sanitizeText(req.body.alias, 80) || account.alias;
  }
  if (req.body?.bio !== undefined) {
    account.bio = sanitizeText(req.body.bio, 500);
  }
  if (req.body?.profileImageUrl !== undefined) {
    account.profileImageUrl = sanitizeImageOrDocUrl(req.body.profileImageUrl) || undefined;
  }
  if (req.body?.socialLinks && typeof req.body.socialLinks === 'object') {
    const rawLinks = req.body.socialLinks as Record<string, unknown>;
    const cleanLinks: NonNullable<typeof account.socialLinks> = {};
    for (const key of ['instagram', 'facebook', 'tiktok', 'website'] as const) {
      const value = sanitizeText(rawLinks[key], 240);
      if (value) cleanLinks[key] = value;
    }
    account.socialLinks = cleanLinks;
  }

  addAuditLog(db, {
    actorId: account.id,
    actorName: account.name,
    actorRole: 'buyer',
    action: 'UPDATE_COLLECTOR_PROFILE',
    targetType: 'account',
    targetId: account.id,
    details: 'Updated collector profile photo, name, bio, and social links.',
  });
  await saveDb();

  res.json({ user: toBuyerSessionUser(account) });
});

app.post(
  '/api/auctions/:id/deposit',
  requireAuth,
  rateLimit({ windowMs: 60000, max: 15, keyPrefix: 'deposit' }),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const auction = db.auctions.find((a) => a.id === req.params.id);
    if (!auction) {
      res.status(404).json({ error: 'Auction session not found.' });
      return;
    }
    const artwork = db.artworks.find((w) => w.id === auction.artworkId);
    const user = req.user!;

    const existing = db.deposits.find(
      (d) => d.auctionId === auction.id && d.userId === user.id && d.status === 'held'
    );
    if (existing) {
      res.json({ deposit: existing, alreadyHeld: true });
      return;
    }

    const depositAmount = auction.depositAmount > 0 ? auction.depositAmount : 1000000;
    const deposit = {
      id: `dep-${crypto.randomBytes(4).toString('hex')}`,
      auctionId: auction.id,
      artworkTitle: artwork?.title || auction.title,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      amount: depositAmount,
      status: 'held' as const,
      paymentRef: `DEP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.deposits.unshift(deposit);
    createNotification(
      db,
      {
        userId: user.id,
        type: 'deposit',
        title: 'Security Deposit Active',
        message: `Your deposit of IDR ${depositAmount.toLocaleString('en-US')} for "${deposit.artworkTitle}" is verified. You may now place bids.`,
        artworkId: auction.artworkId,
        auctionId: auction.id,
      },
      broadcastSse
    );
    addAuditLog(db, {
      actorId: user.id,
      actorName: user.name,
      actorRole: 'buyer',
      action: 'HOLD_DEPOSIT',
      targetType: 'deposit',
      targetId: deposit.id,
      details: `Bid bond deposit IDR ${depositAmount.toLocaleString('en-US')} (${deposit.paymentRef}).`,
    });
    await saveDb();
    res.json({ deposit });
  }
);

app.post(
  '/api/auctions/:id/bid',
  requireAuth,
  rateLimit({ windowMs: 10000, max: 20, keyPrefix: 'place_bid' }),
  async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const amount = Number(req.body?.amount);
    const maxAutoBid =
      req.body?.maxAutoBid !== undefined && req.body?.maxAutoBid !== null && req.body?.maxAutoBid !== ''
        ? Number(req.body.maxAutoBid)
        : undefined;

    try {
      const result = await placeBidAtomic({
        auctionId: String(req.params.id),
        bidder: {
          id: user.id,
          name: user.name,
          alias: user.alias || user.name,
        },
        amount,
        maxAutoBid,
        broadcast: broadcastSse,
      });

      const db = loadDb();
      res.json({
        auction: toPublicAuction(
          result.auction,
          user.id,
          db.autoBidLimits[result.auction.id]?.[user.id]
        ),
        extended: result.extended,
        message: result.message,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to place bid.';
      res.status(400).json({ error: message });
    }
  }
);

app.post(
  '/api/auctions/:id/buy-now',
  requireAuth,
  rateLimit({ windowMs: 60000, max: 10, keyPrefix: 'buy_now' }),
  async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const shippingInput = req.body?.shipping || {};
    const paymentMethod = sanitizeText(req.body?.paymentMethod, 40) || 'va_bca';

    try {
      const dbForFrame = loadDb();
      const frameOptionId = sanitizeText(req.body?.frameOptionId, 60);
      const selectedFrame = frameOptionId
        ? (() => {
            const found = (dbForFrame.settings.frameOptions || []).find(
              (f) => f.id === frameOptionId && f.enabled
            );
            return found
              ? {
                  id: found.id,
                  name: found.name,
                  colorHex: found.colorHex,
                  priceIdr: Math.max(0, Math.round(found.priceIdr)),
                }
              : undefined;
          })()
        : undefined;
      const result = await buyItNowAtomic({
        auctionId: String(req.params.id),
        buyer: {
          id: user.id,
          name: sanitizeText(req.body?.buyerName, 80) || user.name,
          email: sanitizeText(req.body?.buyerEmail, 120) || user.email,
          phone: sanitizeText(req.body?.buyerPhone, 40) || '-',
        },
        shippingInput: {
          method: shippingInput.method === 'self_pickup' ? 'self_pickup' : 'cargo_volumetric',
          destinationCity: sanitizeText(shippingInput.destinationCity, 80) || 'Jabodetabek (Greater Jakarta)',
          address: sanitizeText(shippingInput.address, 280) || '-',
          woodenCrateSelected: Boolean(shippingInput.woodenCrateSelected),
          insuranceSelected: Boolean(shippingInput.insuranceSelected),
          pickupDate: sanitizeText(shippingInput.pickupDate, 40),
          pickupSlot: sanitizeText(shippingInput.pickupSlot, 40),
        },
        paymentMethod,
        selectedFrame,
        broadcast: broadcastSse,
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to process Buy It Now.';
      res.status(400).json({ error: message });
    }
  }
);

app.post(
  '/api/orders/direct',
  requireAuth,
  rateLimit({ windowMs: 60000, max: 15, keyPrefix: 'direct_order' }),
  async (req: AuthenticatedRequest, res) => {
    const artworkId = sanitizeText(req.body?.artworkId, 60);
    if (!artworkId) {
      res.status(400).json({ error: 'Artwork ID is required.' });
      return;
    }

    try {
      const order = await withAuctionLock(`artwork:${artworkId}`, async () => {
        const db = loadDb();
        const artwork = db.artworks.find((a) => a.id === artworkId);
        if (!artwork) throw new Error('Artwork not found.');
        if (
          (artwork.status !== 'available' && artwork.status !== 'in_auction') ||
          getArtworkStock(artwork) <= 0
        ) {
          throw new Error('This artwork is no longer available for direct acquisition.');
        }
        if (artwork.saleMode === 'auction') {
          throw new Error('This artwork is available via auction only.');
        }

        const user = req.user!;
        const shipping = req.body?.shipping || {};
        const shippingMethod: ShippingMethod =
          shipping.method === 'self_pickup' ? 'self_pickup' : 'cargo_volumetric';

        const frameOptionId = sanitizeText(req.body?.frameOptionId, 60);
        const matchedFrame = frameOptionId
          ? (db.settings.frameOptions || []).find((f) => f.id === frameOptionId && f.enabled)
          : undefined;
        const selectedFrame: SelectedFrameInfo | undefined = matchedFrame
          ? {
              id: matchedFrame.id,
              name: matchedFrame.name,
              colorHex: matchedFrame.colorHex,
              priceIdr: Math.max(0, Math.round(matchedFrame.priceIdr)),
            }
          : undefined;
        const framePrice = selectedFrame ? selectedFrame.priceIdr : 0;

        const quote = calculateShippingQuote(artwork, db.settings, {
          method: shippingMethod,
          destinationCity: sanitizeText(shipping.destinationCity, 80) || 'Jabodetabek (Greater Jakarta)',
          woodenCrateSelected: Boolean(shipping.woodenCrateSelected),
          insuranceSelected: Boolean(shipping.insuranceSelected),
          declaredValue: artwork.priceIdr + framePrice,
        });

        const newOrder: Order = {
          id: `ord-${crypto.randomBytes(4).toString('hex')}`,
          orderCode: `SG-DIR-${new Date().getFullYear()}-${String(db.orders.length + 101)}`,
          type: 'direct_buy',
          artworkId: artwork.id,
          artworkTitle: artwork.title,
          artworkImage: artwork.images[0] || '/gallery/featured.jpeg',
          buyerId: user.id,
          buyerName: sanitizeText(req.body?.buyerName, 80) || user.name,
          buyerEmail: sanitizeText(req.body?.buyerEmail, 120) || user.email,
          buyerPhone: sanitizeText(req.body?.buyerPhone, 40) || '-',
          itemPrice: artwork.priceIdr,
          selectedFrame,
          framePrice,
          depositApplied: 0,
          shippingMethod,
          shippingDetails: {
            destinationCity: quote.destinationCity,
            address:
              shippingMethod === 'self_pickup'
                ? db.settings.pickupAddress
                : sanitizeText(shipping.address, 280) || '-',
            volumetricWeightKg: quote.volumetricWeightKg,
            actualWeightKg: quote.actualWeightKg,
            chargeableWeightKg: quote.chargeableWeightKg,
            baseShippingCost: quote.baseShippingCost,
            woodenCrateSelected: quote.woodenCrateSelected,
            woodenCrateCost: quote.woodenCrateCost,
            insuranceSelected: quote.insuranceSelected,
            insuranceCost: quote.insuranceCost,
            pickupDate: sanitizeText(shipping.pickupDate, 40),
            pickupSlot: sanitizeText(shipping.pickupSlot, 40),
          },
          totalAmount: artwork.priceIdr + framePrice + quote.totalShippingCost,
          paymentStatus: 'pending',
          fulfillmentStatus: 'awaiting_payment',
          paymentMethod: sanitizeText(req.body?.paymentMethod, 40) || 'va_bca',
          paymentGatewayRef: `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          paymentExpiresAt: new Date(Date.now() + PAYMENT_EXPIRY_MS).toISOString(),
          stockReserved: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        db.orders.unshift(newOrder);
        reserveOneArtworkUnit(artwork, new Date().toISOString());

        createNotification(
          db,
          {
            userId: user.id,
            type: 'order',
            title: 'Direct Acquisition Order Created',
            message: `Order ${newOrder.orderCode} for "${artwork.title}" is awaiting payment.`,
            artworkId: artwork.id,
            orderId: newOrder.id,
          },
          broadcastSse
        );

        addAuditLog(db, {
          actorId: user.id,
          actorName: newOrder.buyerName,
          actorRole: 'buyer',
          action: 'CREATE_DIRECT_ORDER',
          targetType: 'order',
          targetId: newOrder.id,
          details: `Direct acquisition "${artwork.title}" (${newOrder.orderCode}).`,
        });

        await saveDb();
        broadcastSse('artwork:updated', { artwork });
        return newOrder;
      });

      res.json({ order });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create order.';
      res.status(400).json({ error: message });
    }
  }
);

app.post(
  '/api/orders/cart',
  requireAuth,
  rateLimit({ windowMs: 60000, max: 15, keyPrefix: 'cart_order' }),
  async (req: AuthenticatedRequest, res) => {
    const rawIds: unknown[] = Array.isArray(req.body?.artworkIds) ? req.body.artworkIds : [];
    const artworkIds = Array.from(
      new Set(rawIds.map((id) => sanitizeText(id, 60)).filter(Boolean))
    ).slice(0, 20);

    if (artworkIds.length === 0) {
      res.status(400).json({ error: 'Your cart is empty.' });
      return;
    }

    try {
      const result = await withAuctionLock('cart-checkout', async () => {
        const db = loadDb();
        const artworks: Artwork[] = [];
        for (const id of artworkIds) {
          const art = db.artworks.find((a) => a.id === id);
          if (!art) throw new Error('One or more artworks in your cart were not found.');
          if (art.status !== 'available' || getArtworkStock(art) <= 0) {
            throw new Error(`"${art.title}" is no longer available for purchase.`);
          }
          if (art.saleMode === 'auction') {
            throw new Error(`"${art.title}" is available via auction only.`);
          }
          artworks.push(art);
        }

        const user = req.user!;
        const shipping = req.body?.shipping || {};
        const shippingMethod: ShippingMethod =
          shipping.method === 'self_pickup' ? 'self_pickup' : 'cargo_volumetric';
        const destinationCity =
          sanitizeText(shipping.destinationCity, 80) || 'Jabodetabek (Greater Jakarta)';
        const paymentMethod = sanitizeText(req.body?.paymentMethod, 40) || 'va_bca';
        const buyerName = sanitizeText(req.body?.buyerName, 80) || user.name;
        const buyerEmail = sanitizeText(req.body?.buyerEmail, 120) || user.email;
        const buyerPhone = sanitizeText(req.body?.buyerPhone, 40) || '-';
        const paymentGatewayRef = `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

        const combinedQuote = computeCombinedCartQuote(artworks, db, {
          method: shippingMethod,
          destinationCity,
          woodenCrateSelected: Boolean(shipping.woodenCrateSelected),
          insuranceSelected: Boolean(shipping.insuranceSelected),
        });

        const createdOrders: Order[] = [];
        const nowIso = new Date().toISOString();

        const caps = getPaymentCapabilities();
        const isStripe = paymentMethod === 'stripe_card' && caps.stripeConfigured;
        const isMidtrans =
          ['va_bca', 'qris', 'cc_escrow'].includes(paymentMethod) && caps.midtransConfigured;
        const isWireTransfer = paymentMethod === 'wire_transfer';
        const isLiveGateway = isStripe || isMidtrans;
        const initialPaymentStatus: Order['paymentStatus'] =
          isLiveGateway || isWireTransfer ? 'pending' : 'paid';
        const initialFulfillmentStatus: Order['fulfillmentStatus'] =
          isLiveGateway || isWireTransfer
            ? 'awaiting_payment'
            : shippingMethod === 'self_pickup'
              ? 'ready_for_pickup'
              : 'crating';

        const paymentStage: RentalPaymentStage =
          req.body?.paymentStage === 'dp' ? 'dp' : 'full';
        const shippingMode: RentalShippingMode =
          req.body?.shippingMode === 'pickup' || shippingMethod === 'self_pickup'
            ? 'pickup'
            : req.body?.shippingMode === 'external_cargo'
              ? 'external_cargo'
              : 'self_courier';

        const rawFrameSelections =
          req.body?.frameSelections && typeof req.body.frameSelections === 'object'
            ? (req.body.frameSelections as Record<string, unknown>)
            : {};

        for (let idx = 0; idx < artworks.length; idx++) {
          const artwork = artworks[idx];
          const frameOptionId = sanitizeText(rawFrameSelections[artwork.id], 60);
          const matchedFrame = frameOptionId
            ? (db.settings.frameOptions || []).find((f) => f.id === frameOptionId && f.enabled)
            : undefined;
          const selectedFrame: SelectedFrameInfo | undefined = matchedFrame
            ? {
                id: matchedFrame.id,
                name: matchedFrame.name,
                colorHex: matchedFrame.colorHex,
                priceIdr: Math.max(0, Math.round(matchedFrame.priceIdr)),
              }
            : undefined;
          const framePrice = selectedFrame ? selectedFrame.priceIdr : 0;

          const itemQuote = calculateShippingQuote(artwork, db.settings, {
            method: shippingMethod,
            destinationCity,
            woodenCrateSelected: Boolean(shipping.woodenCrateSelected),
            insuranceSelected: Boolean(shipping.insuranceSelected),
            declaredValue: artwork.priceIdr + framePrice,
          });
          const itemTotal = artwork.priceIdr + framePrice + itemQuote.totalShippingCost;

          const newOrder: Order = {
            id: `ord-${crypto.randomBytes(4).toString('hex')}`,
            orderCode: `SG-CRT-${new Date().getFullYear()}-${String(db.orders.length + 101)}`,
            type: 'direct_buy',
            artworkId: artwork.id,
            artworkTitle: artwork.title,
            artworkImage: artwork.images[0] || '/gallery/featured.jpeg',
            buyerId: user.id,
            buyerName,
            buyerEmail,
            buyerPhone,
            itemPrice: artwork.priceIdr,
            selectedFrame,
            framePrice,
            depositApplied: 0,
            shippingMethod,
            shippingMode,
            shippingDetails: {
              destinationCity: itemQuote.destinationCity,
              address:
                shippingMethod === 'self_pickup'
                  ? db.settings.pickupAddress
                  : sanitizeText(shipping.address, 280) || '-',
              volumetricWeightKg: itemQuote.volumetricWeightKg,
              actualWeightKg: itemQuote.actualWeightKg,
              chargeableWeightKg: itemQuote.chargeableWeightKg,
              baseShippingCost: itemQuote.baseShippingCost,
              woodenCrateSelected: itemQuote.woodenCrateSelected,
              woodenCrateCost: itemQuote.woodenCrateCost,
              insuranceSelected: itemQuote.insuranceSelected,
              insuranceCost: itemQuote.insuranceCost,
              pickupDate: sanitizeText(shipping.pickupDate, 40),
              pickupSlot: sanitizeText(shipping.pickupSlot, 40),
            },
            totalAmount: itemTotal,
            paymentStatus: initialPaymentStatus,
            fulfillmentStatus: initialFulfillmentStatus,
            paymentMethod,
            paymentGatewayRef,
            paymentStage,
            amountPaidIdr: initialPaymentStatus === 'paid' ? itemTotal : 0,
            remainingBalanceIdr: initialPaymentStatus === 'paid' ? 0 : itemTotal,
            preShipPhotos: [],
            paymentExpiresAt:
              initialPaymentStatus === 'pending'
                ? new Date(Date.now() + PAYMENT_EXPIRY_MS).toISOString()
                : undefined,
            stockReserved: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          };

          db.orders.unshift(newOrder);
          createdOrders.push(newOrder);
          reserveOneArtworkUnit(artwork, nowIso);
        }

        const grandTotal = createdOrders.reduce((sum, o) => sum + o.totalAmount, 0);
        const appUrl = resolvePublicAppUrl(req.headers.origin as string | undefined);
        const rawCurrency = sanitizeText(req.body?.currency, 10).toUpperCase();
        const checkoutCurrency: SupportedCurrency =
          rawCurrency === 'IDR' ||
          rawCurrency === 'SGD' ||
          rawCurrency === 'EUR' ||
          rawCurrency === 'GBP'
            ? rawCurrency
            : db.settings.defaultCurrency || 'USD';

        let paymentRedirectUrl: string | undefined;
        let gateway: 'stripe' | 'midtrans' | 'manual_wire' | 'simulation' = 'simulation';

        if (isStripe) {
          try {
            const session = await createStripeCheckoutSession({
              orders: createdOrders,
              currency: checkoutCurrency,
              settings: db.settings,
              appUrl,
              paymentGatewayRef,
              customerEmail: buyerEmail,
            });
            paymentRedirectUrl = session.url;
            gateway = 'stripe';
          } catch (gwErr) {
            const createdSet = new Set(createdOrders.map((o) => o.id));
            db.orders = db.orders.filter((o) => !createdSet.has(o.id));
            throw gwErr;
          }
        } else if (isMidtrans) {
          try {
            const snap = await createMidtransSnapTransaction({
              orders: createdOrders,
              appUrl,
              paymentGatewayRef,
              customerName: buyerName,
              customerEmail: buyerEmail,
              customerPhone: buyerPhone,
            });
            paymentRedirectUrl = snap.redirectUrl;
            gateway = 'midtrans';
          } catch (gwErr) {
            const createdSet = new Set(createdOrders.map((o) => o.id));
            db.orders = db.orders.filter((o) => !createdSet.has(o.id));
            throw gwErr;
          }
        } else if (isWireTransfer) {
          gateway = 'manual_wire';
        }

        createNotification(
          db,
          {
            userId: user.id,
            type: 'order',
            title:
              initialPaymentStatus === 'paid'
                ? `Cart Acquisition Confirmed (${createdOrders.length} ${
                    createdOrders.length === 1 ? 'work' : 'works'
                  })`
                : `Order Registered — Awaiting Payment (${createdOrders.length} ${
                    createdOrders.length === 1 ? 'work' : 'works'
                  })`,
            message:
              initialPaymentStatus === 'paid'
                ? `Payment confirmed for ${createdOrders.map((o) => o.artworkTitle).join(', ')}. Reference: ${paymentGatewayRef}.`
                : `Order ${createdOrders.map((o) => o.orderCode).join(', ')} created. Complete payment (${paymentGatewayRef}).`,
            artworkId: artworks[0].id,
            orderId: createdOrders[0].id,
          },
          broadcastSse
        );

        addAuditLog(db, {
          actorId: user.id,
          actorName: buyerName,
          actorRole: 'buyer',
          action:
            initialPaymentStatus === 'paid' ? 'CART_CHECKOUT_PAID' : 'CART_CHECKOUT_CREATED',
          targetType: 'order',
          targetId: createdOrders.map((o) => o.id).join(','),
          details: `Cart checkout (${gateway}) for ${createdOrders.length} artwork(s) totaling IDR ${grandTotal.toLocaleString('en-US')} (${paymentGatewayRef}).`,
        });

        await saveDb();
        void sendOrderConfirmationEmail(createdOrders, db.settings).catch(() => undefined);
        broadcastSse('artwork:updated', { cartOrderRefs: createdOrders.map((o) => o.id) });
        return {
          orders: createdOrders,
          shippingQuote: combinedQuote,
          grandTotal,
          gateway,
          paymentRedirectUrl,
        };
      });

      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to process cart checkout.';
      res.status(400).json({ error: message });
    }
  }
);

app.post(
  '/api/orders/:id/pay',
  requireAuth,
  rateLimit({ windowMs: 60000, max: 20, keyPrefix: 'pay_order' }),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.buyerId !== req.user!.id && req.user!.role === 'buyer') {
      res.status(403).json({ error: 'You do not have access to this order.' });
      return;
    }

    // Allow updating frame option while order is still pending
    if (order.paymentStatus === 'pending' && req.body?.frameOptionId !== undefined) {
      const fid = sanitizeText(req.body.frameOptionId, 60);
      if (!fid) {
        order.selectedFrame = undefined;
        order.framePrice = 0;
      } else {
        const matched = (db.settings.frameOptions || []).find((f) => f.id === fid && f.enabled);
        if (matched) {
          order.selectedFrame = {
            id: matched.id,
            name: matched.name,
            colorHex: matched.colorHex,
            priceIdr: Math.max(0, Math.round(matched.priceIdr)),
          };
          order.framePrice = order.selectedFrame.priceIdr;
        }
      }
    }

    // Allow updating shipping options before settling payment (e.g. auction winners)
    if (req.body?.shipping) {
      const artwork = db.artworks.find((a) => a.id === order.artworkId);
      if (artwork) {
        const s = req.body.shipping;
        const method: ShippingMethod =
          s.method === 'self_pickup' ? 'self_pickup' : 'cargo_volumetric';
        const framePrice = order.framePrice || 0;
        const quote = calculateShippingQuote(artwork, db.settings, {
          method,
          destinationCity: sanitizeText(s.destinationCity, 80) || 'Jabodetabek (Greater Jakarta)',
          woodenCrateSelected: Boolean(s.woodenCrateSelected),
          insuranceSelected: Boolean(s.insuranceSelected),
          declaredValue: order.itemPrice + framePrice,
        });
        order.shippingMethod = method;
        order.shippingDetails = {
          destinationCity: quote.destinationCity,
          address:
            method === 'self_pickup'
              ? db.settings.pickupAddress
              : sanitizeText(s.address, 280) || order.shippingDetails.address,
          volumetricWeightKg: quote.volumetricWeightKg,
          actualWeightKg: quote.actualWeightKg,
          chargeableWeightKg: quote.chargeableWeightKg,
          baseShippingCost: quote.baseShippingCost,
          woodenCrateSelected: quote.woodenCrateSelected,
          woodenCrateCost: quote.woodenCrateCost,
          insuranceSelected: quote.insuranceSelected,
          insuranceCost: quote.insuranceCost,
          pickupDate: sanitizeText(s.pickupDate, 40),
          pickupSlot: sanitizeText(s.pickupSlot, 40),
        };
        order.totalAmount = Math.max(
          0,
          order.itemPrice + framePrice - order.depositApplied + quote.totalShippingCost
        );
      }
    }

    if (req.body?.paymentMethod) {
      order.paymentMethod = sanitizeText(req.body.paymentMethod, 40);
    }
    if (req.body?.buyerPhone) {
      order.buyerPhone = sanitizeText(req.body.buyerPhone, 40);
    }

    const caps = getPaymentCapabilities();
    const isStripe = order.paymentMethod === 'stripe_card' && caps.stripeConfigured;
    const isMidtrans =
      ['va_bca', 'qris', 'cc_escrow'].includes(order.paymentMethod) && caps.midtransConfigured;
    const isWireTransfer = order.paymentMethod === 'wire_transfer';
    const appUrl = resolvePublicAppUrl(req.headers.origin as string | undefined);
    const rawCurrency = sanitizeText(req.body?.currency, 10).toUpperCase();
    const checkoutCurrency: SupportedCurrency =
      rawCurrency === 'IDR' ||
      rawCurrency === 'SGD' ||
      rawCurrency === 'EUR' ||
      rawCurrency === 'GBP'
        ? rawCurrency
        : db.settings.defaultCurrency || 'USD';

    if (isStripe || isMidtrans) {
      order.paymentStatus = 'pending';
      order.fulfillmentStatus = 'awaiting_payment';
      order.updatedAt = new Date().toISOString();
      try {
        let paymentRedirectUrl = '';
        if (isStripe) {
          const session = await createStripeCheckoutSession({
            orders: [order],
            currency: checkoutCurrency,
            settings: db.settings,
            appUrl,
            paymentGatewayRef: order.paymentGatewayRef,
            customerEmail: order.buyerEmail,
          });
          paymentRedirectUrl = session.url;
        } else {
          const snap = await createMidtransSnapTransaction({
            orders: [order],
            appUrl,
            paymentGatewayRef: order.paymentGatewayRef,
            customerName: order.buyerName,
            customerEmail: order.buyerEmail,
            customerPhone: order.buyerPhone,
          });
          paymentRedirectUrl = snap.redirectUrl;
        }
        await saveDb();
        void sendOrderConfirmationEmail([order], db.settings).catch(() => undefined);
        res.json({
          order,
          gateway: isStripe ? 'stripe' : 'midtrans',
          paymentRedirectUrl,
        });
        return;
      } catch (gwErr) {
        const msg = gwErr instanceof Error ? gwErr.message : 'Payment gateway error.';
        res.status(400).json({ error: msg });
        return;
      }
    }

    if (req.body?.paymentStage === 'dp' || req.body?.paymentStage === 'full') {
      order.paymentStage = req.body.paymentStage;
    }
    if (
      req.body?.shippingMode === 'self_courier' ||
      req.body?.shippingMode === 'external_cargo' ||
      req.body?.shippingMode === 'pickup'
    ) {
      order.shippingMode = req.body.shippingMode;
    }
    if (isWireTransfer) {
      order.paymentStatus = 'pending';
      order.fulfillmentStatus = 'awaiting_payment';
      order.amountPaidIdr = order.amountPaidIdr ?? 0;
      order.remainingBalanceIdr = Math.max(0, order.totalAmount - (order.amountPaidIdr ?? 0));
      order.updatedAt = new Date().toISOString();
      await saveDb();
      void sendOrderConfirmationEmail([order], db.settings).catch(() => undefined);
      res.json({ order, gateway: 'manual_wire' });
      return;
    }

    order.paymentStatus = 'paid';
    order.fulfillmentStatus =
      order.shippingMethod === 'self_pickup' ? 'ready_for_pickup' : 'crating';
    order.updatedAt = new Date().toISOString();

    createNotification(
      db,
      {
        userId: order.buyerId,
        type: 'order',
        title: 'Payment Confirmed',
        message: `Order ${order.orderCode} is paid in full. Your piece is now queued for ${
          order.shippingMethod === 'self_pickup' ? 'studio self-pickup' : 'crating & cargo dispatch'
        }.`,
        artworkId: order.artworkId,
        orderId: order.id,
      },
      broadcastSse
    );

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: 'buyer',
      action: 'ORDER_PAID',
      targetType: 'order',
      targetId: order.id,
      details: `Order paid IDR ${order.totalAmount.toLocaleString('en-US')} (${order.paymentGatewayRef}).`,
    });

    await saveDb();
    void sendOrderConfirmationEmail([order], db.settings).catch(() => undefined);
    broadcastSse('artwork:updated', { orderId: order.id });
    res.json({ order, gateway: 'simulation' });
  }
);

app.get('/api/orders/:id/status', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (order.buyerId !== req.user!.id && req.user!.role === 'buyer') {
    res.status(403).json({ error: 'You do not have access to this order.' });
    return;
  }
  res.json({ order });
});

async function settleGatewayPaidOrders(
  paymentRef: string,
  providerLabel: string
): Promise<boolean> {
  const db = loadDb();
  const matchingOrders = db.orders.filter((o) => o.paymentGatewayRef === paymentRef);
  if (matchingOrders.length === 0) return false;

  const nowIso = new Date().toISOString();
  for (const order of matchingOrders) {
    order.paymentStatus = 'paid';
    order.fulfillmentStatus =
      order.shippingMethod === 'self_pickup' ? 'ready_for_pickup' : 'crating';
    order.updatedAt = nowIso;

    const art = db.artworks.find((a) => a.id === order.artworkId);
    if (art && !order.stockReserved) {
      reserveOneArtworkUnit(art, nowIso);
      order.stockReserved = true;
    }

    createNotification(
      db,
      {
        userId: order.buyerId,
        type: 'order',
        title: `Payment Verified (${order.orderCode})`,
        message: `Your payment via ${providerLabel} (${paymentRef}) is confirmed.`,
        artworkId: order.artworkId,
        orderId: order.id,
      },
      broadcastSse
    );
  }

  addAuditLog(db, {
    actorId: 'webhook',
    actorName: providerLabel,
    actorRole: 'system',
    action: 'WEBHOOK_PAYMENT_PAID',
    targetType: 'order',
    targetId: matchingOrders.map((o) => o.id).join(','),
    details: `${providerLabel} confirmed payment for reference ${paymentRef}.`,
  });

  await saveDb();
  void sendOrderConfirmationEmail(matchingOrders, db.settings).catch(() => undefined);
  broadcastSse('artwork:updated', { paymentRef });
  return true;
}

// Stripe Webhook (HMAC-SHA256 verified)
app.post('/api/webhooks/stripe', async (req, res) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    res.status(503).json({ error: 'Stripe webhook secret is not configured.' });
    return;
  }
  const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
  const sigHeader = req.headers['stripe-signature'] as string | undefined;
  if (!rawBody || !verifyStripeWebhookSignature(rawBody, sigHeader, webhookSecret)) {
    res.status(401).json({ error: 'Invalid Stripe webhook signature.' });
    return;
  }

  const event = req.body as {
    type?: string;
    data?: { object?: { metadata?: { paymentGatewayRef?: string } } };
  };
  if (event.type === 'checkout.session.completed') {
    const ref = sanitizeText(event.data?.object?.metadata?.paymentGatewayRef, 80);
    if (ref) {
      await settleGatewayPaidOrders(ref, 'Stripe');
    }
  }
  res.json({ received: true });
});

// Midtrans Webhook (SHA512 verified)
app.post('/api/webhooks/midtrans', async (req, res) => {
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  if (!serverKey) {
    res.status(503).json({ error: 'Midtrans server key is not configured.' });
    return;
  }
  const b = req.body || {};
  const valid = verifyMidtransSignature({
    orderId: String(b.order_id || ''),
    statusCode: String(b.status_code || ''),
    grossAmount: String(b.gross_amount || ''),
    signatureKey: String(b.signature_key || ''),
    serverKey,
  });
  if (!valid) {
    res.status(401).json({ error: 'Invalid Midtrans webhook signature.' });
    return;
  }

  const txStatus = String(b.transaction_status || '').toLowerCase();
  const fraudStatus = String(b.fraud_status || 'accept').toLowerCase();
  const ref = sanitizeText(b.order_id, 80);

  if (
    ref &&
    (txStatus === 'settlement' || (txStatus === 'capture' && fraudStatus === 'accept'))
  ) {
    await settleGatewayPaidOrders(ref, 'Midtrans');
  }
  res.json({ received: true });
});

// Payment Gateway Webhook
app.post('/api/webhooks/payment', async (req, res) => {
  const configuredSecret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();
  if (!configuredSecret) {
    res.status(503).json({ error: 'PAYMENT_WEBHOOK_SECRET is not configured on the server.' });
    return;
  }
  const provided = req.headers['x-webhook-secret'];
  if (provided !== configuredSecret) {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }

  const paymentRef = sanitizeText(req.body?.paymentRef, 80);
  const status = req.body?.status === 'failed' ? 'failed' : 'paid';
  if (!paymentRef) {
    res.status(400).json({ error: 'paymentRef is required.' });
    return;
  }

  if (status === 'paid') {
    const matched = await settleGatewayPaidOrders(paymentRef, 'Payment Webhook');
    if (matched) {
      res.json({ ok: true, target: 'order', status });
      return;
    }
  } else {
    const db = loadDb();
    const order = db.orders.find((o) => o.paymentGatewayRef === paymentRef);
    if (order) {
      order.paymentStatus = 'failed';
      order.updatedAt = new Date().toISOString();
      addAuditLog(db, {
        actorId: 'webhook',
        actorName: 'Payment Gateway',
        actorRole: 'system',
        action: 'WEBHOOK_PAYMENT',
        targetType: 'order',
        targetId: order.id,
        details: `Webhook status '${status}' for reference ${paymentRef}.`,
      });
      await saveDb();
      res.json({ ok: true, target: 'order', status });
      return;
    }
  }

  res.status(404).json({ error: 'Payment reference not found.' });
});

// --- CMS Admin Endpoints ---
app.get('/api/admin/overview', requireAdmin(), (_req, res) => {
  const db = loadDb();
  const storage = getStorageStatus();
  const caps = getPaymentCapabilities();
  const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
  const hasOwnerAccount = db.accounts.some((a) => a.role === 'owner');
  res.json({
    artworks: db.artworks,
    auctions: db.auctions,
    deposits: db.deposits,
    orders: db.orders,
    rentals: db.rentals || [],
    events: db.events || [],
    editorial: db.editorial,
    settings: db.settings,
    auditLogs: db.auditLogs,
    staffAccounts: db.accounts
      .filter((a) => a.role === 'owner' || a.role === 'staff')
      .map(({ passwordHash: _pw, ...safe }) => ({
        ...safe,
        cmsRole:
          safe.role === 'owner'
            ? undefined
            : (safe as { cmsRole?: 'manager' | 'curator' }).cmsRole ||
              (Array.isArray(safe.permissions) &&
              safe.permissions.length === 1 &&
              safe.permissions.includes('catalog')
                ? ('curator' as const)
                : ('manager' as const)),
      })),
    buyerAccounts: db.accounts
      .filter((a) => a.role === 'buyer')
      .map((a) => ({
        id: a.id,
        name: a.name,
        email: a.email,
        alias: a.alias,
        emailVerified: Boolean(a.emailVerified),
        createdAt: a.createdAt,
      })),
    readiness: {
      storageMode: storage.mode,
      storageDetail: storage.detail,
      ownerConfigured: hasEnvPasscode || hasOwnerAccount,
      stripeConfigured: caps.stripeConfigured,
      midtransConfigured: caps.midtransConfigured,
      smtpConfigured: caps.smtpConfigured,
      webhookSecretConfigured: Boolean(process.env.PAYMENT_WEBHOOK_SECRET?.trim()),
      appUrl: resolvePublicAppUrl(),
    },
    serverTime: Date.now(),
  });
});

function sanitizeProvenanceList(raw: unknown): ProvenanceEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: ProvenanceEntry[] = [];
  for (const item of raw.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const year = sanitizeText(rec.year, 20);
    const event = sanitizeText(rec.event, 240);
    const holder = sanitizeText(rec.holder, 140);
    if (year || event || holder) {
      entries.push({ year, event, holder });
    }
  }
  return entries;
}

function sanitizeWallImageUrl(raw: unknown): string {
  if (
    raw === 'builtin:living_room' ||
    raw === 'builtin:bedroom' ||
    raw === 'builtin:museum'
  ) {
    return raw;
  }
  return sanitizeImageOrDocUrl(raw);
}

function clampWallNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function sanitizePreviewSettings(raw: unknown): ArtworkPreviewSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const settings: ArtworkPreviewSettings = {};
  if (typeof r.defaultWallPreset === 'string') {
    const presetId = sanitizeText(r.defaultWallPreset, 80);
    if (presetId && presetId !== 'custom_photo') {
      settings.defaultWallPreset = presetId;
    }
  }
  if (
    r.defaultPedestalPreset === 'pedestal' ||
    r.defaultPedestalPreset === 'table' ||
    r.defaultPedestalPreset === 'vitrine'
  ) {
    settings.defaultPedestalPreset = r.defaultPedestalPreset;
  }
  if (r.defaultWallWidthCm !== undefined && Number(r.defaultWallWidthCm) > 0) {
    settings.defaultWallWidthCm = Math.min(800, Math.max(120, Number(r.defaultWallWidthCm)));
  }
  if (r.defaultSurfaceWidthCm !== undefined && Number(r.defaultSurfaceWidthCm) > 0) {
    settings.defaultSurfaceWidthCm = Math.min(400, Math.max(60, Number(r.defaultSurfaceWidthCm)));
  }
  if (
    r.defaultFrameTone === 'walnut' ||
    r.defaultFrameTone === 'oak' ||
    r.defaultFrameTone === 'none'
  ) {
    settings.defaultFrameTone = r.defaultFrameTone;
  }
  if (typeof r.allowCustomUpload === 'boolean') {
    settings.allowCustomUpload = r.allowCustomUpload;
  }
  if (typeof r.allowDimensionControls === 'boolean') {
    settings.allowDimensionControls = r.allowDimensionControls;
  }
  if (typeof r.allowFrameSelection === 'boolean') {
    settings.allowFrameSelection = r.allowFrameSelection;
  }
  return Object.keys(settings).length > 0 ? settings : undefined;
}

function sanitizeRentalConfig(raw: unknown): ArtworkRentalConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const enabled = Boolean(r.enabled);
  const dailyRateIdr = Math.max(0, Math.round(Number(r.dailyRateIdr) || 0));
  const weeklyRateRaw = Math.max(0, Math.round(Number(r.weeklyRateIdr) || 0));
  const monthlyRateIdr = Math.max(0, Math.round(Number(r.monthlyRateIdr) || 0));
  const securityDepositIdr = Math.max(0, Math.round(Number(r.securityDepositIdr) || 0));
  const minDays = Math.max(1, Math.min(365, Math.round(Number(r.minDays) || 1)));
  const maxDaysRaw = Math.round(Number(r.maxDays) || 0);
  const maxDays = maxDaysRaw >= minDays ? Math.min(365, maxDaysRaw) : undefined;
  const notes = sanitizeText(r.notes, 1500) || undefined;
  if (!enabled && dailyRateIdr === 0 && monthlyRateIdr === 0 && !notes) {
    return undefined;
  }
  return {
    enabled,
    dailyRateIdr,
    weeklyRateIdr: weeklyRateRaw > 0 ? weeklyRateRaw : undefined,
    monthlyRateIdr,
    securityDepositIdr,
    minDays,
    maxDays,
    notes,
  };
}

function parseIsoDateOnly(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const ms = Date.parse(`${trimmed}T00:00:00Z`);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().slice(0, 10);
}

function computeRentalQuote(
  artwork: Artwork,
  startDate: string,
  endDate: string,
  shippingMethod: ShippingMethod,
  destinationCity: string,
  settings: ReturnType<typeof loadDb>['settings']
): { quote?: RentalQuote; error?: string } {
  const rental = artwork.rental;
  if (!rental || !rental.enabled) {
    return { error: 'This artwork is not currently available for rent.' };
  }
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { error: 'Return date must be after the rental start date.' };
  }
  const todayUtc = new Date().toISOString().slice(0, 10);
  if (startDate < todayUtc) {
    return { error: 'Rental start date cannot be in the past.' };
  }
  const durationDays = Math.round((endMs - startMs) / (24 * 60 * 60 * 1000));
  const minDays = Math.max(1, rental.minDays || 1);
  if (durationDays < minDays) {
    return { error: `Minimum rental duration for this artwork is ${minDays} day(s).` };
  }
  if (rental.maxDays && durationDays > rental.maxDays) {
    return { error: `Maximum rental duration for this artwork is ${rental.maxDays} day(s).` };
  }

  let billingMode: 'daily' | 'weekly' | 'monthly' = 'daily';
  let rentalFeeIdr = 0;
  const dailyRate =
    rental.dailyRateIdr > 0
      ? rental.dailyRateIdr
      : rental.monthlyRateIdr > 0
        ? Math.ceil(rental.monthlyRateIdr / 30)
        : 0;

  if (durationDays >= 30 && rental.monthlyRateIdr > 0) {
    billingMode = 'monthly';
    const months = Math.floor(durationDays / 30);
    const remDays = durationDays % 30;
    rentalFeeIdr = Math.min(
      months * rental.monthlyRateIdr + remDays * dailyRate,
      Math.ceil(durationDays / 30) * rental.monthlyRateIdr
    );
  } else if (durationDays >= 7 && rental.weeklyRateIdr && rental.weeklyRateIdr > 0) {
    billingMode = 'weekly';
    const weeks = Math.floor(durationDays / 7);
    const remDays = durationDays % 7;
    const weeklyDailyFallback = dailyRate || Math.ceil(rental.weeklyRateIdr / 7);
    rentalFeeIdr = Math.min(
      weeks * rental.weeklyRateIdr + remDays * weeklyDailyFallback,
      Math.ceil(durationDays / 7) * rental.weeklyRateIdr
    );
  } else {
    billingMode = 'daily';
    rentalFeeIdr = durationDays * dailyRate;
  }

  const securityDepositIdr = Math.max(0, Math.round(rental.securityDepositIdr || 0));
  const shippingQuote = calculateShippingQuote(artwork, settings, {
    method: shippingMethod,
    destinationCity: destinationCity || 'Jabodetabek (Greater Jakarta)',
    woodenCrateSelected: true,
    insuranceSelected: true,
  });
  const shippingCostIdr = shippingMethod === 'self_pickup' ? 0 : shippingQuote.totalShippingCost;
  const totalDueIdr = rentalFeeIdr + securityDepositIdr + shippingCostIdr;

  return {
    quote: {
      artworkId: artwork.id,
      startDate,
      endDate,
      durationDays,
      billingMode,
      rentalFeeIdr,
      securityDepositIdr,
      shippingMethod,
      destinationCity: shippingMethod === 'self_pickup' ? 'Self-Pickup (Studio)' : shippingQuote.destinationCity,
      shippingCostIdr,
      totalDueIdr,
    },
  };
}

function clearLegacyHeroFeaturedOverride(db: ReturnType<typeof loadDb>) {
  db.editorial.featuredArtworkId = '';
  db.editorial.featuredBannerImage = '';
}

// --- Artwork Rental Endpoints ---
const RENTAL_BLOCKING_STATUSES = new Set<RentalStatus>([
  'pending_approval',
  'pending_payment',
  'awaiting_payment',
  'dp_confirmed',
  'paid_in_full',
  'packed',
  'shipped',
  'active',
  'active_rental',
  'return_inspection',
]);

const RENTAL_OCCUPIED_ARTWORK_STATUSES = new Set<RentalStatus>([
  'shipped',
  'active',
  'active_rental',
  'return_inspection',
]);

const RENTAL_RELEASE_STATUSES = new Set<RentalStatus>(['returned', 'completed', 'cancelled']);

function subtractOneDayIso(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

app.get('/api/rentals/availability/:artworkId', (req, res) => {
  const db = loadDb();
  const artworkId = sanitizeText(req.params.artworkId, 80);
  const bookedRanges = (db.rentals || [])
    .filter((r) => r.artworkId === artworkId && RENTAL_BLOCKING_STATUSES.has(r.status))
    .map((r) => ({
      startDate: r.startDate,
      endDate: r.endDate,
      status: r.status,
    }))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  res.json({ artworkId, bookedRanges });
});

app.post('/api/rentals/quote', (req, res) => {
  const db = loadDb();
  const artworkId = sanitizeText(req.body?.artworkId, 80);
  const startDate = parseIsoDateOnly(req.body?.startDate);
  const endDate = parseIsoDateOnly(req.body?.endDate);
  const shippingMethod: ShippingMethod =
    req.body?.shippingMethod === 'self_pickup' ? 'self_pickup' : 'cargo_volumetric';
  const destinationCity = sanitizeText(req.body?.destinationCity, 100);

  const artwork = db.artworks.find((a) => a.id === artworkId);
  if (!artwork || artwork.status === 'draft' || artwork.status === 'archived') {
    res.status(404).json({ error: 'Artwork not found.' });
    return;
  }
  if (!startDate || !endDate) {
    res.status(400).json({ error: 'Please select valid start and return dates.' });
    return;
  }
  const result = computeRentalQuote(
    artwork,
    startDate,
    endDate,
    shippingMethod,
    destinationCity,
    db.settings
  );
  if (result.error || !result.quote) {
    res.status(400).json({ error: result.error || 'Unable to calculate rental quote.' });
    return;
  }
  res.json({ quote: result.quote });
});

app.post(
  '/api/rentals',
  requireAuth,
  rateLimit({ windowMs: 60000, max: 15, keyPrefix: 'rental_create' }),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    if (!Array.isArray(db.rentals)) db.rentals = [];

    const artworkId = sanitizeText(req.body?.artworkId, 80);
    const startDate = parseIsoDateOnly(req.body?.startDate);
    const endDate = parseIsoDateOnly(req.body?.endDate);
    const shippingMode: RentalShippingMode =
      req.body?.shippingMode === 'pickup' || req.body?.shippingMethod === 'self_pickup'
        ? 'pickup'
        : req.body?.shippingMode === 'external_cargo'
          ? 'external_cargo'
          : 'self_courier';
    const shippingMethod: ShippingMethod =
      shippingMode === 'pickup' ? 'self_pickup' : 'cargo_volumetric';
    const paymentStage: RentalPaymentStage = req.body?.paymentStage === 'dp' ? 'dp' : 'full';
    const destinationCity =
      shippingMode === 'pickup'
        ? 'Self-Pickup (Studio)'
        : sanitizeText(req.body?.destinationCity, 100) || 'Jabodetabek (Greater Jakarta)';
    const deliveryAddress = sanitizeText(req.body?.deliveryAddress, 400);
    const renterPhone = sanitizeText(req.body?.renterPhone, 40);
    const organization = sanitizeText(req.body?.organization, 120) || undefined;
    const eventType = sanitizeText(req.body?.eventType, 80) || 'Home / Interior Styling';
    const notes = sanitizeText(req.body?.notes, 600) || undefined;

    const artwork = db.artworks.find((a) => a.id === artworkId);
    if (
      !artwork ||
      artwork.status === 'draft' ||
      artwork.status === 'archived' ||
      artwork.status === 'sold'
    ) {
      res.status(404).json({ error: 'This artwork is not available for rental.' });
      return;
    }
    if (!startDate || !endDate) {
      res.status(400).json({ error: 'Please select valid start and return dates.' });
      return;
    }
    if (!renterPhone) {
      res.status(400).json({ error: 'Phone / WhatsApp number is required for rental coordination.' });
      return;
    }
    if (shippingMode !== 'pickup' && !deliveryAddress) {
      res.status(400).json({ error: 'Delivery address is required for courier delivery.' });
      return;
    }

    const { quote, error } = computeRentalQuote(
      artwork,
      startDate,
      endDate,
      shippingMethod,
      destinationCity,
      db.settings
    );
    if (error || !quote) {
      res.status(400).json({ error: error || 'Unable to create rental booking.' });
      return;
    }

    const hasConflict = db.rentals.some(
      (r) =>
        r.artworkId === artwork.id &&
        RENTAL_BLOCKING_STATUSES.has(r.status) &&
        startDate < r.endDate &&
        endDate > r.startDate
    );
    if (hasConflict) {
      res.status(409).json({
        error: 'Selected dates overlap with an existing rental booking. Please choose different dates.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const year = nowIso.slice(0, 4);
    const rental: RentalBooking = {
      id: `rnt-${crypto.randomBytes(4).toString('hex')}`,
      rentalCode: `RNT-SG-${year}-${String(db.rentals.length + 1).padStart(3, '0')}`,
      artworkId: artwork.id,
      artworkTitle: artwork.title,
      artworkImage: artwork.images[0] || '/gallery/featured.jpeg',
      accessionNumber: artwork.accessionNumber,
      renterId: req.user!.id,
      renterName: req.user!.name,
      renterEmail: req.user!.email,
      renterPhone,
      organization,
      eventType,
      startDate: quote.startDate,
      endDate: quote.endDate,
      durationDays: quote.durationDays,
      billingMode: quote.billingMode,
      rentalFeeIdr: quote.rentalFeeIdr,
      securityDepositIdr: quote.securityDepositIdr,
      shippingMethod: quote.shippingMethod,
      shippingMode,
      destinationCity: quote.destinationCity,
      deliveryAddress: shippingMode === 'pickup' ? db.settings.pickupAddress : deliveryAddress,
      shippingCostIdr: quote.shippingCostIdr,
      totalDueIdr: quote.totalDueIdr,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      depositStatus: 'pending',
      paymentMethod: 'bank_transfer',
      paymentStage,
      amountPaidIdr: 0,
      remainingBalanceIdr: quote.totalDueIdr,
      balanceDueDate: paymentStage === 'dp' ? subtractOneDayIso(quote.startDate) : undefined,
      preShipPhotos: [],
      returnPhotos: [],
      notes,
      paymentExpiresAt: new Date(Date.now() + PAYMENT_EXPIRY_MS).toISOString(),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.rentals.unshift(rental);
    createNotification(
      db,
      {
        userId: req.user!.id,
        type: 'order',
        title: `Rental Booking Created — ${rental.rentalCode}`,
        message: `Your ${paymentStage.toUpperCase()} rental request for "${artwork.title}" (${rental.startDate} to ${rental.endDate}) is awaiting manual bank transfer and proof upload.`,
        artworkId: artwork.id,
      },
      broadcastSse
    );
    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: 'buyer',
      action: 'CREATE_RENTAL',
      targetType: 'rental',
      targetId: rental.id,
      details: `Requested rental ${rental.rentalCode} (${paymentStage.toUpperCase()}, ${shippingMode}) for "${artwork.title}" (${rental.startDate} → ${rental.endDate}, ${rental.durationDays}d).`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { artworkId: artwork.id });
    res.json({ rental });
  }
);

app.post(
  '/api/rentals/:id/proof',
  requireAuth,
  rateLimit({ windowMs: 60000, max: 20, keyPrefix: 'rental_proof' }),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    if (!Array.isArray(db.rentals)) db.rentals = [];
    const rental = db.rentals.find((r) => r.id === req.params.id);
    if (!rental) {
      res.status(404).json({ error: 'Rental booking not found.' });
      return;
    }
    const isAdmin = req.user!.role === 'owner' || req.user!.role === 'staff';
    if (!isAdmin && rental.renterId !== req.user!.id) {
      res.status(403).json({ error: 'You do not have permission to upload proof for this booking.' });
      return;
    }

    const stored = await validateAndStoreImage(req.body, 'rental-proof');
    if (stored.error || !stored.imageUrl) {
      res.status(400).json({ error: stored.error || 'Failed to upload transfer proof.' });
      return;
    }

    const nowIso = new Date().toISOString();
    rental.proofUrl = stored.imageUrl;
    rental.proofUploadedAt = nowIso;
    rental.updatedAt = nowIso;
    if (rental.status === 'pending_approval' || rental.status === 'awaiting_payment') {
      rental.status = 'pending_payment';
    }

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: isAdmin ? (req.user!.role === 'owner' ? 'owner' : 'staff') : 'buyer',
      action: 'UPLOAD_RENTAL_PROOF',
      targetType: 'rental',
      targetId: rental.id,
      details: `Uploaded transfer proof for ${rental.rentalCode} (${stored.fileName}).`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { rentalId: rental.id });
    res.json({ rental, proofUrl: stored.imageUrl });
  }
);

app.post(
  '/api/admin/rentals/:id/photos',
  requireAdmin('orders'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    if (!Array.isArray(db.rentals)) db.rentals = [];
    const rental = db.rentals.find((r) => r.id === req.params.id);
    if (!rental) {
      res.status(404).json({ error: 'Rental booking not found.' });
      return;
    }
    const kind: 'pre_ship' | 'return' = req.body?.kind === 'return' ? 'return' : 'pre_ship';
    const stored = await validateAndStoreImage(req.body, 'rental-insp');
    if (stored.error || !stored.imageUrl) {
      res.status(400).json({ error: stored.error || 'Failed to upload inspection photo.' });
      return;
    }

    if (kind === 'return') {
      rental.returnPhotos = [...(rental.returnPhotos || []), stored.imageUrl].slice(0, 12);
    } else {
      rental.preShipPhotos = [...(rental.preShipPhotos || []), stored.imageUrl].slice(0, 12);
    }
    rental.updatedAt = new Date().toISOString();

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: 'UPLOAD_RENTAL_INSPECTION_PHOTO',
      targetType: 'rental',
      targetId: rental.id,
      details: `Added ${kind} inspection photo for ${rental.rentalCode}.`,
    });
    await saveDb();
    res.json({ rental, imageUrl: stored.imageUrl });
  }
);

app.delete(
  '/api/admin/rentals/:id/photos',
  requireAdmin('orders'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    if (!Array.isArray(db.rentals)) db.rentals = [];
    const rental = db.rentals.find((r) => r.id === req.params.id);
    if (!rental) {
      res.status(404).json({ error: 'Rental booking not found.' });
      return;
    }
    const kind: 'pre_ship' | 'return' = req.body?.kind === 'return' ? 'return' : 'pre_ship';
    const imageUrl = sanitizeText(req.body?.imageUrl, 300);
    if (!imageUrl) {
      res.status(400).json({ error: 'Image URL is required.' });
      return;
    }
    if (kind === 'return') {
      rental.returnPhotos = (rental.returnPhotos || []).filter((u) => u !== imageUrl);
    } else {
      rental.preShipPhotos = (rental.preShipPhotos || []).filter((u) => u !== imageUrl);
    }
    rental.updatedAt = new Date().toISOString();
    await saveDb();
    res.json({ rental });
  }
);

app.patch(
  '/api/admin/rentals/:id',
  requireAdmin('orders'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    if (!Array.isArray(db.rentals)) db.rentals = [];
    const rental = db.rentals.find((r) => r.id === req.params.id);
    if (!rental) {
      res.status(404).json({ error: 'Rental booking not found.' });
      return;
    }

    const allowedStatuses: RentalStatus[] = [
      'pending_approval',
      'pending_payment',
      'awaiting_payment',
      'dp_confirmed',
      'paid_in_full',
      'packed',
      'shipped',
      'active',
      'active_rental',
      'return_inspection',
      'returned',
      'completed',
      'cancelled',
    ];
    const nowIso = new Date().toISOString();

    if (req.body?.status !== undefined && allowedStatuses.includes(req.body.status)) {
      rental.status = req.body.status as RentalStatus;
      if (rental.status === 'shipped' && !rental.shippedAt) {
        rental.shippedAt = nowIso;
      }
    }

    const prevPaymentStatus = rental.paymentStatus;
    if (
      req.body?.paymentStatus === 'unpaid' ||
      req.body?.paymentStatus === 'dp_paid' ||
      req.body?.paymentStatus === 'paid' ||
      req.body?.paymentStatus === 'refunded'
    ) {
      rental.paymentStatus = req.body.paymentStatus;
    }

    if (req.body?.paymentStage === 'dp' || req.body?.paymentStage === 'full') {
      rental.paymentStage = req.body.paymentStage;
    }

    if (req.body?.amountPaidIdr !== undefined) {
      const amt = Math.max(0, Math.round(Number(req.body.amountPaidIdr) || 0));
      rental.amountPaidIdr = Math.min(amt, rental.totalDueIdr);
    } else if (rental.paymentStatus === 'paid' && (rental.amountPaidIdr ?? 0) < rental.totalDueIdr) {
      rental.amountPaidIdr = rental.totalDueIdr;
    } else if (rental.paymentStatus === 'unpaid') {
      rental.amountPaidIdr = 0;
    }

    rental.remainingBalanceIdr = Math.max(0, rental.totalDueIdr - (rental.amountPaidIdr ?? 0));

    if (req.body?.balanceDueDate !== undefined) {
      const parsedDue = parseIsoDateOnly(req.body.balanceDueDate);
      rental.balanceDueDate = parsedDue || undefined;
    }

    if (
      (rental.paymentStatus === 'dp_paid' || rental.paymentStatus === 'paid') &&
      prevPaymentStatus !== rental.paymentStatus
    ) {
      rental.verifiedBy = req.user!.name;
      rental.verifiedAt = nowIso;
    }

    if (
      req.body?.depositStatus === 'pending' ||
      req.body?.depositStatus === 'held' ||
      req.body?.depositStatus === 'refunded' ||
      req.body?.depositStatus === 'forfeited'
    ) {
      rental.depositStatus = req.body.depositStatus;
    }

    if (
      req.body?.shippingMode === 'self_courier' ||
      req.body?.shippingMode === 'external_cargo' ||
      req.body?.shippingMode === 'pickup'
    ) {
      rental.shippingMode = req.body.shippingMode;
      rental.shippingMethod = req.body.shippingMode === 'pickup' ? 'self_pickup' : 'cargo_volumetric';
    }
    if (req.body?.courierName !== undefined) {
      rental.courierName = sanitizeText(req.body.courierName, 120) || undefined;
    }
    if (req.body?.trackingCode !== undefined) {
      rental.trackingCode = sanitizeText(req.body.trackingCode, 120) || undefined;
    }
    if (req.body?.trackingNotes !== undefined) {
      rental.trackingNotes = sanitizeText(req.body.trackingNotes, 500) || undefined;
    }
    if (req.body?.etaText !== undefined) {
      rental.etaText = sanitizeText(req.body.etaText, 120) || undefined;
    }
    if (req.body?.adminNotes !== undefined) {
      rental.adminNotes = sanitizeText(req.body.adminNotes, 1000) || undefined;
    }
    rental.updatedAt = nowIso;

    const artwork = db.artworks.find((a) => a.id === rental.artworkId);
    if (artwork && artwork.status !== 'sold' && artwork.status !== 'draft' && artwork.status !== 'archived') {
      if (RENTAL_OCCUPIED_ARTWORK_STATUSES.has(rental.status)) {
        artwork.status = 'rented';
        artwork.updatedAt = rental.updatedAt;
      } else if (RENTAL_RELEASE_STATUSES.has(rental.status)) {
        const anotherActive = db.rentals.some(
          (r) =>
            r.id !== rental.id &&
            r.artworkId === artwork.id &&
            RENTAL_OCCUPIED_ARTWORK_STATUSES.has(r.status)
        );
        if (!anotherActive && artwork.status === 'rented') {
          artwork.status = 'available';
          artwork.updatedAt = rental.updatedAt;
        }
      }
    }

    const balanceMsg =
      (rental.remainingBalanceIdr ?? 0) > 0
        ? ` Remaining balance: Rp ${Math.round(rental.remainingBalanceIdr ?? 0).toLocaleString('id-ID')}${
            rental.balanceDueDate ? ` (due ${rental.balanceDueDate})` : ''
          }.`
        : '';

    createNotification(
      db,
      {
        userId: rental.renterId,
        type: 'order',
        title: `Rental Update — ${rental.rentalCode}`,
        message: `Status: ${rental.status.replace(/_/g, ' ')} · Payment: ${rental.paymentStatus.replace(/_/g, ' ')} · Deposit: ${rental.depositStatus}.${balanceMsg}${
          rental.trackingCode ? ` Tracking: ${rental.trackingCode}.` : ''
        }${rental.adminNotes ? ` Note: ${rental.adminNotes}` : ''}`,
        artworkId: rental.artworkId,
      },
      broadcastSse
    );
    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: 'UPDATE_RENTAL',
      targetType: 'rental',
      targetId: rental.id,
      details: `Updated ${rental.rentalCode}: status=${rental.status}, payment=${rental.paymentStatus}, paid=${rental.amountPaidIdr ?? 0}, deposit=${rental.depositStatus}, mode=${rental.shippingMode || rental.shippingMethod}.`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { artwork, rentalId: rental.id });
    res.json({ rental });
  }
);

app.post('/api/admin/artworks', requireAdmin('catalog'), async (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  const body = req.body || {};
  const title = sanitizeText(body.title, 140);
  if (!title) {
    res.status(400).json({ error: 'Artwork title is required.' });
    return;
  }

  const imagesRaw = Array.isArray(body.images) ? body.images : [];
  const images = imagesRaw
    .map((u: unknown) => sanitizeImageOrDocUrl(u))
    .filter(Boolean);
  const cleanPreviewImage = sanitizeImageOrDocUrl(body.previewImageUrl);
  if (images.length === 0 && cleanPreviewImage) {
    images.push(cleanPreviewImage);
  }
  if (images.length === 0) {
    res.status(400).json({ error: 'Please upload or provide at least one artwork image.' });
    return;
  }

  const id = `art-${crypto.randomBytes(4).toString('hex')}`;
  const nowIso = new Date().toISOString();
  const widthCm = Math.max(1, Number(body.widthCm) || 80);
  const heightCm = Math.max(1, Number(body.heightCm) || 100);
  const depthCm = Math.max(1, Number(body.depthCm) || 4);
  const rawCategory = sanitizeText(body.category, 80);
  const resolvedCategory =
    LEGACY_CATEGORY_TO_ENGLISH[rawCategory] ||
    rawCategory ||
    db.settings.categories?.[0]?.name ||
    'Paintings';

  const newArtwork: Artwork = {
    id,
    accessionNumber:
      sanitizeText(body.accessionNumber, 40) ||
      `SG-${new Date().getFullYear()}-${String(db.artworks.length + 1).padStart(3, '0')}`,
    title,
    artist: sanitizeText(body.artist, 80) || 'Soullmon',
    category: resolvedCategory,
    medium: sanitizeText(body.medium, 120) || 'Oil Paint on Canvas',
    year: sanitizeText(body.year, 12) || String(new Date().getFullYear()),
    dimensions: {
      widthCm,
      heightCm,
      depthCm,
      label: `${widthCm} × ${heightCm} × ${depthCm} cm`,
    },
    weightKg: Math.max(0.1, Number(body.weightKg) || 5),
    condition: sanitizeText(body.condition, 120) || 'Mint — Studio Original',
    edition: sanitizeText(body.edition, 80) || 'Unique Work (1/1)',
    priceIdr: Math.max(0, Number(body.priceIdr) || 10000000),
    saleMode:
      body.saleMode === 'auction' || body.saleMode === 'both' || body.saleMode === 'rent'
        ? body.saleMode
        : 'direct',
    status:
      body.stockQuantity !== undefined && Math.max(0, Math.floor(Number(body.stockQuantity))) === 0
        ? 'sold'
        : (body.status as ArtworkStatus) || 'available',
    stockQuantity:
      body.stockQuantity !== undefined && Number.isFinite(Number(body.stockQuantity))
        ? Math.max(0, Math.floor(Number(body.stockQuantity)))
        : body.status === 'sold'
          ? 0
          : 1,
    images,
    story: sanitizeText(body.story, 2000) || '',
    provenance: Array.isArray(body.provenance)
      ? sanitizeProvenanceList(body.provenance)
      : [{ year: String(new Date().getFullYear()), event: 'Soullmon Studio', holder: 'Soullmon Studio' }],
    coa: {
      certificateNo:
        sanitizeText(body.certificateNo, 60) ||
        `COA-SG-${new Date().getFullYear()}-${String(db.artworks.length + 1).padStart(3, '0')}`,
      issuedDate: nowIso.slice(0, 10),
      signedBy: sanitizeText(body.signedBy, 80) || 'Soullmon',
      verificationHash: `SG-SHA256-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
      notes: sanitizeText(body.coaNotes, 400) || 'Officially signed by the artist & gallery curator.',
      documentUrl: sanitizeImageOrDocUrl(body.coaDocumentUrl),
      documentMimeType: sanitizeText(body.coaDocumentMimeType, 60) || undefined,
    },
    previewMode:
      body.previewMode === 'room' ||
      body.previewMode === 'pedestal' ||
      body.previewMode === 'none' ||
      body.previewMode === 'auto'
        ? (body.previewMode as ArtworkPreviewMode)
        : 'auto',
    previewImageUrl: sanitizeImageOrDocUrl(body.previewImageUrl) || undefined,
    previewSettings: sanitizePreviewSettings(body.previewSettings),
    rental: sanitizeRentalConfig(body.rental),
    featured: Boolean(body.featured),
    signatureStyle: Boolean(body.signatureStyle),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.artworks.unshift(newArtwork);
  if (newArtwork.featured) {
    clearLegacyHeroFeaturedOverride(db);
  }
  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
    action: 'CREATE_ARTWORK',
    targetType: 'artwork',
    targetId: newArtwork.id,
    details: `Added artwork "${newArtwork.title}" (${newArtwork.accessionNumber}).`,
  });
  await saveDb();
  broadcastSse('artwork:updated', { artwork: newArtwork, editorial: db.editorial });
  res.json({ artwork: newArtwork });
});

app.put('/api/admin/artworks/:id', requireAdmin('catalog'), async (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  const artwork = db.artworks.find((a) => a.id === req.params.id);
  if (!artwork) {
    res.status(404).json({ error: 'Artwork not found.' });
    return;
  }

  const body = req.body || {};
  let nextValidImages: string[] | null = null;
  if (Array.isArray(body.images)) {
    const validImages = body.images.map((u: unknown) => sanitizeImageOrDocUrl(u)).filter(Boolean);
    if (validImages.length === 0) {
      res.status(400).json({ error: 'Please keep or upload at least one artwork image.' });
      return;
    }
    nextValidImages = validImages;
  }
  if (body.accessionNumber !== undefined) {
    const cleanAcc = sanitizeText(body.accessionNumber, 40);
    if (cleanAcc) artwork.accessionNumber = cleanAcc;
  }
  if (body.title) artwork.title = sanitizeText(body.title, 140);
  if (body.artist !== undefined) artwork.artist = sanitizeText(body.artist, 80) || 'Soullmon';
  if (body.category !== undefined) {
    const cleanCat = sanitizeText(body.category, 80);
    if (cleanCat) artwork.category = LEGACY_CATEGORY_TO_ENGLISH[cleanCat] || cleanCat;
  }
  if (body.medium !== undefined) artwork.medium = sanitizeText(body.medium, 120);
  if (body.year !== undefined) artwork.year = sanitizeText(body.year, 12);
  if (body.condition !== undefined) artwork.condition = sanitizeText(body.condition, 120);
  if (body.edition !== undefined) artwork.edition = sanitizeText(body.edition, 80);
  if (body.priceIdr !== undefined) artwork.priceIdr = Math.max(0, Number(body.priceIdr) || 0);
  if (body.saleMode) artwork.saleMode = body.saleMode;
  if (body.status) artwork.status = body.status;
  if (body.stockQuantity !== undefined && Number.isFinite(Number(body.stockQuantity))) {
    const nextStock = Math.max(0, Math.floor(Number(body.stockQuantity)));
    artwork.stockQuantity = nextStock;
    if (nextStock === 0 && (!body.status || body.status === 'available')) {
      artwork.status = 'sold';
    } else if (nextStock > 0 && artwork.status === 'sold' && body.status !== 'sold') {
      artwork.status = 'available';
    }
  } else if (body.status === 'available' && getArtworkStock(artwork) === 0) {
    artwork.stockQuantity = 1;
  } else if (body.status === 'sold') {
    artwork.stockQuantity = 0;
  }
  if (body.story !== undefined) artwork.story = sanitizeText(body.story, 2000);
  if (Array.isArray(body.provenance)) {
    artwork.provenance = sanitizeProvenanceList(body.provenance);
  }
  if (
    body.previewMode === 'auto' ||
    body.previewMode === 'room' ||
    body.previewMode === 'pedestal' ||
    body.previewMode === 'none'
  ) {
    artwork.previewMode = body.previewMode;
  }
  if (body.previewImageUrl !== undefined) {
    artwork.previewImageUrl = sanitizeImageOrDocUrl(body.previewImageUrl) || undefined;
  }
  if (body.previewSettings !== undefined) {
    artwork.previewSettings =
      body.previewSettings === null ? undefined : sanitizePreviewSettings(body.previewSettings);
  }
  if (body.rental !== undefined) {
    artwork.rental = body.rental === null ? undefined : sanitizeRentalConfig(body.rental);
  }
  if (body.featured !== undefined) {
    const nextFeatured = Boolean(body.featured);
    const prevFeatured = artwork.featured;
    artwork.featured = nextFeatured;
    if (nextFeatured !== prevFeatured) {
      clearLegacyHeroFeaturedOverride(db);
    }
  }
  if (body.signatureStyle !== undefined) {
    artwork.signatureStyle = Boolean(body.signatureStyle);
  }
  if (body.weightKg !== undefined) artwork.weightKg = Math.max(0.1, Number(body.weightKg) || 1);
  if (body.widthCm || body.heightCm || body.depthCm) {
    const w = Math.max(1, Number(body.widthCm) || artwork.dimensions.widthCm);
    const h = Math.max(1, Number(body.heightCm) || artwork.dimensions.heightCm);
    const d = Math.max(1, Number(body.depthCm) || artwork.dimensions.depthCm);
    artwork.dimensions = { widthCm: w, heightCm: h, depthCm: d, label: `${w} × ${h} × ${d} cm` };
  }
  if (nextValidImages) {
    artwork.images = nextValidImages;
  }
  if (
    body.coaNotes !== undefined ||
    body.certificateNo !== undefined ||
    body.signedBy !== undefined ||
    body.coaDocumentUrl !== undefined ||
    body.coaDocumentMimeType !== undefined
  ) {
    artwork.coa = {
      ...artwork.coa,
      certificateNo: body.certificateNo
        ? sanitizeText(body.certificateNo, 60)
        : artwork.coa.certificateNo,
      signedBy: body.signedBy ? sanitizeText(body.signedBy, 80) : artwork.coa.signedBy,
      notes: body.coaNotes !== undefined ? sanitizeText(body.coaNotes, 400) : artwork.coa.notes,
      documentUrl:
        body.coaDocumentUrl !== undefined
          ? sanitizeImageOrDocUrl(body.coaDocumentUrl)
          : artwork.coa.documentUrl,
      documentMimeType:
        body.coaDocumentMimeType !== undefined
          ? sanitizeText(body.coaDocumentMimeType, 60) || undefined
          : artwork.coa.documentMimeType,
    };
  }
  artwork.updatedAt = new Date().toISOString();

  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
    action: 'UPDATE_ARTWORK',
    targetType: 'artwork',
    targetId: artwork.id,
    details: `Updated artwork "${artwork.title}" (status: ${artwork.status}).`,
  });
  await saveDb();
  broadcastSse('artwork:updated', { artwork, editorial: db.editorial });
  res.json({ artwork });
});

app.patch(
  '/api/admin/artworks/:id/status',
  requireAdmin('catalog'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const artwork = db.artworks.find((a) => a.id === req.params.id);
    if (!artwork) {
      res.status(404).json({ error: 'Artwork not found.' });
      return;
    }
    const status = req.body?.status as ArtworkStatus;
    const allowed: ArtworkStatus[] = [
      'draft',
      'available',
      'in_auction',
      'upcoming',
      'rented',
      'sold',
      'archived',
    ];
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid artwork status.' });
      return;
    }
    const prev = artwork.status;
    artwork.status = status;
    artwork.updatedAt = new Date().toISOString();

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: 'CHANGE_ARTWORK_STATUS',
      targetType: 'artwork',
      targetId: artwork.id,
      details: `Changed status of "${artwork.title}" from ${prev} to ${status}.`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { artwork });
    res.json({ artwork });
  }
);

app.patch(
  '/api/admin/artworks/:id/featured',
  requireAdmin('catalog'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const artwork = db.artworks.find((a) => a.id === req.params.id);
    if (!artwork) {
      res.status(404).json({ error: 'Artwork not found.' });
      return;
    }
    artwork.featured =
      typeof req.body?.featured === 'boolean' ? req.body.featured : !artwork.featured;
    artwork.updatedAt = new Date().toISOString();
    clearLegacyHeroFeaturedOverride(db);

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: 'TOGGLE_FEATURED_ARTWORK',
      targetType: 'artwork',
      targetId: artwork.id,
      details: `${artwork.featured ? 'Marked' : 'Unmarked'} "${artwork.title}" as Featured Work.`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { artwork, editorial: db.editorial });
    res.json({ artwork, editorial: db.editorial });
  }
);

app.delete(
  '/api/admin/artworks/:id',
  requireAdmin('catalog'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const idx = db.artworks.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Artwork not found.' });
      return;
    }
    const removed = db.artworks[idx];
    if (db.editorial.featuredArtworkId === removed.id) {
      clearLegacyHeroFeaturedOverride(db);
    }

    // Cancel any active/scheduled/paused auction linked to this artwork and refund held deposits
    let auctionMutated = false;
    for (const auc of db.auctions) {
      if (
        auc.artworkId === removed.id &&
        (auc.status === 'active' || auc.status === 'scheduled' || auc.status === 'paused')
      ) {
        auc.status = 'cancelled';
        auctionMutated = true;
        for (const dep of db.deposits) {
          if (dep.auctionId === auc.id && dep.status === 'held') {
            dep.status = 'refunded';
            dep.updatedAt = new Date().toISOString();
            createNotification(
              db,
              {
                userId: dep.userId,
                type: 'deposit',
                title: 'Deposit Refunded',
                message: `Listing for "${removed.title}" was removed from the catalog. Your bid bond deposit has been refunded.`,
                auctionId: auc.id,
              },
              broadcastSse
            );
          }
        }
      }
    }

    db.artworks.splice(idx, 1);

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: 'DELETE_ARTWORK',
      targetType: 'artwork',
      targetId: removed.id,
      details: `Deleted artwork "${removed.title}" (${removed.accessionNumber}).`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { deletedArtworkId: removed.id });
    if (auctionMutated) {
      broadcastSse('auction:updated', { serverTime: Date.now() });
    }
    res.json({ ok: true });
  }
);

app.post(
  '/api/admin/categories',
  requireAdmin('catalog'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const name = sanitizeText(req.body?.name, 60);
    const defaultPreviewMode: ResolvedPreviewMode =
      req.body?.defaultPreviewMode === 'pedestal' || req.body?.defaultPreviewMode === 'none'
        ? req.body.defaultPreviewMode
        : 'room';

    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }

    const categories = db.settings.categories || [];
    if (categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      res.status(409).json({ error: `Category "${name}" already exists.` });
      return;
    }

    const newCategory: GalleryCategory = {
      id: `cat-${crypto.randomBytes(4).toString('hex')}`,
      name,
      defaultPreviewMode,
    };
    categories.push(newCategory);
    db.settings.categories = categories;
    db.settings.categoryPreviewModes = Object.fromEntries(
      categories.map((c) => [c.name, c.defaultPreviewMode])
    );

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: 'CREATE_CATEGORY',
      targetType: 'category',
      targetId: newCategory.id,
      details: `Added category "${newCategory.name}" (preview: ${newCategory.defaultPreviewMode}).`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { settings: db.settings });
    res.json({ category: newCategory, categories: db.settings.categories });
  }
);

app.delete(
  '/api/admin/categories/:id',
  requireAdmin('catalog'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const categories = db.settings.categories || [];
    if (categories.length <= 1) {
      res.status(400).json({ error: 'At least one category must remain in the catalog.' });
      return;
    }
    const idx = categories.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const [removed] = categories.splice(idx, 1);
    const fallbackName = categories[0].name;
    let reassignedCount = 0;
    for (const art of db.artworks) {
      if (art.category.toLowerCase() === removed.name.toLowerCase()) {
        art.category = fallbackName;
        art.updatedAt = new Date().toISOString();
        reassignedCount += 1;
      }
    }

    db.settings.categories = categories;
    db.settings.categoryPreviewModes = Object.fromEntries(
      categories.map((c) => [c.name, c.defaultPreviewMode])
    );

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: 'DELETE_CATEGORY',
      targetType: 'category',
      targetId: removed.id,
      details: `Deleted category "${removed.name}"${reassignedCount > 0 ? ` (${reassignedCount} artworks reassigned to ${fallbackName})` : ''}.`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { settings: db.settings });
    res.json({ categories: db.settings.categories });
  }
);

app.post(
  '/api/admin/walls',
  requireAdmin('catalog'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const label = sanitizeText(req.body?.label, 60);
    const imageUrl = sanitizeWallImageUrl(req.body?.imageUrl);
    if (!label) {
      res.status(400).json({ error: 'Wall label is required.' });
      return;
    }
    if (!imageUrl) {
      res.status(400).json({ error: 'Please upload or provide a valid wall image URL.' });
      return;
    }

    const walls = Array.isArray(db.settings.roomWalls) ? db.settings.roomWalls : [];
    const newWall: RoomWallPreset = {
      id: `wall-${crypto.randomBytes(4).toString('hex')}`,
      label,
      imageUrl,
      defaultX: clampWallNumber(req.body?.defaultX, 14, 86, 50),
      defaultY: clampWallNumber(req.body?.defaultY, 18, 78, 36),
      defaultWidthCm: clampWallNumber(req.body?.defaultWidthCm, 120, 900, 340),
    };
    walls.push(newWall);
    db.settings.roomWalls = walls;

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: 'CREATE_ROOM_WALL',
      targetType: 'settings',
      targetId: newWall.id,
      details: `Added room preview wall "${newWall.label}".`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { settings: db.settings });
    res.json({ wall: newWall, roomWalls: db.settings.roomWalls });
  }
);

app.put(
  '/api/admin/walls/:id',
  requireAdmin('catalog'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const walls = Array.isArray(db.settings.roomWalls) ? db.settings.roomWalls : [];
    const idx = walls.findIndex((w) => w.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Room wall preset not found.' });
      return;
    }

    const existing = walls[idx];
    const label = sanitizeText(req.body?.label, 60) || existing.label;
    const nextImageUrl =
      req.body?.imageUrl !== undefined
        ? sanitizeWallImageUrl(req.body.imageUrl)
        : existing.imageUrl;
    if (!nextImageUrl) {
      res.status(400).json({ error: 'Please provide a valid wall image.' });
      return;
    }

    const updated: RoomWallPreset = {
      id: existing.id,
      label,
      imageUrl: nextImageUrl,
      defaultX:
        req.body?.defaultX !== undefined
          ? clampWallNumber(req.body.defaultX, 14, 86, existing.defaultX ?? 50)
          : (existing.defaultX ?? 50),
      defaultY:
        req.body?.defaultY !== undefined
          ? clampWallNumber(req.body.defaultY, 18, 78, existing.defaultY ?? 36)
          : (existing.defaultY ?? 36),
      defaultWidthCm:
        req.body?.defaultWidthCm !== undefined
          ? clampWallNumber(req.body.defaultWidthCm, 120, 900, existing.defaultWidthCm ?? 340)
          : (existing.defaultWidthCm ?? 340),
    };
    walls[idx] = updated;
    db.settings.roomWalls = walls;

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: 'UPDATE_ROOM_WALL',
      targetType: 'settings',
      targetId: updated.id,
      details: `Updated room preview wall "${updated.label}".`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { settings: db.settings });
    res.json({ wall: updated, roomWalls: db.settings.roomWalls });
  }
);

app.delete(
  '/api/admin/walls/:id',
  requireAdmin('catalog'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const walls = Array.isArray(db.settings.roomWalls) ? db.settings.roomWalls : [];
    if (walls.length <= 1) {
      res.status(400).json({ error: 'At least one room wall option must remain.' });
      return;
    }
    const idx = walls.findIndex((w) => w.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Room wall preset not found.' });
      return;
    }

    const [removed] = walls.splice(idx, 1);
    const fallbackId = walls[0].id;
    let reassigned = 0;
    for (const art of db.artworks) {
      if (art.previewSettings?.defaultWallPreset === removed.id) {
        art.previewSettings.defaultWallPreset = fallbackId;
        art.updatedAt = new Date().toISOString();
        reassigned += 1;
      }
    }
    db.settings.roomWalls = walls;

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: 'DELETE_ROOM_WALL',
      targetType: 'settings',
      targetId: removed.id,
      details: `Deleted room preview wall "${removed.label}"${reassigned > 0 ? ` (${reassigned} artworks reassigned)` : ''}.`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { settings: db.settings });
    res.json({ roomWalls: db.settings.roomWalls });
  }
);

app.post('/api/admin/upload-coa', requireAdmin('catalog'), async (req: AuthenticatedRequest, res) => {
  const mimeTypeRaw = sanitizeText(req.body?.mimeType, 80).toLowerCase();
  const base64Input = typeof req.body?.base64Data === 'string' ? req.body.base64Data.trim() : '';
  const rawBase64 = base64Input.includes(',') ? base64Input.split(',')[1] || '' : base64Input;

  const allowedTypes: Record<string, { ext: string; magic: (buf: Buffer) => boolean }> = {
    'application/pdf': {
      ext: 'pdf',
      magic: (buf) => buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === '%PDF',
    },
    'image/jpeg': {
      ext: 'jpg',
      magic: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
    },
    'image/jpg': {
      ext: 'jpg',
      magic: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
    },
    'image/png': {
      ext: 'png',
      magic: (buf) =>
        buf.length >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47,
    },
    'image/webp': {
      ext: 'webp',
      magic: (buf) =>
        buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP',
    },
  };

  const rule = allowedTypes[mimeTypeRaw];
  if (!rule) {
    res.status(400).json({ error: 'Certificate file must be PDF, JPG, PNG, or WEBP.' });
    return;
  }
  if (!rawBase64) {
    res.status(400).json({ error: 'Certificate file is empty.' });
    return;
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
    res.status(400).json({ error: 'Certificate file size limit is 10 MB.' });
    return;
  }
  if (!rule.magic(buffer)) {
    res.status(400).json({ error: 'File contents do not match the selected PDF or image type.' });
    return;
  }

  const fileName = `coa-${crypto.randomBytes(12).toString('hex')}.${rule.ext}`;
  const targetPath = path.resolve(COA_DIR, fileName);
  if (!targetPath.startsWith(COA_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid file name.' });
    return;
  }

  fs.mkdirSync(COA_DIR, { recursive: true });
  fs.writeFileSync(targetPath, buffer);
  const normalizedMime = mimeTypeRaw === 'image/jpg' ? 'image/jpeg' : mimeTypeRaw;
  const savedBlob = await saveMediaBlob(fileName, normalizedMime, buffer);
  if (!savedBlob.ok) {
    res.status(500).json({ error: 'Failed to store certificate document in database storage.' });
    return;
  }

  const db = loadDb();
  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole:
      req.user!.role === 'owner'
        ? 'owner'
        : req.user!.role === 'buyer'
          ? 'buyer'
          : 'staff',
    action: 'UPLOAD_COA_DOC',
    targetType: 'artwork',
    targetId: fileName,
    details: `Uploaded COA document (${normalizedMime}, ${(buffer.length / 1024).toFixed(1)} KB).`,
  });
  await saveDb();

  res.json({
    documentUrl: `/api/coa-doc/${fileName}`,
    documentMimeType: normalizedMime,
  });
});

app.get('/api/coa-doc/:filename', async (req, res) => {
  const filename = String(req.params.filename || '');
  const match = /^coa-[a-f0-9]+\.(pdf|jpe?g|png|webp)$/i.exec(filename);
  if (!match) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).send('Certificate document not found.');
    return;
  }

  const ext = match[1].toLowerCase();
  const mimeMap: Record<string, string> = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  };
  const contentType = mimeMap[ext] || 'application/octet-stream';

  const primaryPath = path.resolve(COA_DIR, filename);
  const legacyPath = path.resolve(LEGACY_COA_DIR, filename);
  const existingPath =
    primaryPath.startsWith(COA_DIR + path.sep) && fs.existsSync(primaryPath)
      ? primaryPath
      : legacyPath.startsWith(LEGACY_COA_DIR + path.sep) && fs.existsSync(legacyPath)
        ? legacyPath
        : null;

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (existingPath) {
    try {
      res.send(fs.readFileSync(existingPath));
      return;
    } catch (err) {
      console.warn('[Media] Failed reading COA file from disk:', filename, err);
    }
  }

  const blob = await readMediaBlob(filename);
  if (blob) {
    try {
      if (primaryPath.startsWith(COA_DIR + path.sep)) {
        fs.mkdirSync(COA_DIR, { recursive: true });
        fs.writeFileSync(primaryPath, blob.data);
      }
    } catch {
      // Ignore read-only cache dir errors and serve directly from memory
    }
    res.send(blob.data);
    return;
  }

  res.status(404).send('Certificate document not found.');
});

async function validateAndStoreImage(
  body: unknown,
  prefix:
    | 'preview'
    | 'artwork'
    | 'editorial'
    | 'avatar'
    | 'rental-proof'
    | 'rental-insp'
    | 'order-proof'
    | 'order-insp'
): Promise<{ imageUrl?: string; fileName?: string; ext?: string; sizeBytes?: number; error?: string }> {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const base64Input = typeof payload.base64Data === 'string' ? payload.base64Data.trim() : '';
  const dataUrlHeaderMatch = /^data:([^;,]+);base64,/i.exec(base64Input);
  const rawBase64 = base64Input.includes(',') ? base64Input.split(',')[1] || '' : base64Input;

  const requestedMime = sanitizeText(payload.mimeType, 80).toLowerCase();
  const headerMime = (dataUrlHeaderMatch?.[1] || '').trim().toLowerCase();
  const mimeTypeRaw =
    requestedMime && requestedMime !== 'application/octet-stream'
      ? requestedMime
      : headerMime;

  const imageFormats: Record<'png' | 'webp' | 'jpg', { ext: 'png' | 'webp' | 'jpg'; mime: string; magic: (buf: Buffer) => boolean }> = {
    png: {
      ext: 'png',
      mime: 'image/png',
      magic: (buf) =>
        buf.length >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47,
    },
    webp: {
      ext: 'webp',
      mime: 'image/webp',
      magic: (buf) =>
        buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP',
    },
    jpg: {
      ext: 'jpg',
      mime: 'image/jpeg',
      magic: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
    },
  };

  const mimeToFormat: Record<string, 'png' | 'webp' | 'jpg'> = {
    'image/png': 'png',
    'image/x-png': 'png',
    'image/webp': 'webp',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/pjpeg': 'jpg',
  };

  if (!rawBase64) {
    return { error: 'Uploaded image file is empty.' };
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
    return { error: 'Image file size limit is 10 MB.' };
  }

  const sniffedKey = (Object.keys(imageFormats) as Array<'png' | 'webp' | 'jpg'>).find((k) =>
    imageFormats[k].magic(buffer)
  );
  if (!sniffedKey) {
    return { error: 'Image must be a valid PNG, WEBP, or JPG file.' };
  }

  const declaredKey = mimeTypeRaw ? mimeToFormat[mimeTypeRaw] : undefined;
  if (mimeTypeRaw && mimeTypeRaw !== 'application/octet-stream' && !declaredKey) {
    return { error: 'Image must be PNG, WEBP, or JPG.' };
  }
  if (declaredKey && declaredKey !== sniffedKey) {
    return { error: 'File contents do not match the selected image format.' };
  }

  const format = imageFormats[sniffedKey];
  const fileName = `${prefix}-${crypto.randomBytes(12).toString('hex')}.${format.ext}`;
  const targetPath = path.resolve(MEDIA_DIR, fileName);
  if (!targetPath.startsWith(MEDIA_DIR + path.sep)) {
    return { error: 'Invalid file name.' };
  }

  try {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    fs.writeFileSync(targetPath, buffer);
  } catch (err) {
    console.error('[Media] Failed writing uploaded image to disk:', fileName, err);
    return { error: 'Failed to save uploaded image on server storage.' };
  }

  const savedBlob = await saveMediaBlob(fileName, format.mime, buffer);
  if (!savedBlob.ok) {
    return { error: 'Failed to persist uploaded image in database storage.' };
  }

  return {
    imageUrl: `/api/media/${fileName}`,
    fileName,
    ext: format.ext,
    sizeBytes: buffer.length,
  };
}

async function handleValidatedMediaUpload(
  req: AuthenticatedRequest,
  res: express.Response,
  prefix: 'preview' | 'artwork' | 'editorial' | 'avatar'
) {
  const result = await validateAndStoreImage(req.body, prefix);
  if (result.error || !result.imageUrl || !result.fileName || !result.ext) {
    res.status(400).json({ error: result.error || 'Failed to upload image.' });
    return;
  }

  const db = loadDb();
  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
    action:
      prefix === 'artwork'
        ? 'UPLOAD_ARTWORK_IMAGE'
        : prefix === 'avatar'
          ? 'UPLOAD_COLLECTOR_AVATAR'
          : prefix === 'editorial'
            ? 'UPLOAD_EDITORIAL_IMAGE'
            : 'UPLOAD_PREVIEW_IMAGE',
    targetType: 'artwork',
    targetId: result.fileName,
    details: `Uploaded ${prefix} photo (${result.ext.toUpperCase()}, ${((result.sizeBytes || 0) / 1024).toFixed(1)} KB).`,
  });
  await saveDb();

  res.json({ imageUrl: result.imageUrl });
}

app.post(
  '/api/admin/upload-preview-image',
  requireAdmin('catalog'),
  async (req: AuthenticatedRequest, res) => {
    await handleValidatedMediaUpload(req, res, 'preview');
  }
);

app.post(
  '/api/admin/upload-artwork-image',
  requireAdmin('catalog'),
  async (req: AuthenticatedRequest, res) => {
    await handleValidatedMediaUpload(req, res, 'artwork');
  }
);

app.post(
  '/api/admin/upload-editorial-image',
  requireAdmin('editorial'),
  async (req: AuthenticatedRequest, res) => {
    await handleValidatedMediaUpload(req, res, 'editorial');
  }
);

app.post('/api/my/upload-avatar', requireAuth, async (req: AuthenticatedRequest, res) => {
  const result = await validateAndStoreImage(req.body, 'avatar');
  if (result.error || !result.imageUrl || !result.fileName || !result.ext) {
    res.status(400).json({ error: result.error || 'Failed to upload profile photo.' });
    return;
  }

  const db = loadDb();
  const account = db.accounts.find((a) => a.id === req.user!.id);
  if (account) {
    account.profileImageUrl = result.imageUrl;
  }

  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: req.user!.role === 'owner' ? 'owner' : req.user!.role === 'buyer' ? 'buyer' : 'staff',
    action: 'UPLOAD_COLLECTOR_AVATAR',
    targetType: 'account',
    targetId: req.user!.id,
    details: `Uploaded and saved profile photo (${result.fileName}, ${result.ext.toUpperCase()}).`,
  });
  await saveDb();
  broadcastSse('artwork:updated', { collectorId: req.user!.id });

  res.json({
    imageUrl: result.imageUrl,
    user: account && account.role === 'buyer' ? toBuyerSessionUser(account) : undefined,
  });
});

app.get('/api/media/:filename', async (req, res) => {
  const filename = String(req.params.filename || '');
  const match =
    /^(preview|artwork|editorial|avatar|rental-proof|rental-insp|order-proof|order-insp)-[a-f0-9]+\.(png|jpe?g|webp)$/i.exec(
      filename
    );
  if (!match) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).send('Image not found.');
    return;
  }

  const prefix = match[1].toLowerCase();
  const isPrivateProof = prefix === 'rental-proof' || prefix === 'order-proof';
  const ext = match[2].toLowerCase();
  const mimeMap: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
  };
  const contentType = mimeMap[ext] || 'application/octet-stream';
  const cacheControl = isPrivateProof
    ? 'private, no-store, max-age=0'
    : 'public, max-age=86400, must-revalidate';

  const primaryPath = path.resolve(MEDIA_DIR, filename);
  const legacyPath = path.resolve(LEGACY_MEDIA_DIR, filename);
  const existingPath =
    primaryPath.startsWith(MEDIA_DIR + path.sep) && fs.existsSync(primaryPath)
      ? primaryPath
      : legacyPath.startsWith(LEGACY_MEDIA_DIR + path.sep) && fs.existsSync(legacyPath)
        ? legacyPath
        : null;

  if (existingPath) {
    try {
      const data = fs.readFileSync(existingPath);
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', cacheControl);
      res.send(data);
      return;
    } catch (err) {
      console.warn('[Media] Failed reading image file from disk:', filename, err);
    }
  }

  const blob = await readMediaBlob(filename);
  if (blob) {
    try {
      if (primaryPath.startsWith(MEDIA_DIR + path.sep)) {
        fs.mkdirSync(MEDIA_DIR, { recursive: true });
        fs.writeFileSync(primaryPath, blob.data);
      }
    } catch {
      // Ignore read-only cache dir errors and serve directly from memory
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', cacheControl);
    res.send(blob.data);
    return;
  }

  console.warn('[Media] Requested image not found on disk or SQL storage:', filename);
  res.setHeader('Cache-Control', 'no-store');
  res.status(404).send('Image not found.');
});

app.post('/api/admin/auctions', requireAdmin('auctions'), async (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  const body = req.body || {};
  const artwork = db.artworks.find((a) => a.id === body.artworkId);
  if (!artwork) {
    res.status(404).json({ error: 'Artwork not found.' });
    return;
  }

  const startMs = Date.parse(body.startTime) || Date.now();
  const durationMinutes = Math.max(2, Number(body.durationMinutes) || 60);
  const endMs = body.endTime ? Date.parse(body.endTime) : startMs + durationMinutes * 60 * 1000;
  const startNow = startMs <= Date.now() + 5000;

  const auction: AuctionSession = {
    id: `auc-${crypto.randomBytes(4).toString('hex')}`,
    artworkId: artwork.id,
    title: sanitizeText(body.title, 140) || `Auction — ${artwork.title}`,
    status: startNow ? 'active' : 'scheduled',
    startTime: new Date(startMs).toISOString(),
    endTime: new Date(endMs).toISOString(),
    originalEndTime: new Date(endMs).toISOString(),
    openingBid: Math.max(100000, Number(body.openingBid) || Math.round(artwork.priceIdr * 0.6)),
    bidIncrement: Math.max(50000, Number(body.bidIncrement) || 500000),
    reservePrice: Math.max(0, Number(body.reservePrice) || 0),
    buyItNowPrice: body.buyItNowEnabled ? Number(body.buyItNowPrice) || artwork.priceIdr : null,
    buyItNowEnabled: Boolean(body.buyItNowEnabled),
    requireDeposit: Boolean(body.requireDeposit),
    depositAmount: body.requireDeposit ? Math.max(100000, Number(body.depositAmount) || 1000000) : 0,
    antiSnipeWindowSec: Math.max(30, Number(body.antiSnipeWindowSec) || 120),
    antiSnipeExtendSec: Math.max(30, Number(body.antiSnipeExtendSec) || 120),
    extensionsCount: 0,
    currentBid: 0,
    highestBidderId: null,
    highestBidderAlias: null,
    bidCount: 0,
    bids: [],
  };

  db.auctions.unshift(auction);
  artwork.status = startNow ? 'in_auction' : 'upcoming';
  if (artwork.saleMode === 'direct') artwork.saleMode = 'both';
  artwork.updatedAt = new Date().toISOString();

  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
    action: 'CREATE_AUCTION',
    targetType: 'auction',
    targetId: auction.id,
    details: `Created auction session "${auction.title}" (${auction.status}).`,
  });
  await saveDb();
  broadcastSse('auction:updated', { auction, artwork, serverTime: Date.now() });
  res.json({ auction });
});

app.post(
  '/api/admin/auctions/:id/action',
  requireAdmin('auctions'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const auction = db.auctions.find((a) => a.id === req.params.id);
    if (!auction) {
      res.status(404).json({ error: 'Auction session not found.' });
      return;
    }

    const action = req.body?.action;
    if (action === 'close') {
      const settled = await settleAuctionAtomic(auction.id, broadcastSse, 'manual_close');
      res.json({ auction: settled });
      return;
    }

    const artwork = db.artworks.find((w) => w.id === auction.artworkId);
    if (action === 'start') {
      auction.status = 'active';
      auction.startTime = new Date().toISOString();
      if (Date.parse(auction.endTime) <= Date.now()) {
        auction.endTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      }
      if (artwork) artwork.status = 'in_auction';
    } else if (action === 'pause') {
      auction.status = 'paused';
    } else if (action === 'resume') {
      auction.status = 'active';
    } else if (action === 'extend_time') {
      const extraSec = Math.max(60, Number(req.body?.extraSeconds) || 300);
      auction.endTime = new Date(Math.max(Date.now(), Date.parse(auction.endTime)) + extraSec * 1000).toISOString();
      auction.extensionsCount += 1;
    } else if (action === 'cancel') {
      auction.status = 'cancelled';
      if (artwork) artwork.status = 'available';
      for (const dep of db.deposits) {
        if (dep.auctionId === auction.id && dep.status === 'held') {
          dep.status = 'refunded';
          dep.updatedAt = new Date().toISOString();
        }
      }
    } else {
      res.status(400).json({ error: 'Unrecognized auction action.' });
      return;
    }

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: `AUCTION_${String(action).toUpperCase()}`,
      targetType: 'auction',
      targetId: auction.id,
      details: `Moderated auction "${auction.title}": ${action}.`,
    });
    await saveDb();
    broadcastSse('auction:updated', { auction, artwork, serverTime: Date.now() });
    res.json({ auction });
  }
);

app.put('/api/admin/editorial', requireAdmin('editorial'), async (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
  if (b.heroTitle) db.editorial.heroTitle = sanitizeText(b.heroTitle, 140);
  if (b.heroSubtitle) db.editorial.heroSubtitle = sanitizeText(b.heroSubtitle, 400);
  if (b.heroBannerImage !== undefined) {
    const cleanImg = sanitizeImageOrDocUrl(b.heroBannerImage);
    db.editorial.heroBannerImage = cleanImg || '';
  }
  if (b.featuredArtworkId !== undefined) {
    const cleanId = sanitizeText(b.featuredArtworkId, 80);
    if (!cleanId) {
      db.editorial.featuredArtworkId = '';
    } else {
      const targetArt = db.artworks.find((a) => a.id === cleanId);
      if (targetArt) {
        db.editorial.featuredArtworkId = targetArt.id;
        targetArt.featured = true;
        targetArt.updatedAt = new Date().toISOString();
      }
    }
  }
  if (b.featuredBannerImage !== undefined) {
    const cleanFeatImg = sanitizeImageOrDocUrl(b.featuredBannerImage);
    db.editorial.featuredBannerImage = cleanFeatImg || '';
  }
  if (b.curatorialNote) db.editorial.curatorialNote = sanitizeText(b.curatorialNote, 2000);
  if (b.collectionStatement) db.editorial.collectionStatement = sanitizeText(b.collectionStatement, 2000);
  if (b.artistBio) db.editorial.artistBio = sanitizeText(b.artistBio, 2000);
  if (b.artistOrigin) db.editorial.artistOrigin = sanitizeText(b.artistOrigin, 120);
  if (b.artistResidence) db.editorial.artistResidence = sanitizeText(b.artistResidence, 120);
  if (Array.isArray(b.auctionRules)) {
    db.editorial.auctionRules = b.auctionRules
      .map((r: unknown) => sanitizeText(r, 400))
      .filter(Boolean);
  }
  if (b.seoTitle) db.editorial.seoTitle = sanitizeText(b.seoTitle, 120);
  if (b.seoDescription) db.editorial.seoDescription = sanitizeText(b.seoDescription, 280);

  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
    action: 'UPDATE_EDITORIAL',
    targetType: 'editorial',
    targetId: 'global',
    details: 'Updated editorial copy, hero/featured visuals, auction rules, and SEO settings.',
  });
  await saveDb();
  broadcastSse('artwork:updated', { editorial: db.editorial });
  res.json({ editorial: db.editorial });
});

app.post(
  '/api/admin/deposits/:id/action',
  requireAdmin('orders'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const dep = db.deposits.find((d) => d.id === req.params.id);
    if (!dep) {
      res.status(404).json({ error: 'Deposit record not found.' });
      return;
    }
    const action = req.body?.action;
    if (action !== 'refund' && action !== 'forfeit') {
      res.status(400).json({ error: 'Deposit action must be refund or forfeit.' });
      return;
    }

    dep.status = action === 'refund' ? 'refunded' : 'forfeited';
    dep.updatedAt = new Date().toISOString();

    createNotification(
      db,
      {
        userId: dep.userId,
        type: 'deposit',
        title: action === 'refund' ? 'Deposit Refunded by Gallery' : 'Security Deposit Forfeited',
        message:
          action === 'refund'
            ? `Deposit of IDR ${dep.amount.toLocaleString('en-US')} (${dep.paymentRef}) has been refunded.`
            : `Deposit of IDR ${dep.amount.toLocaleString('en-US')} (${dep.paymentRef}) was forfeited per auction rules.`,
        auctionId: dep.auctionId,
      },
      broadcastSse
    );

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: action === 'refund' ? 'REFUND_DEPOSIT' : 'FORFEIT_DEPOSIT',
      targetType: 'deposit',
      targetId: dep.id,
      details: `${action.toUpperCase()} deposit ${dep.paymentRef} (${dep.userName}).`,
    });
    await saveDb();
    res.json({ deposit: dep });
  }
);

app.post(
  '/api/orders/:id/proof',
  requireAuth,
  rateLimit({ windowMs: 60000, max: 20, keyPrefix: 'order_proof' }),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const isAdmin = req.user!.role === 'owner' || req.user!.role === 'staff';
    if (!isAdmin && order.buyerId !== req.user!.id) {
      res.status(403).json({ error: 'You do not have permission to upload proof for this order.' });
      return;
    }

    const stored = await validateAndStoreImage(req.body, 'order-proof');
    if (stored.error || !stored.imageUrl) {
      res.status(400).json({ error: stored.error || 'Failed to upload transfer proof.' });
      return;
    }

    const nowIso = new Date().toISOString();
    order.proofUrl = stored.imageUrl;
    order.proofUploadedAt = nowIso;
    order.updatedAt = nowIso;

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: isAdmin ? (req.user!.role === 'owner' ? 'owner' : 'staff') : 'buyer',
      action: 'UPLOAD_ORDER_PROOF',
      targetType: 'order',
      targetId: order.id,
      details: `Uploaded transfer proof for ${order.orderCode} (${stored.fileName}).`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { orderId: order.id });
    res.json({ order, proofUrl: stored.imageUrl });
  }
);

app.put(
  '/api/orders/:id/comment',
  requireAuth,
  rateLimit({ windowMs: 60000, max: 20, keyPrefix: 'order_comment' }),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.buyerId !== req.user!.id) {
      res.status(403).json({ error: 'You can only comment on your own purchased orders.' });
      return;
    }
    if (order.paymentStatus !== 'paid') {
      res.status(400).json({ error: 'Comments are available once your order payment is confirmed.' });
      return;
    }

    const cleanComment = sanitizeText(req.body?.comment, 400);
    const nowIso = new Date().toISOString();
    order.buyerComment = cleanComment || undefined;
    order.buyerCommentAt = cleanComment ? nowIso : undefined;
    order.updatedAt = nowIso;

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: 'buyer',
      action: 'UPDATE_ORDER_COMMENT',
      targetType: 'order',
      targetId: order.id,
      details: cleanComment
        ? `Posted collector comment on ${order.orderCode}.`
        : `Cleared collector comment on ${order.orderCode}.`,
    });
    await saveDb();
    broadcastSse('artwork:updated', { orderId: order.id });
    res.json({ order });
  }
);

app.post(
  '/api/admin/orders/:id/photos',
  requireAdmin('orders'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const stored = await validateAndStoreImage(req.body, 'order-insp');
    if (stored.error || !stored.imageUrl) {
      res.status(400).json({ error: stored.error || 'Failed to upload inspection photo.' });
      return;
    }

    order.preShipPhotos = [...(order.preShipPhotos || []), stored.imageUrl].slice(0, 12);
    order.updatedAt = new Date().toISOString();

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: 'UPLOAD_ORDER_INSPECTION_PHOTO',
      targetType: 'order',
      targetId: order.id,
      details: `Added pre-shipment photo for ${order.orderCode}.`,
    });
    await saveDb();
    res.json({ order, imageUrl: stored.imageUrl });
  }
);

app.delete(
  '/api/admin/orders/:id/photos',
  requireAdmin('orders'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const imageUrl = sanitizeText(req.body?.imageUrl, 300);
    if (!imageUrl) {
      res.status(400).json({ error: 'Image URL is required.' });
      return;
    }
    order.preShipPhotos = (order.preShipPhotos || []).filter((u) => u !== imageUrl);
    order.updatedAt = new Date().toISOString();
    await saveDb();
    res.json({ order });
  }
);

app.patch('/api/admin/orders/:id', requireAdmin('orders'), async (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const prevPaymentStatus = order.paymentStatus;
  if (
    req.body?.paymentStatus === 'pending' ||
    req.body?.paymentStatus === 'dp_paid' ||
    req.body?.paymentStatus === 'paid' ||
    req.body?.paymentStatus === 'failed' ||
    req.body?.paymentStatus === 'refunded'
  ) {
    order.paymentStatus = req.body.paymentStatus;
  }
  if (req.body?.paymentStage === 'dp' || req.body?.paymentStage === 'full') {
    order.paymentStage = req.body.paymentStage;
  }
  if (req.body?.amountPaidIdr !== undefined) {
    const amt = Math.max(0, Math.round(Number(req.body.amountPaidIdr) || 0));
    order.amountPaidIdr = Math.min(amt, order.totalAmount);
  } else if (order.paymentStatus === 'paid' && (order.amountPaidIdr ?? 0) < order.totalAmount) {
    order.amountPaidIdr = order.totalAmount;
  } else if (order.paymentStatus === 'pending' || order.paymentStatus === 'failed') {
    order.amountPaidIdr = 0;
  }
  order.remainingBalanceIdr = Math.max(0, order.totalAmount - (order.amountPaidIdr ?? 0));

  if (req.body?.balanceDueDate !== undefined) {
    const parsedDue = parseIsoDateOnly(req.body.balanceDueDate);
    order.balanceDueDate = parsedDue || undefined;
  }

  if (
    (order.paymentStatus === 'dp_paid' || order.paymentStatus === 'paid') &&
    prevPaymentStatus !== order.paymentStatus
  ) {
    order.verifiedBy = req.user!.name;
    order.verifiedAt = nowIso;
  }

  if (
    req.body?.fulfillmentStatus === 'awaiting_payment' ||
    req.body?.fulfillmentStatus === 'crating' ||
    req.body?.fulfillmentStatus === 'packed' ||
    req.body?.fulfillmentStatus === 'ready_for_pickup' ||
    req.body?.fulfillmentStatus === 'shipped' ||
    req.body?.fulfillmentStatus === 'completed'
  ) {
    order.fulfillmentStatus = req.body.fulfillmentStatus;
    if (order.fulfillmentStatus === 'shipped' && !order.shippedAt) {
      order.shippedAt = nowIso;
    }
  }
  if (
    req.body?.shippingMode === 'self_courier' ||
    req.body?.shippingMode === 'external_cargo' ||
    req.body?.shippingMode === 'pickup'
  ) {
    order.shippingMode = req.body.shippingMode;
    order.shippingMethod = req.body.shippingMode === 'pickup' ? 'self_pickup' : 'cargo_volumetric';
  }
  if (req.body?.courierName !== undefined) {
    order.courierName = sanitizeText(req.body.courierName, 120) || undefined;
  }
  if (req.body?.trackingNumber !== undefined) {
    order.trackingNumber = sanitizeText(req.body.trackingNumber, 80);
  }
  if (req.body?.trackingNotes !== undefined) {
    order.trackingNotes = sanitizeText(req.body.trackingNotes, 500) || undefined;
  }
  if (req.body?.etaText !== undefined) {
    order.etaText = sanitizeText(req.body.etaText, 120) || undefined;
  }
  order.updatedAt = nowIso;

  if (order.paymentStatus === 'paid' && !order.stockReserved) {
    const art = db.artworks.find((a) => a.id === order.artworkId);
    if (art) {
      reserveOneArtworkUnit(art, order.updatedAt);
      order.stockReserved = true;
    }
  }

  const balanceMsg =
    (order.remainingBalanceIdr ?? 0) > 0 && order.paymentStatus === 'dp_paid'
      ? ` Remaining balance: Rp ${Math.round(order.remainingBalanceIdr ?? 0).toLocaleString('id-ID')}${
          order.balanceDueDate ? ` (due ${order.balanceDueDate})` : ''
        }.`
      : '';

  createNotification(
    db,
    {
      userId: order.buyerId,
      type: 'order',
      title: `Order Update ${order.orderCode}`,
      message: `Payment: ${order.paymentStatus.replace(/_/g, ' ')} · Shipping: ${order.fulfillmentStatus.replace(/_/g, ' ')}${
        order.trackingNumber ? ` · Tracking: ${order.trackingNumber}` : ''
      }.${balanceMsg}`,
      artworkId: order.artworkId,
      orderId: order.id,
    },
    broadcastSse
  );

  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
    action: 'UPDATE_ORDER',
    targetType: 'order',
    targetId: order.id,
    details: `Updated ${order.orderCode}: payment=${order.paymentStatus}, paid=${order.amountPaidIdr ?? 0}, fulfillment=${order.fulfillmentStatus}.`,
  });
  await saveDb();

  if (prevPaymentStatus !== 'paid' && order.paymentStatus === 'paid') {
    void sendOrderConfirmationEmail([order], db.settings).catch(() => undefined);
  } else if (req.body?.trackingNumber !== undefined || req.body?.fulfillmentStatus) {
    void sendShippingTrackingEmail(order, db.settings).catch(() => undefined);
  }

  broadcastSse('artwork:updated', { orderId: order.id });
  res.json({ order });
});

app.post(
  '/api/admin/orders/:id/payment-instructions',
  requireAdmin('orders'),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const message = sanitizeText(req.body?.message, 4000);
    if (!message) {
      res.status(400).json({ error: 'Payment instructions are required.' });
      return;
    }

    createNotification(
      db,
      {
        userId: order.buyerId,
        type: 'order',
        title: `Payment Instructions — ${order.orderCode}`,
        message,
        artworkId: order.artworkId,
        orderId: order.id,
      },
      broadcastSse
    );

    const mailResult = await sendOrderPaymentInstructionEmail({
      order,
      subject: sanitizeText(req.body?.subject, 140) || undefined,
      message,
      settings: db.settings,
    });

    addAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
      action: 'SEND_PAYMENT_INSTRUCTIONS',
      targetType: 'order',
      targetId: order.id,
      details: `Sent payment instructions for ${order.orderCode} to ${order.buyerEmail}.`,
    });
    await saveDb();
    res.json({ ok: true, emailed: mailResult.sent, reason: mailResult.reason });
  }
);

app.post(
  '/api/admin/test-email',
  requireAdmin('settings'),
  rateLimit({ windowMs: 60000, max: 5, keyPrefix: 'test_email' }),
  async (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const to = sanitizeText(req.body?.email, 120).toLowerCase() || req.user!.email;
    const result = await sendTestEmail(to, db.settings);
    if (!result.sent) {
      res.status(400).json({ error: result.reason || 'Failed to send test email.' });
      return;
    }
    res.json({ ok: true, to, messageId: result.messageId });
  }
);

app.put('/api/admin/settings', requireAdmin('settings'), async (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
  if (b.volumetricDivisor) db.settings.volumetricDivisor = Math.max(1000, Number(b.volumetricDivisor));
  if (b.ratePerKgIdr !== undefined) db.settings.ratePerKgIdr = Math.max(1000, Number(b.ratePerKgIdr));
  if (b.woodenCrateBaseIdr !== undefined) db.settings.woodenCrateBaseIdr = Math.max(0, Number(b.woodenCrateBaseIdr));
  if (b.woodenCratePerM2Idr !== undefined) db.settings.woodenCratePerM2Idr = Math.max(0, Number(b.woodenCratePerM2Idr));
  if (b.insuranceRatePercent !== undefined) db.settings.insuranceRatePercent = Math.max(0, Number(b.insuranceRatePercent));
  if (b.pickupAddress) db.settings.pickupAddress = sanitizeText(b.pickupAddress, 280);
  if (typeof b.galleryDomain === 'string' && b.galleryDomain.trim()) {
    db.settings.galleryDomain = sanitizeText(b.galleryDomain, 120)
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
  }
  if (typeof b.studioEmail === 'string' && b.studioEmail.trim()) {
    const cleanStudio = sanitizeText(b.studioEmail, 120).toLowerCase();
    if (cleanStudio.includes('@')) db.settings.studioEmail = cleanStudio;
  }
  if (typeof b.orderEmail === 'string' && b.orderEmail.trim()) {
    const cleanOrder = sanitizeText(b.orderEmail, 120).toLowerCase();
    if (cleanOrder.includes('@')) db.settings.orderEmail = cleanOrder;
  }
  const allowedCurrencies: SupportedCurrency[] = ['USD', 'IDR', 'SGD', 'EUR', 'GBP'];
  if (typeof b.defaultCurrency === 'string' && allowedCurrencies.includes(b.defaultCurrency as SupportedCurrency)) {
    db.settings.defaultCurrency = b.defaultCurrency as SupportedCurrency;
  }
  if (b.currencyRates && typeof b.currencyRates === 'object') {
    const existingRates = db.settings.currencyRates || {
      USD: 16000,
      IDR: 1,
      SGD: 11900,
      EUR: 17400,
      GBP: 20400,
    };
    const nextRates: Record<SupportedCurrency, number> = { ...existingRates, IDR: 1 };
    for (const code of allowedCurrencies) {
      if (code === 'IDR') continue;
      const val = Number((b.currencyRates as Record<string, unknown>)[code]);
      if (Number.isFinite(val) && val >= 100) {
        nextRates[code] = Math.round(val);
      }
    }
    db.settings.currencyRates = nextRates;
  }
  if (Array.isArray(b.paymentMethods)) {
    db.settings.paymentMethods = b.paymentMethods;
  }
  if (b.bankTransfer && typeof b.bankTransfer === 'object') {
    const bt = b.bankTransfer as Record<string, unknown>;
    db.settings.bankTransfer = {
      bankName: sanitizeText(bt.bankName, 80),
      accountNumber: sanitizeText(bt.accountNumber, 80),
      accountHolder: sanitizeText(bt.accountHolder, 120),
      whatsappNumber: sanitizeText(bt.whatsappNumber, 40) || undefined,
      instructions: sanitizeText(bt.instructions, 800) || undefined,
    };
  }
  if (b.socialLinks && typeof b.socialLinks === 'object') {
    const raw = b.socialLinks as Record<string, unknown>;
    const cleanHttpUrl = (val: unknown): string | undefined => {
      const s = sanitizeText(val, 240).trim();
      if (!s) return undefined;
      try {
        const parsed = new URL(s.startsWith('http://') || s.startsWith('https://') ? s : `https://${s}`);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
        return parsed.toString();
      } catch {
        return undefined;
      }
    };
    db.settings.socialLinks = {
      instagram: cleanHttpUrl(raw.instagram),
      facebook: cleanHttpUrl(raw.facebook),
      tiktok: cleanHttpUrl(raw.tiktok),
      youtube: cleanHttpUrl(raw.youtube),
      x: cleanHttpUrl(raw.x),
    };
  }
  if (b.defaultRentalDpPercent !== undefined) {
    const pct = Math.round(Number(b.defaultRentalDpPercent));
    if (Number.isFinite(pct)) {
      db.settings.defaultRentalDpPercent = Math.max(10, Math.min(100, pct));
    }
  }
  if (Array.isArray(b.categories) && b.categories.length > 0) {
    const cleanCats: GalleryCategory[] = [];
    for (const c of b.categories) {
      if (!c || typeof c !== 'object') continue;
      const name = sanitizeText((c as Record<string, unknown>).name, 60);
      const modeRaw = (c as Record<string, unknown>).defaultPreviewMode;
      const mode: ResolvedPreviewMode =
        modeRaw === 'pedestal' || modeRaw === 'none' ? modeRaw : 'room';
      if (name && !cleanCats.some((x) => x.name.toLowerCase() === name.toLowerCase())) {
        cleanCats.push({
          id: sanitizeText((c as Record<string, unknown>).id, 60) || `cat-${crypto.randomBytes(4).toString('hex')}`,
          name,
          defaultPreviewMode: mode,
        });
      }
    }
    if (cleanCats.length > 0) {
      db.settings.categories = cleanCats;
      db.settings.categoryPreviewModes = Object.fromEntries(
        cleanCats.map((c) => [c.name, c.defaultPreviewMode])
      );
    }
  } else if (b.categoryPreviewModes && typeof b.categoryPreviewModes === 'object') {
    const categories = db.settings.categories || [];
    for (const cat of categories) {
      const val = (b.categoryPreviewModes as Record<string, unknown>)[cat.name];
      if (val === 'room' || val === 'pedestal' || val === 'none') {
        cat.defaultPreviewMode = val;
      }
    }
    db.settings.categories = categories;
    db.settings.categoryPreviewModes = Object.fromEntries(
      categories.map((c) => [c.name, c.defaultPreviewMode])
    );
  }
  if (Array.isArray(b.roomWalls) && b.roomWalls.length > 0) {
    const cleanWalls: RoomWallPreset[] = [];
    for (const w of b.roomWalls) {
      if (!w || typeof w !== 'object') continue;
      const rec = w as Record<string, unknown>;
      const label = sanitizeText(rec.label, 60);
      const imageUrl = sanitizeWallImageUrl(rec.imageUrl);
      if (!label || !imageUrl) continue;
      cleanWalls.push({
        id: sanitizeText(rec.id, 60) || `wall-${crypto.randomBytes(4).toString('hex')}`,
        label,
        imageUrl,
        defaultX: clampWallNumber(rec.defaultX, 14, 86, 50),
        defaultY: clampWallNumber(rec.defaultY, 18, 78, 36),
        defaultWidthCm: clampWallNumber(rec.defaultWidthCm, 120, 900, 340),
      });
    }
    if (cleanWalls.length > 0) {
      db.settings.roomWalls = cleanWalls;
    }
  }
  if (Array.isArray(b.frameOptions)) {
    const cleanFrames: FrameOption[] = [];
    const seenIds = new Set<string>();
    for (const f of b.frameOptions.slice(0, 20)) {
      if (!f || typeof f !== 'object') continue;
      const rec = f as Record<string, unknown>;
      const name = sanitizeText(rec.name, 60);
      if (!name) continue;
      let id = sanitizeText(rec.id, 60)
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, '');
      if (!id || seenIds.has(id)) {
        id = `frame-${crypto.randomBytes(4).toString('hex')}`;
      }
      seenIds.add(id);
      const rawColor = sanitizeText(rec.colorHex, 20).trim();
      const colorHex = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor.toUpperCase() : '';
      const rawPrice = Number(rec.priceIdr);
      const priceIdr = Number.isFinite(rawPrice) ? Math.max(0, Math.round(rawPrice)) : 0;
      const description = sanitizeText(rec.description, 140) || undefined;
      cleanFrames.push({
        id,
        name,
        colorHex,
        priceIdr,
        description,
        enabled: Boolean(rec.enabled),
      });
    }
    db.settings.frameOptions = cleanFrames;
  }

  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
    action: 'UPDATE_SETTINGS',
    targetType: 'settings',
    targetId: 'system',
    details: 'Updated preview configuration, volumetric shipping, wooden crate, insurance, and payment settings.',
  });
  await saveDb();
  broadcastSse('artwork:updated', { settings: db.settings });
  res.json({ settings: db.settings });
});

app.post(
  '/api/newsletter',
  rateLimit({ windowMs: 60000, max: 10, keyPrefix: 'newsletter_sub' }),
  async (req, res) => {
    const emailResult = validateAndNormalizeEmail(req.body?.email);
    if (!emailResult.ok) {
      res.status(400).json({ error: emailResult.error || 'Please enter a valid email address.' });
      return;
    }
    const email = emailResult.email;
    const db = loadDb();
    if (!Array.isArray(db.newsletterSubscribers)) {
      db.newsletterSubscribers = [];
    }
    const existing = db.newsletterSubscribers.find((s) => s.email === email);
    if (existing) {
      res.json({ subscribed: true, alreadySubscribed: true });
      return;
    }
    db.newsletterSubscribers.push({
      id: `sub-${crypto.randomBytes(6).toString('hex')}`,
      email,
      createdAt: new Date().toISOString(),
    });
    await saveDb();
    res.status(201).json({ subscribed: true, alreadySubscribed: false });
  }
);

function sanitizeEventExternalUrl(raw: unknown): string | undefined {
  const s = sanitizeText(raw, 280).trim();
  if (!s) return undefined;
  try {
    const parsed = new URL(s.startsWith('http://') || s.startsWith('https://') ? s : `https://${s}`);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

app.post('/api/admin/events', requireAdmin('editorial'), async (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  const title = sanitizeText(req.body?.title, 140);
  if (!title) {
    res.status(400).json({ error: 'Event title is required.' });
    return;
  }
  const statusRaw = req.body?.status;
  const status: GalleryEventStatus =
    statusRaw === 'ongoing' || statusRaw === 'past' ? statusRaw : 'upcoming';
  const startDate = sanitizeText(req.body?.startDate, 40) || new Date().toISOString().slice(0, 10);
  const endDate = sanitizeText(req.body?.endDate, 40) || undefined;
  const location = sanitizeText(req.body?.location, 160);
  const description = sanitizeText(req.body?.description, 2000);
  const imageUrl = req.body?.imageUrl ? sanitizeImageOrDocUrl(req.body.imageUrl) || undefined : undefined;
  const externalUrl = sanitizeEventExternalUrl(req.body?.externalUrl);
  const linkedArtworkIds = Array.isArray(req.body?.linkedArtworkIds)
    ? req.body.linkedArtworkIds
        .filter((x: unknown): x is string => typeof x === 'string')
        .filter((id: string) => db.artworks.some((a) => a.id === id))
        .slice(0, 20)
    : [];
  const featured = Boolean(req.body?.featured);

  const now = new Date().toISOString();
  const event: GalleryEvent = {
    id: `evt-${crypto.randomBytes(6).toString('hex')}`,
    title,
    status,
    startDate,
    endDate,
    location,
    description,
    imageUrl,
    externalUrl,
    linkedArtworkIds,
    featured,
    createdAt: now,
    updatedAt: now,
  };
  if (!Array.isArray(db.events)) db.events = [];
  db.events.unshift(event);
  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
    action: 'CREATE_EVENT',
    targetType: 'event',
    targetId: event.id,
    details: `Created event/exhibition "${event.title}".`,
  });
  await saveDb();
  broadcastSse('artwork:updated', { eventId: event.id });
  res.status(201).json({ event });
});

app.put('/api/admin/events/:id', requireAdmin('editorial'), async (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  if (!Array.isArray(db.events)) db.events = [];
  const event = db.events.find((e) => e.id === req.params.id);
  if (!event) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }
  const b = req.body || {};
  if (b.title !== undefined) {
    const title = sanitizeText(b.title, 140);
    if (!title) {
      res.status(400).json({ error: 'Event title cannot be empty.' });
      return;
    }
    event.title = title;
  }
  if (b.status === 'upcoming' || b.status === 'ongoing' || b.status === 'past') {
    event.status = b.status;
  }
  if (b.startDate !== undefined) event.startDate = sanitizeText(b.startDate, 40) || event.startDate;
  if (b.endDate !== undefined) event.endDate = sanitizeText(b.endDate, 40) || undefined;
  if (b.location !== undefined) event.location = sanitizeText(b.location, 160);
  if (b.description !== undefined) event.description = sanitizeText(b.description, 2000);
  if (b.imageUrl !== undefined) {
    event.imageUrl = b.imageUrl ? sanitizeImageOrDocUrl(b.imageUrl) || undefined : undefined;
  }
  if (b.externalUrl !== undefined) event.externalUrl = sanitizeEventExternalUrl(b.externalUrl);
  if (Array.isArray(b.linkedArtworkIds)) {
    event.linkedArtworkIds = b.linkedArtworkIds
      .filter((x: unknown): x is string => typeof x === 'string')
      .filter((id: string) => db.artworks.some((a) => a.id === id))
      .slice(0, 20);
  }
  if (b.featured !== undefined) event.featured = Boolean(b.featured);
  event.updatedAt = new Date().toISOString();

  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
    action: 'UPDATE_EVENT',
    targetType: 'event',
    targetId: event.id,
    details: `Updated event/exhibition "${event.title}".`,
  });
  await saveDb();
  broadcastSse('artwork:updated', { eventId: event.id });
  res.json({ event });
});

app.delete('/api/admin/events/:id', requireAdmin('editorial'), async (req: AuthenticatedRequest, res) => {
  const db = loadDb();
  if (!Array.isArray(db.events)) db.events = [];
  const idx = db.events.findIndex((e) => e.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }
  const [removed] = db.events.splice(idx, 1);
  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: req.user!.role === 'owner' ? 'owner' : 'staff',
    action: 'DELETE_EVENT',
    targetType: 'event',
    targetId: removed.id,
    details: `Deleted event/exhibition "${removed.title}".`,
  });
  await saveDb();
  broadcastSse('artwork:updated', { eventId: removed.id });
  res.json({ deleted: true });
});

app.post('/api/admin/staff', requireAdmin(), async (req: AuthenticatedRequest, res) => {
  if (req.user!.role !== 'owner') {
    res.status(403).json({ error: 'Only the Owner can manage staff accounts.' });
    return;
  }
  const db = loadDb();
  const name = sanitizeText(req.body?.name, 80);
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const cmsRole = req.body?.cmsRole === 'curator' ? 'curator' : 'manager';
  const allowedPermissions: AdminPermission[] = ['catalog', 'auctions', 'editorial', 'orders', 'settings'];
  const permissions = (cmsRole === 'curator'
    ? ['catalog', 'auctions', 'editorial']
    : ['catalog', 'auctions', 'orders', 'settings']
  ).filter((permission): permission is AdminPermission =>
    allowedPermissions.includes(permission as AdminPermission)
  );

  if (!name || !email.includes('@') || password.length < 6) {
    res.status(400).json({ error: 'Name, valid email, and password (min. 6 characters) are required.' });
    return;
  }
  if (db.accounts.some((a) => a.email === email)) {
    res.status(409).json({ error: 'Email is already registered.' });
    return;
  }

  const staffId = `usr-stf-${crypto.randomBytes(4).toString('hex')}`;
  db.accounts.push({
    id: staffId,
    name,
    email,
    alias: cmsRole === 'curator' ? 'Gallery Curator' : 'Gallery Manager',
    role: 'staff',
    cmsRole,
    permissions,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  });

  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: 'owner',
    action: 'CREATE_STAFF',
    targetType: 'account',
    targetId: staffId,
    details: `Added staff account ${name} (${email}) with permissions: ${permissions.join(', ')}.`,
  });
  await saveDb();
  res.json({ ok: true });
});

app.delete('/api/admin/staff/:id', requireAdmin(), async (req: AuthenticatedRequest, res) => {
  if (req.user!.role !== 'owner') {
    res.status(403).json({ error: 'Only the Owner can remove staff accounts.' });
    return;
  }
  const db = loadDb();
  const idx = db.accounts.findIndex((a) => a.id === req.params.id && a.role === 'staff');
  if (idx === -1) {
    res.status(404).json({ error: 'Staff account not found.' });
    return;
  }
  const removed = db.accounts[idx];
  db.accounts.splice(idx, 1);

  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: 'owner',
    action: 'REMOVE_STAFF',
    targetType: 'account',
    targetId: removed.id,
    details: `Removed staff account access for ${removed.email}.`,
  });
  await saveDb();
  res.json({ ok: true });
});

app.put('/api/admin/staff/:id', requireAdmin(), async (req: AuthenticatedRequest, res) => {
  if (req.user!.role !== 'owner') {
    res.status(403).json({ error: 'Only the Owner can manage staff accounts.' });
    return;
  }
  const db = loadDb();
  const account = db.accounts.find((a) => a.id === req.params.id && a.role === 'staff');
  if (!account) {
    res.status(404).json({ error: 'Staff account not found.' });
    return;
  }

  if (req.body?.name !== undefined) {
    account.name = sanitizeText(req.body.name, 80) || account.name;
  }
  if (req.body?.email !== undefined) {
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    if (!email.includes('@')) {
      res.status(400).json({ error: 'A valid staff email is required.' });
      return;
    }
    if (db.accounts.some((a) => a.id !== account.id && a.email === email)) {
      res.status(409).json({ error: 'Email is already registered.' });
      return;
    }
    account.email = email;
  }
  if (typeof req.body?.password === 'string' && req.body.password) {
    if (req.body.password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    account.passwordHash = hashPassword(req.body.password);
  }

  const cmsRole = req.body?.cmsRole === 'curator' ? 'curator' : req.body?.cmsRole === 'manager' ? 'manager' : account.cmsRole || 'manager';
  account.cmsRole = cmsRole;
  account.permissions = cmsRole === 'curator'
    ? ['catalog', 'auctions', 'editorial']
    : ['catalog', 'auctions', 'orders', 'settings'];
  account.alias = cmsRole === 'curator' ? 'Gallery Curator' : 'Gallery Manager';

  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: 'owner',
    action: 'UPDATE_STAFF',
    targetType: 'account',
    targetId: account.id,
    details: `Updated staff account ${account.email} as ${cmsRole}.`,
  });
  await saveDb();
  res.json({ ok: true, staff: account });
});

app.put('/api/admin/buyers/:id', requireAdmin(), async (req: AuthenticatedRequest, res) => {
  if (req.user!.role !== 'owner') {
    res.status(403).json({ error: 'Only the Owner can manage collector accounts.' });
    return;
  }
  const db = loadDb();
  const account = db.accounts.find((a) => a.id === req.params.id && a.role === 'buyer');
  if (!account) {
    res.status(404).json({ error: 'Collector account not found.' });
    return;
  }
  if (req.body?.name !== undefined) {
    account.name = sanitizeText(req.body.name, 80) || account.name;
  }
  if (req.body?.alias !== undefined) {
    account.alias = sanitizeText(req.body.alias, 80) || account.alias;
  }
  if (typeof req.body?.emailVerified === 'boolean') {
    account.emailVerified = req.body.emailVerified;
  }
  if (typeof req.body?.password === 'string' && req.body.password) {
    if (req.body.password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    account.passwordHash = hashPassword(req.body.password);
  }
  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: 'owner',
    action: 'UPDATE_BUYER',
    targetType: 'account',
    targetId: account.id,
    details: `Updated collector account ${account.email}.`,
  });
  await saveDb();
  res.json({ ok: true });
});

app.post('/api/admin/buyers/:id/notification', requireAdmin(), async (req: AuthenticatedRequest, res) => {
  if (req.user!.role !== 'owner') {
    res.status(403).json({ error: 'Only the Owner can send collector notifications.' });
    return;
  }
  const db = loadDb();
  const account = db.accounts.find((a) => a.id === req.params.id && a.role === 'buyer');
  if (!account) {
    res.status(404).json({ error: 'Collector account not found.' });
    return;
  }
  const subject = sanitizeText(req.body?.subject, 140);
  const message = sanitizeText(req.body?.message, 4000);
  if (!subject || !message) {
    res.status(400).json({ error: 'Subject and message are required.' });
    return;
  }

  createNotification(
    db,
    {
      userId: account.id,
      type: 'system',
      title: subject,
      message,
    },
    broadcastSse
  );
  const mailResult = await sendCustomAccountEmail({
    recipientEmail: account.email,
    subject,
    message,
    settings: db.settings,
  });
  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: 'owner',
    action: 'NOTIFY_BUYER',
    targetType: 'account',
    targetId: account.id,
    details: `Sent collector notification "${subject}" to ${account.email}.`,
  });
  await saveDb();
  res.json({
    ok: true,
    emailed: mailResult.sent,
    reason: mailResult.sent ? undefined : mailResult.reason,
  });
});

app.delete('/api/admin/buyers/:id', requireAdmin(), async (req: AuthenticatedRequest, res) => {
  if (req.user!.role !== 'owner') {
    res.status(403).json({ error: 'Only the Owner can remove collector accounts.' });
    return;
  }
  const db = loadDb();
  const idx = db.accounts.findIndex((a) => a.id === req.params.id && a.role === 'buyer');
  if (idx === -1) {
    res.status(404).json({ error: 'Collector account not found.' });
    return;
  }
  const removed = db.accounts[idx];
  db.accounts.splice(idx, 1);

  addAuditLog(db, {
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: 'owner',
    action: 'REMOVE_BUYER',
    targetType: 'account',
    targetId: removed.id,
    details: `Removed collector account ${removed.name} (${removed.email}).`,
  });
  await saveDb();
  res.json({ ok: true });
});

function escapeHtmlAttr(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolveRequestBaseUrl(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const host = req.get('host');
  if (host) {
    const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)
      ?.split(',')[0]
      ?.trim();
    const proto =
      forwardedProto === 'http' || forwardedProto === 'https'
        ? forwardedProto
        : req.protocol || 'https';
    return `${proto}://${host}`;
  }
  return configured || 'https://soullmongallery.com';
}

function resolveAbsoluteOgImageUrl(rawImage: string | undefined, baseUrl: string): string {
  const fallback = `${baseUrl}/gallery/featured.jpeg`;
  if (!rawImage || rawImage.startsWith('data:')) return fallback;
  if (/^https?:\/\//i.test(rawImage)) return rawImage;
  const cleanPath = rawImage.startsWith('/') ? rawImage : `/${rawImage}`;
  return `${baseUrl}${cleanPath}`;
}

function resolveOgImageType(rawImage: string): string {
  const lower = rawImage.toLowerCase().split('?')[0];
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function injectDynamicOgHtml(html: string, req: express.Request): string {
  try {
    const db = loadDb();
    const baseUrl = resolveRequestBaseUrl(req);
    const artworkId = sanitizeText(req.query?.artwork, 80);
    const matchedArtwork = artworkId
      ? db.artworks.find((a) => a.id === artworkId || a.accessionNumber === artworkId)
      : undefined;

    const ogTitle = matchedArtwork
      ? `${matchedArtwork.title} — soullmongallery`
      : db.editorial.seoTitle || 'soullmongallery — Fine Art, Collectibles & Live Auctions';

    const rawDesc = matchedArtwork
      ? `${matchedArtwork.medium} · ${matchedArtwork.dimensions.label} (${matchedArtwork.year}). ${matchedArtwork.story || ''}`.trim()
      : db.editorial.seoDescription ||
        'Private gallery platform for original paintings and curated collectibles by soullmongallery with direct purchase, live auctions, and verified certificates of authenticity.';
    const ogDescription = rawDesc.length > 160 ? `${rawDesc.slice(0, 157)}...` : rawDesc;

    const ogUrl = matchedArtwork
      ? `${baseUrl}/?artwork=${encodeURIComponent(matchedArtwork.id)}`
      : `${baseUrl}/`;

    const ogImage = resolveAbsoluteOgImageUrl(
      matchedArtwork?.images?.[0] ||
        db.editorial.heroBannerImage ||
        db.artworks.find((artwork) => artwork.featured)?.images?.[0] ||
        '/gallery/featured.jpeg',
      baseUrl
    );
    const ogImageType = resolveOgImageType(ogImage);
    const ogAlt = matchedArtwork
      ? `${matchedArtwork.title} by ${matchedArtwork.artist} at soullmongallery`
      : `${db.editorial.heroTitle || 'soullmongallery'} — Homepage Hero Preview`;

    const replaceMeta = (
      src: string,
      attrName: 'property' | 'name',
      attrValue: string,
      newContent: string
    ) => {
      const escapedVal = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(
        `<meta\\s+${attrName}=["']${escapedVal}["']\\s+content=["'][^"']*["']\\s*/?>`,
        'i'
      );
      return src.replace(
        re,
        `<meta ${attrName}="${attrValue}" content="${escapeHtmlAttr(newContent)}" />`
      );
    };

    let out = html.replace(
      /<title>[^<]*<\/title>/i,
      `<title>${escapeHtmlAttr(ogTitle)}</title>`
    );
    out = replaceMeta(out, 'name', 'description', ogDescription);
    out = replaceMeta(out, 'property', 'og:title', ogTitle);
    out = replaceMeta(out, 'property', 'og:description', ogDescription);
    out = replaceMeta(out, 'property', 'og:url', ogUrl);
    out = replaceMeta(out, 'property', 'og:image', ogImage);
    out = replaceMeta(out, 'property', 'og:image:secure_url', ogImage);
    out = replaceMeta(out, 'property', 'og:image:type', ogImageType);
    out = replaceMeta(out, 'property', 'og:image:width', '1200');
    out = replaceMeta(out, 'property', 'og:image:height', '630');
    out = replaceMeta(out, 'property', 'og:image:alt', ogAlt);
    out = replaceMeta(out, 'name', 'twitter:title', ogTitle);
    out = replaceMeta(out, 'name', 'twitter:description', ogDescription);
    out = replaceMeta(out, 'name', 'twitter:image', ogImage);
    out = replaceMeta(out, 'name', 'twitter:image:alt', ogAlt);
    out = out.replace(
      /<link\s+rel=["']canonical["']\s+href=["'][^"']*["']\s*\/?>/i,
      `<link rel="canonical" href="${escapeHtmlAttr(ogUrl)}" />`
    );
    return out;
  } catch {
    return html;
  }
}

// --- Server Startup with Vite Dev Middleware or Static Production ---
async function startServer() {
  await initStore();
  startAuctionScheduler(broadcastSse);

  const isProd =
    process.env.NODE_ENV === 'production' || process.argv.includes('--production');
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/', async (req, res, next) => {
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        const finalHtml = injectDynamicOgHtml(transformed, req);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(finalHtml);
      } catch (err) {
        next(err);
      }
    });
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
const BaseHTMLElement = typeof HTMLElement !== 'undefined' ? HTMLElement : class {};
export class ErrorOverlay extends BaseHTMLElement {}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        index: false,
        immutable: true,
        maxAge: '1y',
      })
    );
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
            return;
          }
          res.setHeader('Cache-Control', 'public, max-age=3600');
        },
      })
    );
    app.use((req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        const rawHtml = fs.readFileSync(indexHtml, 'utf8');
        res
          .status(200)
          .set({
            'Content-Type': 'text/html',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
          })
          .send(injectDynamicOgHtml(rawHtml, req));
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`soullmongallery platform listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start soullmongallery server:', err);
  process.exit(1);
});
