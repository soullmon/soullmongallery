import crypto from 'crypto';
import { loadDb, saveDb, withAuctionLock, type GalleryDatabase } from './store';
import { sendAuctionWonEmail } from './mailer';
import type {
  Artwork,
  AuctionSession,
  AuditLog,
  Order,
  RentalStatus,
  SelectedFrameInfo,
  ShippingMethod,
  ShippingQuote,
  SystemSettings,
  UserNotification,
} from '../shared/types';

export const PAYMENT_EXPIRY_HOURS = 24;
export const PAYMENT_EXPIRY_MS = PAYMENT_EXPIRY_HOURS * 60 * 60 * 1000;

export function getArtworkStock(artwork: Artwork): number {
  if (typeof artwork.stockQuantity === 'number' && Number.isFinite(artwork.stockQuantity)) {
    return Math.max(0, Math.floor(artwork.stockQuantity));
  }
  return artwork.status === 'sold' ? 0 : 1;
}

export function reserveOneArtworkUnit(artwork: Artwork, nowIso: string): boolean {
  const current = getArtworkStock(artwork);
  if (current <= 0) {
    artwork.stockQuantity = 0;
    artwork.status = 'sold';
    artwork.updatedAt = nowIso;
    return false;
  }
  const next = current - 1;
  artwork.stockQuantity = next;
  if (next === 0) {
    artwork.status = 'sold';
  }
  artwork.updatedAt = nowIso;
  return true;
}

export function releaseOneArtworkUnit(artwork: Artwork, nowIso: string): void {
  const current = getArtworkStock(artwork);
  artwork.stockQuantity = current + 1;
  if (artwork.status === 'sold') {
    artwork.status = 'available';
  }
  artwork.updatedAt = nowIso;
}

const RENTAL_UNPAID_EXPIRABLE_STATUSES = new Set<RentalStatus>([
  'pending_payment',
  'awaiting_payment',
]);

export type SseBroadcaster = (event: string, data: unknown) => void;

export function addAuditLog(
  db: GalleryDatabase,
  entry: Omit<AuditLog, 'id' | 'createdAt'>
): AuditLog {
  const log: AuditLog = {
    id: `aud-${crypto.randomBytes(4).toString('hex')}`,
    createdAt: new Date().toISOString(),
    ...entry,
  };
  db.auditLogs.unshift(log);
  if (db.auditLogs.length > 500) db.auditLogs.length = 500;
  return log;
}

export function createNotification(
  db: GalleryDatabase,
  input: Omit<UserNotification, 'id' | 'read' | 'createdAt'>,
  broadcast?: SseBroadcaster
): UserNotification {
  const notif: UserNotification = {
    id: `ntf-${crypto.randomBytes(4).toString('hex')}`,
    read: false,
    createdAt: new Date().toISOString(),
    ...input,
  };
  db.notifications.unshift(notif);
  if (db.notifications.length > 300) db.notifications.length = 300;
  broadcast?.('notification', notif);
  return notif;
}

const DESTINATION_MULTIPLIER: Record<string, number> = {
  'Jabodetabek (Greater Jakarta)': 1.0,
  Jabodetabek: 1.0,
  'Java (Bandung / Surabaya / Yogyakarta)': 1.12,
  'Jawa (Bandung / Surabaya / Yogyakarta)': 1.12,
  'Bali & Nusa Tenggara': 1.28,
  'Sumatra & Kalimantan': 1.38,
  'Sumatera & Kalimantan': 1.38,
  'Sulawesi & Eastern Indonesia': 1.55,
  'Sulawesi & Indonesia Timur': 1.55,
  'International (DHL / Art Freight)': 3.5,
  'Internasional (DHL / Art Freight)': 3.5,
};

