import crypto from 'crypto';
import type { Order, SupportedCurrency, SystemSettings } from '../shared/types';

export interface PaymentCapabilities {
  stripeConfigured: boolean;
  midtransConfigured: boolean;
  smtpConfigured: boolean;
  liveGatewayAvailable: boolean;
}

export function getPaymentCapabilities(): PaymentCapabilities {
  const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  const midtransConfigured = Boolean(process.env.MIDTRANS_SERVER_KEY?.trim());
  const smtpConfigured = Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
  return {
    stripeConfigured,
    midtransConfigured,
    smtpConfigured,
    liveGatewayAvailable: stripeConfigured || midtransConfigured,
  };
}

export function resolvePublicAppUrl(reqOrigin?: string): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  if (reqOrigin && /^https?:\/\//i.test(reqOrigin)) return reqOrigin.replace(/\/+$/, '');
  return 'https://soullmongallery.com';
}

export function convertIdrToStripeCents(
  amountIdr: number,
  currency: SupportedCurrency,
  settings: SystemSettings
): { stripeCurrency: string; unitAmount: number } {
  const rates = settings.currencyRates || {
    USD: 16000,
    IDR: 1,
    SGD: 11900,
    EUR: 17400,
    GBP: 20400,
  };
  const targetCurrency: SupportedCurrency = currency === 'IDR' ? 'USD' : currency;
  const rate = rates[targetCurrency] || 16000;
  const converted = Math.max(0.5, amountIdr / rate);
  return {
    stripeCurrency: targetCurrency.toLowerCase(),
    unitAmount: Math.round(converted * 100),
  };
}

export async function createStripeCheckoutSession(params: {
  orders: Order[];
  currency: SupportedCurrency;
  settings: SystemSettings;
  appUrl: string;
  paymentGatewayRef: string;
  customerEmail: string;
}): Promise<{ sessionId: string; url: string }> {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error('Stripe is not configured on the server.');
  }

  const totalIdr = params.orders.reduce((sum, o) => sum + o.totalAmount, 0);
  const { stripeCurrency, unitAmount } = convertIdrToStripeCents(
    totalIdr,
    params.currency,
    params.settings
  );

  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set(
    'success_url',
    `${params.appUrl}/?payment=success&ref=${encodeURIComponent(params.paymentGatewayRef)}`
  );
  form.set(
    'cancel_url',
    `${params.appUrl}/?payment=cancelled&ref=${encodeURIComponent(params.paymentGatewayRef)}`
  );
  if (params.customerEmail && params.customerEmail.includes('@')) {
    form.set('customer_email', params.customerEmail);
  }
  form.set('line_items[0][quantity]', '1');
  form.set('line_items[0][price_data][currency]', stripeCurrency);
  form.set('line_items[0][price_data][unit_amount]', String(unitAmount));
  form.set(
    'line_items[0][price_data][product_data][name]',
    params.orders.length > 1
      ? `soullmongallery Acquisition (${params.orders.length} works)`
      : `soullmongallery — ${params.orders[0]?.artworkTitle || 'Artwork Acquisition'}`
  );
  form.set(
    'line_items[0][price_data][product_data][description]',
    `Order Ref: ${params.orders.map((o) => o.orderCode).join(', ')}`
  );
  form.set('metadata[paymentGatewayRef]', params.paymentGatewayRef);
  form.set('metadata[orderIds]', params.orders.map((o) => o.id).join(','));

  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
  });

  const payload = (await response.json()) as {
    id?: string;
    url?: string;
    error?: { message?: string };
  };
  if (!response.ok || !payload.id || !payload.url) {
    throw new Error(payload.error?.message || 'Failed to create Stripe Checkout session.');
  }

  return { sessionId: payload.id, url: payload.url };
}

export function verifyStripeWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const parts = signatureHeader.split(',').map((p) => p.trim());
  let timestamp = '';
  const signatures: string[] = [];

  for (const part of parts) {
    const [k, v] = part.split('=');
    if (k === 't' && v) timestamp = v;
    if (k === 'v1' && v) signatures.push(v);
  }
  if (!timestamp || signatures.length === 0) return false;

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return false;
  }

  const rawText = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const signedPayload = `${timestamp}.${rawText}`;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(signedPayload, 'utf8')
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');

  return signatures.some((sig) => {
    const sigBuf = Buffer.from(sig, 'utf8');
    return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
  });
}

export async function createMidtransSnapTransaction(params: {
  orders: Order[];
  appUrl: string;
  paymentGatewayRef: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
}): Promise<{ token: string; redirectUrl: string }> {
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  if (!serverKey) {
    throw new Error('Midtrans is not configured on the server.');
  }

  const isProd = process.env.MIDTRANS_IS_PRODUCTION === 'true';
  const endpoint = isProd
    ? 'https://app.midtrans.com/snap/v1/transactions'
    : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

  const grossAmount = Math.max(
    1000,
    Math.round(params.orders.reduce((sum, o) => sum + o.totalAmount, 0))
  );

  const authHeader = Buffer.from(`${serverKey}:`).toString('base64');
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: params.paymentGatewayRef,
        gross_amount: grossAmount,
      },
      item_details: params.orders.map((o) => ({
        id: o.artworkId,
        price: Math.max(1000, Math.round(o.totalAmount)),
        quantity: 1,
        name: o.artworkTitle.slice(0, 50),
      })),
      customer_details: {
        first_name: params.customerName.slice(0, 50),
        email: params.customerEmail,
        phone: params.customerPhone,
      },
      callbacks: {
        finish: `${params.appUrl}/?payment=success&ref=${encodeURIComponent(params.paymentGatewayRef)}`,
      },
    }),
  });

  const payload = (await response.json()) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
  };
  if (!response.ok || !payload.token || !payload.redirect_url) {
    throw new Error(payload.error_messages?.[0] || 'Failed to create Midtrans Snap transaction.');
  }

  return { token: payload.token, redirectUrl: payload.redirect_url };
}

export function verifyMidtransSignature(params: {
  orderId: string;
  statusCode: string;
  grossAmount: string;
  signatureKey: string;
  serverKey: string;
}): boolean {
  if (!params.orderId || !params.signatureKey || !params.serverKey) return false;
  const expected = crypto
    .createHash('sha512')
    .update(`${params.orderId}${params.statusCode}${params.grossAmount}${params.serverKey}`)
    .digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(params.signatureKey.toLowerCase(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