export function calculateShippingQuote(
  artwork: Artwork,
  settings: SystemSettings,
  options: {
    method: ShippingMethod;
    destinationCity?: string;
    woodenCrateSelected: boolean;
    insuranceSelected: boolean;
    declaredValue?: number;
  }
): ShippingQuote {
  const { widthCm, heightCm, depthCm } = artwork.dimensions;
  // Add modest protective packaging clearance (+8cm) for volumetric calculation
  const packedW = Math.max(10, widthCm + 6);
  const packedH = Math.max(10, heightCm + 6);
  const packedD = Math.max(8, depthCm + 6);

  const volumetricWeightKg = Number(
    ((packedW * packedH * packedD) / Math.max(6000, settings.volumetricDivisor || 6000)).toFixed(2)
  );
  const actualWeightKg = Number((artwork.weightKg || 5).toFixed(2));
  const chargeableWeightKg = Math.max(actualWeightKg, volumetricWeightKg);

  const city = options.destinationCity || 'Jabodetabek (Greater Jakarta)';
  const multiplier = DESTINATION_MULTIPLIER[city] ?? 1.4;

  const baseShippingCost =
    options.method === 'self_pickup'
      ? 0
      : Math.round(chargeableWeightKg * settings.ratePerKgIdr * multiplier);

  const areaM2 = (widthCm * heightCm) / 10000;
  const woodenCrateCost =
    options.method === 'self_pickup' || !options.woodenCrateSelected
      ? 0
      : Math.round(settings.woodenCrateBaseIdr + areaM2 * settings.woodenCratePerM2Idr);

  const itemVal = options.declaredValue ?? artwork.priceIdr;
  const insuranceCost = options.insuranceSelected
    ? Math.round((itemVal * settings.insuranceRatePercent) / 100)
    : 0;

  return {
    method: options.method,
    destinationCity: city,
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

export function placeBidAtomic(params: {
  auctionId: string;
  bidder: { id: string; name: string; alias: string };
  amount: number;
  maxAutoBid?: number;
  broadcast: SseBroadcaster;
}): Promise<{
  auction: AuctionSession;
  extended: boolean;
  message: string;
}> {
  const { auctionId, bidder, amount, maxAutoBid, broadcast } = params;

  return withAuctionLock(auctionId, async () => {
    const db = loadDb();
    const auction = db.auctions.find((a) => a.id === auctionId);
    if (!auction) {
      throw new Error('Auction session not found.');
    }
    if (auction.status !== 'active') {
      throw new Error('This auction is not currently active or has already ended.');
    }

    const nowMs = Date.now();
    const endMs = Date.parse(auction.endTime);
    if (nowMs >= endMs) {
      throw new Error('Auction bidding time has ended.');
    }

    // Check Bid Bond / Deposit requirement
    if (auction.requireDeposit && auction.depositAmount > 0) {
      const hasHeldDeposit = db.deposits.some(
        (d) =>
          d.auctionId === auctionId &&
          d.userId === bidder.id &&
          d.status === 'held' &&
          d.amount >= auction.depositAmount
      );
      if (!hasHeldDeposit) {
        throw new Error(
          `A security deposit of IDR ${auction.depositAmount.toLocaleString('en-US')} is required before bidding.`
        );
      }
    }

    const minRequired =
      auction.bidCount === 0
        ? auction.openingBid
        : auction.currentBid + auction.bidIncrement;

    if (!Number.isFinite(amount) || amount < minRequired) {
      throw new Error(
        `Minimum required bid is IDR ${minRequired.toLocaleString('en-US')}.`
      );
    }

    if ((amount - auction.openingBid) % auction.bidIncrement !== 0 && amount !== minRequired) {
      throw new Error(
        `Bid amount must follow increments of IDR ${auction.bidIncrement.toLocaleString('en-US')} from the opening bid.`
      );
    }

    if (maxAutoBid !== undefined && maxAutoBid !== null) {
      if (!Number.isFinite(maxAutoBid) || maxAutoBid < amount) {
        throw new Error('Maximum Auto-Bid limit must be greater than or equal to the current bid.');
      }
    }

    const prevHighestId = auction.highestBidderId;
    const prevHighestAlias = auction.highestBidderAlias;

    if (!db.autoBidLimits[auctionId]) {
      db.autoBidLimits[auctionId] = {};
    }

    // Record bidder's manual bid first
    const manualBidTime = new Date().toISOString();
    auction.bids.unshift({
      id: `bid-${crypto.randomBytes(4).toString('hex')}`,
      auctionId,
      bidderId: bidder.id,
      bidderAlias: bidder.alias,
      amount,
      isAutoBid: false,
      createdAt: manualBidTime,
    });
    auction.currentBid = amount;
    auction.highestBidderId = bidder.id;
    auction.highestBidderAlias = bidder.alias;
    auction.bidCount += 1;

    if (maxAutoBid && maxAutoBid >= amount) {
      db.autoBidLimits[auctionId][bidder.id] = maxAutoBid;
    }

    // Notify previous highest bidder if outbid
    if (prevHighestId && prevHighestId !== bidder.id) {
      createNotification(
        db,
        {
          userId: prevHighestId,
          type: 'outbid',
          title: 'You Have Been Outbid',
          message: `The highest bid on "${auction.title}" is now IDR ${amount.toLocaleString('en-US')} by ${bidder.alias}.`,
          artworkId: auction.artworkId,
          auctionId: auction.id,
        },
        broadcast
      );
    }

    // Proxy / Auto-Bid resolution against any competing bidder's stored maxAutoBid
    const limits = db.autoBidLimits[auctionId];
    if (prevHighestId && prevHighestId !== bidder.id) {
      const rivalMax = limits[prevHighestId] || 0;
      const bidderMax = limits[bidder.id] || amount;

      if (rivalMax >= amount + auction.bidIncrement) {
        if (rivalMax > bidderMax) {
          // Rival wins via proxy up to min(rivalMax, bidderMax + increment)
          const rivalNext = Math.min(rivalMax, bidderMax + auction.bidIncrement);
          if (bidderMax > amount) {
            // Show bidder's max ceiling reached before rival outbids
            auction.bids.unshift({
              id: `bid-${crypto.randomBytes(4).toString('hex')}`,
              auctionId,
              bidderId: bidder.id,
              bidderAlias: bidder.alias,
              amount: bidderMax,
              isAutoBid: true,
              createdAt: new Date(Date.now() + 1).toISOString(),
            });
            auction.bidCount += 1;
          }
          auction.bids.unshift({
            id: `bid-${crypto.randomBytes(4).toString('hex')}`,
            auctionId,
            bidderId: prevHighestId,
            bidderAlias: prevHighestAlias || 'Collector',
            amount: rivalNext,
            isAutoBid: true,
            createdAt: new Date(Date.now() + 2).toISOString(),
          });
          auction.currentBid = rivalNext;
          auction.highestBidderId = prevHighestId;
          auction.highestBidderAlias = prevHighestAlias;
          auction.bidCount += 1;

          createNotification(
            db,
            {
              userId: bidder.id,
              type: 'outbid',
              title: 'Competing Auto-Bid Responded',
              message: `A competing Auto-Bid raised "${auction.title}" to IDR ${rivalNext.toLocaleString('en-US')}.`,
              artworkId: auction.artworkId,
              auctionId: auction.id,
            },
            broadcast
          );
        } else if (bidderMax > rivalMax) {
          // Rival pushes up to their max, then current bidder auto-counters one step higher
          if (rivalMax >= amount + auction.bidIncrement) {
            auction.bids.unshift({
              id: `bid-${crypto.randomBytes(4).toString('hex')}`,
              auctionId,
              bidderId: prevHighestId,
              bidderAlias: prevHighestAlias || 'Collector',
              amount: rivalMax,
              isAutoBid: true,
              createdAt: new Date(Date.now() + 1).toISOString(),
            });
            const bidderCounter = Math.min(bidderMax, rivalMax + auction.bidIncrement);
            auction.bids.unshift({
              id: `bid-${crypto.randomBytes(4).toString('hex')}`,
              auctionId,
              bidderId: bidder.id,
              bidderAlias: bidder.alias,
              amount: bidderCounter,
              isAutoBid: true,
              createdAt: new Date(Date.now() + 2).toISOString(),
            });
            auction.currentBid = bidderCounter;
            auction.highestBidderId = bidder.id;
            auction.highestBidderAlias = bidder.alias;
            auction.bidCount += 2;
          }
        } else if (rivalMax === bidderMax && rivalMax > amount) {
          // Tie at max limit goes to earlier proxy holder
          auction.bids.unshift({
            id: `bid-${crypto.randomBytes(4).toString('hex')}`,
            auctionId,
            bidderId: prevHighestId,
            bidderAlias: prevHighestAlias || 'Collector',
            amount: rivalMax,
            isAutoBid: true,
            createdAt: new Date(Date.now() + 1).toISOString(),
          });
          auction.currentBid = rivalMax;
          auction.highestBidderId = prevHighestId;
          auction.highestBidderAlias = prevHighestAlias;
          auction.bidCount += 1;
        }
      }
    }

    // Anti-sniping check
    let extended = false;
    const remainingMs = Date.parse(auction.endTime) - Date.now();
    if (remainingMs <= auction.antiSnipeWindowSec * 1000) {
      const newEndMs = Date.now() + auction.antiSnipeExtendSec * 1000;
      auction.endTime = new Date(newEndMs).toISOString();
      auction.extensionsCount += 1;
      extended = true;
    }

    addAuditLog(db, {
      actorId: bidder.id,
      actorName: bidder.name,
      actorRole: 'buyer',
      action: 'PLACE_BID',
      targetType: 'auction',
      targetId: auction.id,
      details: `Bid IDR ${amount.toLocaleString('en-US')}${extended ? ' (Triggered Anti-Sniping)' : ''}`,
    });

    await saveDb();

    broadcast('bid:placed', {
      auction,
      extended,
      serverTime: Date.now(),
    });

    return {
      auction,
      extended,
      message: extended
        ? 'Bid recorded! Auction closing time automatically extended (anti-sniping).'
        : 'Your bid was recorded atomically.',
    };
  });
}

export function settleAuctionAtomic(
  auctionId: string,
  broadcast: SseBroadcaster,
  reason: 'expired' | 'manual_close'
): Promise<AuctionSession | null> {
  return withAuctionLock(auctionId, async () => {
    const db = loadDb();
    const auction = db.auctions.find((a) => a.id === auctionId);
    if (!auction || (auction.status !== 'active' && auction.status !== 'paused')) {
      return null;
    }

    const artwork = db.artworks.find((w) => w.id === auction.artworkId);
    const hasWinner =
      Boolean(auction.highestBidderId) && auction.currentBid >= (auction.reservePrice || 0);

    if (hasWinner && auction.highestBidderId && artwork) {
      const winnerId = auction.highestBidderId;
      const winnerAccount = db.accounts.find((u) => u.id === winnerId);
      const winnerName = winnerAccount?.name || auction.highestBidderAlias || 'Auction Winner';
      const winnerEmail = winnerAccount?.email || 'collector@soullmongallery.com';

      // Apply winner's held deposit if any
      let depositApplied = 0;
      for (const dep of db.deposits) {
        if (dep.auctionId === auction.id && dep.status === 'held') {
          if (dep.userId === winnerId) {
            dep.status = 'applied';
            dep.updatedAt = new Date().toISOString();
            depositApplied += dep.amount;
          } else {
            dep.status = 'refunded';
            dep.updatedAt = new Date().toISOString();
            createNotification(
              db,
              {
                userId: dep.userId,
                type: 'deposit',
                title: 'Security Deposit Refunded',
                message: `Auction for "${artwork.title}" has closed. Your deposit of IDR ${dep.amount.toLocaleString('en-US')} was automatically refunded.`,
                artworkId: artwork.id,
                auctionId: auction.id,
              },
              broadcast
            );
          }
        }
      }

      const orderId = `ord-${crypto.randomBytes(4).toString('hex')}`;
      const orderCode = `SG-AUC-${new Date().getFullYear()}-${String(db.orders.length + 101)}`;
      const defaultShipping = calculateShippingQuote(artwork, db.settings, {
        method: 'cargo_volumetric',
        destinationCity: 'Jabodetabek (Greater Jakarta)',
        woodenCrateSelected: true,
        insuranceSelected: true,
        declaredValue: auction.currentBid,
      });

      const order: Order = {
        id: orderId,
        orderCode,
        type: 'auction_win',
        artworkId: artwork.id,
        artworkTitle: artwork.title,
        artworkImage: artwork.images[0] || '/gallery/featured.jpeg',
        auctionId: auction.id,
        buyerId: winnerId,
        buyerName: winnerName,
        buyerEmail: winnerEmail,
        buyerPhone: '-',
        itemPrice: auction.currentBid,
        depositApplied,
        shippingMethod: 'cargo_volumetric',
        shippingDetails: {
          destinationCity: defaultShipping.destinationCity,
          address: 'Awaiting collector delivery address confirmation',
          volumetricWeightKg: defaultShipping.volumetricWeightKg,
          actualWeightKg: defaultShipping.actualWeightKg,
          chargeableWeightKg: defaultShipping.chargeableWeightKg,
          baseShippingCost: defaultShipping.baseShippingCost,
          woodenCrateSelected: true,
          woodenCrateCost: defaultShipping.woodenCrateCost,
          insuranceSelected: true,
          insuranceCost: defaultShipping.insuranceCost,
        },
        totalAmount: Math.max(0, auction.currentBid - depositApplied + defaultShipping.totalShippingCost),
        paymentStatus: 'pending',
        fulfillmentStatus: 'awaiting_payment',
        paymentMethod: 'va_bca',
        paymentGatewayRef: `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        paymentExpiresAt: new Date(Date.now() + PAYMENT_EXPIRY_MS).toISOString(),
        stockReserved: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      db.orders.unshift(order);
      auction.winnerOrderId = order.id;
      auction.status = 'settled';
      reserveOneArtworkUnit(artwork, new Date().toISOString());

      createNotification(
        db,
        {
          userId: winnerId,
          type: 'won',
          title: 'Congratulations! You Won the Auction',
          message: `You won "${artwork.title}" for IDR ${auction.currentBid.toLocaleString('en-US')}. Please complete settlement & shipping details.`,
          artworkId: artwork.id,
          auctionId: auction.id,
          orderId: order.id,
        },
        broadcast
      );
      void sendAuctionWonEmail(order, db.settings).catch(() => undefined);

      // Notify losing participants
      const participantIds = new Set(auction.bids.map((b) => b.bidderId));
      for (const pid of participantIds) {
        if (pid !== winnerId) {
          createNotification(
            db,
            {
              userId: pid,
              type: 'lost',
              title: 'Auction Session Ended',
              message: `Auction for "${artwork.title}" was won by ${auction.highestBidderAlias} at IDR ${auction.currentBid.toLocaleString('en-US')}.`,
              artworkId: artwork.id,
              auctionId: auction.id,
            },
            broadcast
          );
        }
      }
    } else {
      // Unsold or reserve not met: refund all held deposits
      for (const dep of db.deposits) {
        if (dep.auctionId === auction.id && dep.status === 'held') {
          dep.status = 'refunded';
          dep.updatedAt = new Date().toISOString();
          createNotification(
            db,
            {
              userId: dep.userId,
              type: 'deposit',
              title: 'Deposit Refunded (Auction Closed)',
              message: `Auction "${auction.title}" closed without a winning bid. Deposit IDR ${dep.amount.toLocaleString('en-US')} has been refunded.`,
              artworkId: auction.artworkId,
              auctionId: auction.id,
            },
            broadcast
          );
        }
      }
      auction.status = 'ended';
      if (artwork) {
        artwork.status = 'available';
        artwork.updatedAt = new Date().toISOString();
      }
    }

    addAuditLog(db, {
      actorId: 'system',
      actorName: reason === 'manual_close' ? 'Owner / CMS' : 'Auction Scheduler',
      actorRole: 'system',
      action: 'SETTLE_AUCTION',
      targetType: 'auction',
      targetId: auction.id,
      details: hasWinner
        ? `Auction settled (${reason}). Winner: ${auction.highestBidderAlias} @ IDR ${auction.currentBid.toLocaleString('en-US')}`
        : `Auction closed (${reason}) without a winning bid meeting the reserve price.`,
    });

    await saveDb();
    broadcast('auction:updated', { auction, artwork, serverTime: Date.now() });
    return auction;
  });
}

export function buyItNowAtomic(params: {
  auctionId: string;
  buyer: { id: string; name: string; email: string; phone: string };
  shippingInput: {
    method: ShippingMethod;
    destinationCity: string;
    address: string;
    woodenCrateSelected: boolean;
    insuranceSelected: boolean;
    pickupDate?: string;
    pickupSlot?: string;
  };
  paymentMethod: string;
  selectedFrame?: SelectedFrameInfo;
  broadcast: SseBroadcaster;
}): Promise<{ order: Order; auction: AuctionSession }> {
  const { auctionId, buyer, shippingInput, paymentMethod, selectedFrame, broadcast } = params;

  return withAuctionLock(auctionId, async () => {
    const db = loadDb();
    const auction = db.auctions.find((a) => a.id === auctionId);
    if (!auction) throw new Error('Auction session not found.');
    if (auction.status !== 'active') throw new Error('Auction session is no longer active.');
    if (!auction.buyItNowEnabled || !auction.buyItNowPrice) {
      throw new Error('Buy It Now is not enabled for this auction.');
    }

    const artwork = db.artworks.find((w) => w.id === auction.artworkId);
    if (!artwork) throw new Error('Artwork data not found.');

    const binPrice = auction.buyItNowPrice;
    let depositApplied = 0;
    for (const dep of db.deposits) {
      if (dep.auctionId === auction.id && dep.status === 'held') {
        if (dep.userId === buyer.id) {
          dep.status = 'applied';
          dep.updatedAt = new Date().toISOString();
          depositApplied += dep.amount;
        } else {
          dep.status = 'refunded';
          dep.updatedAt = new Date().toISOString();
          createNotification(
            db,
            {
              userId: dep.userId,
              type: 'deposit',
              title: 'Deposit Refunded (Buy It Now)',
              message: `Artwork "${artwork.title}" was acquired via Buy It Now. Your deposit of IDR ${dep.amount.toLocaleString('en-US')} has been refunded.`,
              artworkId: artwork.id,
              auctionId: auction.id,
            },
            broadcast
          );
        }
      }
    }

    const framePrice = selectedFrame ? Math.max(0, Math.round(selectedFrame.priceIdr)) : 0;
    const quote = calculateShippingQuote(artwork, db.settings, {
      method: shippingInput.method,
      destinationCity: shippingInput.destinationCity,
      woodenCrateSelected: shippingInput.woodenCrateSelected,
      insuranceSelected: shippingInput.insuranceSelected,
      declaredValue: binPrice + framePrice,
    });

    const order: Order = {
      id: `ord-${crypto.randomBytes(4).toString('hex')}`,
      orderCode: `SG-BIN-${new Date().getFullYear()}-${String(db.orders.length + 101)}`,
      type: 'direct_buy',
      artworkId: artwork.id,
      artworkTitle: artwork.title,
      artworkImage: artwork.images[0] || '/gallery/featured.jpeg',
      auctionId: auction.id,
      buyerId: buyer.id,
      buyerName: buyer.name,
      buyerEmail: buyer.email,
      buyerPhone: buyer.phone || '-',
      itemPrice: binPrice,
      selectedFrame: selectedFrame ? { ...selectedFrame, priceIdr: framePrice } : undefined,
      framePrice: framePrice > 0 ? framePrice : 0,
      depositApplied,
      shippingMethod: shippingInput.method,
      shippingDetails: {
        destinationCity: quote.destinationCity,
        address:
          shippingInput.method === 'self_pickup'
            ? db.settings.pickupAddress
            : shippingInput.address,
        volumetricWeightKg: quote.volumetricWeightKg,
        actualWeightKg: quote.actualWeightKg,
        chargeableWeightKg: quote.chargeableWeightKg,
        baseShippingCost: quote.baseShippingCost,
        woodenCrateSelected: quote.woodenCrateSelected,
        woodenCrateCost: quote.woodenCrateCost,
        insuranceSelected: quote.insuranceSelected,
        insuranceCost: quote.insuranceCost,
        pickupDate: shippingInput.pickupDate,
        pickupSlot: shippingInput.pickupSlot,
      },
      totalAmount: Math.max(0, binPrice + framePrice - depositApplied + quote.totalShippingCost),
      paymentStatus: 'pending',
      fulfillmentStatus: 'awaiting_payment',
      paymentMethod: paymentMethod || 'va_bca',
      paymentGatewayRef: `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      paymentExpiresAt: new Date(Date.now() + PAYMENT_EXPIRY_MS).toISOString(),
      stockReserved: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.orders.unshift(order);
    auction.status = 'settled';
    auction.endTime = new Date().toISOString();
    auction.currentBid = binPrice;
    auction.highestBidderId = buyer.id;
    auction.highestBidderAlias = buyer.name;
    auction.winnerOrderId = order.id;

    reserveOneArtworkUnit(artwork, new Date().toISOString());

    createNotification(
      db,
      {
        userId: buyer.id,
        type: 'order',
        title: 'Buy It Now Secured',
        message: `Artwork "${artwork.title}" has been secured under order code ${order.orderCode}.`,
        artworkId: artwork.id,
        auctionId: auction.id,
        orderId: order.id,
      },
      broadcast
    );

    addAuditLog(db, {
      actorId: buyer.id,
      actorName: buyer.name,
      actorRole: 'buyer',
      action: 'BUY_IT_NOW',
      targetType: 'auction',
      targetId: auction.id,
      details: `Buy It Now IDR ${binPrice.toLocaleString('en-US')} (${order.orderCode})`,
    });

    await saveDb();
    broadcast('auction:updated', { auction, artwork, order, serverTime: Date.now() });
    return { order, auction };
  });
}

export function expireUnpaidOrdersAndRentals(
  db: GalleryDatabase,
  broadcast: SseBroadcaster,
  now = Date.now()
): boolean {
  const nowIso = new Date(now).toISOString();
  let changed = false;

  // 1. Auto-expire unpaid orders with no transfer proof after 24 hours
  for (const order of db.orders) {
    if (order.paymentStatus !== 'pending') continue;
    if (order.proofUrl) continue;
    if ((order.amountPaidIdr || 0) > 0) continue;

    const deadlineMs = order.paymentExpiresAt
      ? Date.parse(order.paymentExpiresAt)
      : Date.parse(order.createdAt) + PAYMENT_EXPIRY_MS;
    if (!Number.isFinite(deadlineMs) || now < deadlineMs) continue;

    order.paymentStatus = 'failed';
    order.fulfillmentStatus = 'awaiting_payment';
    order.autoExpired = true;
    order.updatedAt = nowIso;
    changed = true;

    const artwork = db.artworks.find((a) => a.id === order.artworkId);
    const hasOtherActiveOrder = db.orders.some(
      (other) =>
        other.id !== order.id &&
        other.artworkId === order.artworkId &&
        (other.paymentStatus === 'paid' ||
          other.paymentStatus === 'dp_paid' ||
          other.paymentStatus === 'pending')
    );
    let releasedArtwork = false;
    if (artwork) {
      if (order.stockReserved === true) {
        releaseOneArtworkUnit(artwork, nowIso);
        order.stockReserved = false;
        releasedArtwork = true;
      } else if (artwork.status === 'sold' && !hasOtherActiveOrder) {
        releaseOneArtworkUnit(artwork, nowIso);
        releasedArtwork = true;
      }
    }

    createNotification(
      db,
      {
        userId: order.buyerId,
        type: 'order',
        title: `Order Expired — ${order.orderCode}`,
        message: `Unpaid order for "${order.artworkTitle}" expired after ${PAYMENT_EXPIRY_HOURS} hours without a transfer proof.${
          releasedArtwork ? ' The artwork is now available again.' : ''
        }`,
        artworkId: order.artworkId,
        orderId: order.id,
      },
      broadcast
    );

    addAuditLog(db, {
      actorId: 'system',
      actorName: 'Auto-Expiry Scheduler',
      actorRole: 'system',
      action: 'AUTO_EXPIRE_ORDER',
      targetType: 'order',
      targetId: order.id,
      details: `Order ${order.orderCode} auto-expired after ${PAYMENT_EXPIRY_HOURS}h unpaid without transfer proof.${
        releasedArtwork ? ` Released "${order.artworkTitle}" back to available.` : ''
      }${order.depositApplied > 0 ? ' Review held bid bond deposit manually.' : ''}`,
    });

    broadcast('artwork:updated', { artworkId: order.artworkId, orderId: order.id });
  }

  // 2. Auto-expire unpaid rental bookings with no transfer proof after 24 hours
  if (Array.isArray(db.rentals)) {
    for (const rental of db.rentals) {
      if (!RENTAL_UNPAID_EXPIRABLE_STATUSES.has(rental.status)) continue;
      if (rental.paymentStatus !== 'unpaid') continue;
      if (rental.proofUrl) continue;
      if ((rental.amountPaidIdr || 0) > 0) continue;

      const deadlineMs = rental.paymentExpiresAt
        ? Date.parse(rental.paymentExpiresAt)
        : Date.parse(rental.createdAt) + PAYMENT_EXPIRY_MS;
      if (!Number.isFinite(deadlineMs) || now < deadlineMs) continue;

      rental.status = 'cancelled';
      rental.autoExpired = true;
      const expiryNote = `Auto-expired after ${PAYMENT_EXPIRY_HOURS} hours without transfer proof.`;
      rental.adminNotes = rental.adminNotes ? `${rental.adminNotes}\n${expiryNote}` : expiryNote;
      rental.updatedAt = nowIso;
      changed = true;

      createNotification(
        db,
        {
          userId: rental.renterId,
          type: 'order',
          title: `Rental Expired — ${rental.rentalCode}`,
          message: `Unpaid rental booking for "${rental.artworkTitle}" (${rental.startDate} to ${rental.endDate}) expired after ${PAYMENT_EXPIRY_HOURS} hours. Those dates are now open again.`,
          artworkId: rental.artworkId,
        },
        broadcast
      );

      addAuditLog(db, {
        actorId: 'system',
        actorName: 'Auto-Expiry Scheduler',
        actorRole: 'system',
        action: 'AUTO_EXPIRE_RENTAL',
        targetType: 'rental',
        targetId: rental.id,
        details: `Rental ${rental.rentalCode} auto-expired after ${PAYMENT_EXPIRY_HOURS}h unpaid; dates ${rental.startDate}–${rental.endDate} reopened.`,
      });

      broadcast('artwork:updated', { artworkId: rental.artworkId, rentalId: rental.id });
    }
  }

  return changed;
}

let schedulerStarted = false;
let lastExpirySweepMs = 0;

export function startAuctionScheduler(broadcast: SseBroadcaster): void {
  if (schedulerStarted) return;
  schedulerStarted = true;

  // Run one sweep immediately on server start to clear already-stale unpaid records
  const bootDb = loadDb();
  if (expireUnpaidOrdersAndRentals(bootDb, broadcast, Date.now())) {
    void saveDb();
  }
  lastExpirySweepMs = Date.now();

  setInterval(async () => {
    const db = loadDb();
    const now = Date.now();
    let changed = false;

    for (const auction of db.auctions) {
      const startMs = Date.parse(auction.startTime);
      const endMs = Date.parse(auction.endTime);

      // 1. Auto-start scheduled auctions
      if (auction.status === 'scheduled' && now >= startMs && now < endMs) {
        auction.status = 'active';
        const artwork = db.artworks.find((w) => w.id === auction.artworkId);
        if (artwork) {
          artwork.status = 'in_auction';
          artwork.updatedAt = new Date().toISOString();
        }
        changed = true;
        createNotification(
          db,
          {
            userId: 'all',
            type: 'system',
            title: 'New Auction Session Started',
            message: `Auction session "${auction.title}" is now open for bidding.`,
            artworkId: auction.artworkId,
            auctionId: auction.id,
          },
          broadcast
        );
        broadcast('auction:updated', { auction, artwork, serverTime: now });
      }

      // 2. Ending-soon reminder (< 5 min remaining)
      if (
        auction.status === 'active' &&
        !auction.endingSoonNotified &&
        endMs - now > 0 &&
        endMs - now <= 5 * 60 * 1000
      ) {
        auction.endingSoonNotified = true;
        changed = true;
        createNotification(
          db,
          {
            userId: 'all',
            type: 'ending_soon',
            title: 'Auction Ending Soon (< 5 Min)',
            message: `Place your final bids soon for "${auction.title}".`,
            artworkId: auction.artworkId,
            auctionId: auction.id,
          },
          broadcast
        );
      }

      // 3. Auto-close and settle expired active auctions
      if (auction.status === 'active' && now >= endMs) {
        await settleAuctionAtomic(auction.id, broadcast, 'expired');
      }
    }

    // 4. Auto-expire unpaid orders & rental bookings every 30s
    if (now - lastExpirySweepMs >= 30 * 1000) {
      lastExpirySweepMs = now;
      if (expireUnpaidOrdersAndRentals(db, broadcast, now)) {
        changed = true;
      }
    }

    if (changed) {
      await saveDb();
    }
  }, 1000);

  // Periodic server clock sync heartbeat every 10s
  setInterval(() => {
    broadcast('time_sync', { serverTime: Date.now() });
  }, 10000);
}
