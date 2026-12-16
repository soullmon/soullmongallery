import nodemailer from 'nodemailer';
import type { Order, SystemSettings } from '../shared/types';

export interface EmailSendResult {
  sent: boolean;
  reason?: string;
  messageId?: string;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoneyPair(amountIdr: number, settings: SystemSettings): string {
  const usdRate = settings.currencyRates?.USD || 16000;
  const usdVal = Math.round(amountIdr / usdRate);
  return `$${usdVal.toLocaleString('en-US')} USD (IDR ${Math.round(amountIdr).toLocaleString('en-US')})`;
}

function buildTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) return null;

  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE !== 'false' && port === 465;

  return nodemailer.createTransport({
    host,
    port: Number.isFinite(port) && port > 0 ? port : 465,
    secure,
    auth: { user, pass },
  });
}

async function sendGalleryMail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}): Promise<EmailSendResult> {
  if (!params.to || !params.to.includes('@')) {
    return { sent: false, reason: 'Invalid recipient email.' };
  }
  const transporter = buildTransporter();
  if (!transporter) {
    return { sent: false, reason: 'SMTP is not configured on the server.' };
  }

  const fromEmail =
    process.env.SMTP_FROM_EMAIL?.trim() || process.env.SMTP_USER?.trim() || 'order@soullmongallery.com';
  const fromName = process.env.SMTP_FROM_NAME?.trim() || 'soullmongallery';

  try {
    const info = await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: params.to,
      replyTo: params.replyTo || fromEmail,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'SMTP delivery failed.';
    return { sent: false, reason: msg };
  }
}

export async function sendOrderConfirmationEmail(
  orders: Order[],
  settings: SystemSettings
): Promise<EmailSendResult> {
  if (orders.length === 0) return { sent: false, reason: 'No orders provided.' };
  const primary = orders[0];
  const orderEmail = settings.orderEmail || 'order@soullmongallery.com';
  const studioEmail = settings.studioEmail || 'studio@soullmongallery.com';
  const domain = settings.galleryDomain || 'soullmongallery.com';
  const totalIdr = orders.reduce((sum, o) => sum + o.totalAmount, 0);
  const isPaid = primary.paymentStatus === 'paid';

  const itemsHtml = orders
    .map(
      (o) =>
        `<tr>
          <td style="padding:8px 0;border-bottom:1px solid #e7e5e4;">
            <strong>${escapeHtml(o.artworkTitle)}</strong><br/>
            <span style="color:#78716c;font-size:12px;">Order ${escapeHtml(o.orderCode)}</span>
          </td>
          <td style="padding:8px 0;border-bottom:1px solid #e7e5e4;text-align:right;">
            ${escapeHtml(formatMoneyPair(o.totalAmount, settings))}
          </td>
        </tr>`
    )
    .join('');

  const subject = isPaid
    ? `Acquisition Confirmed — ${orders.map((o) => o.orderCode).join(', ')} | soullmongallery`
    : `Order Invoice Awaiting Payment — ${orders.map((o) => o.orderCode).join(', ')} | soullmongallery`;

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1c1917;line-height:1.6;">
      <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#78716c;">soullmongallery · ${escapeHtml(domain)}</p>
      <h2 style="margin:4px 0 12px;">${isPaid ? 'Artwork Acquisition Confirmed' : 'Order Received — Awaiting Payment'}</h2>
      <p>Dear ${escapeHtml(primary.buyerName)},</p>
      <p>${
        isPaid
          ? 'Thank you for your acquisition. Your payment has been verified and our team has begun preparing your piece and Certificate of Authenticity.'
          : 'Your acquisition order has been registered and is awaiting payment verification.'
      }</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        ${itemsHtml}
        <tr>
          <td style="padding:10px 0;"><strong>Total</strong></td>
          <td style="padding:10px 0;text-align:right;"><strong>${escapeHtml(formatMoneyPair(totalIdr, settings))}</strong></td>
        </tr>
      </table>
      <p style="font-size:13px;color:#57534e;">
        <strong>Gateway Reference:</strong> ${escapeHtml(primary.paymentGatewayRef)}<br/>
        <strong>Logistics:</strong> ${escapeHtml(
          primary.shippingMethod === 'self_pickup'
            ? `Studio Self-Pickup (${primary.shippingDetails.pickupDate || 'Flexible'} · ${primary.shippingDetails.pickupSlot || ''})`
            : `Art Freight — ${primary.shippingDetails.destinationCity}`
        )}
      </p>
      <p style="font-size:12px;color:#78716c;margin-top:24px;border-top:1px solid #e7e5e4;padding-top:12px;">
        Orders & shipping inquiries: <a href="mailto:${escapeHtml(orderEmail)}">${escapeHtml(orderEmail)}</a><br/>
        Client services & partnerships: <a href="mailto:${escapeHtml(studioEmail)}">${escapeHtml(studioEmail)}</a>
      </p>
    </div>
  `;

  const text = `${subject}\n\nDear ${primary.buyerName},\nTotal: ${formatMoneyPair(totalIdr, settings)}\nRef: ${primary.paymentGatewayRef}\nOrders support: ${orderEmail}`;

  return sendGalleryMail({
    to: primary.buyerEmail,
    subject,
    html,
    text,
    replyTo: orderEmail,
  });
}

export async function sendOrderPaymentInstructionEmail(params: {
  order: Order;
  subject?: string;
  message: string;
  settings: SystemSettings;
}): Promise<EmailSendResult> {
  const { order, settings } = params;
  const orderEmail = settings.orderEmail || 'order@soullmongallery.com';
  const domain = settings.galleryDomain || 'soullmongallery.com';
  const subject =
    params.subject ||
    `Payment Instructions — ${order.orderCode} | soullmongallery`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1c1917;line-height:1.6;">
      <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#78716c;">soullmongallery · ${escapeHtml(domain)}</p>
      <h2 style="margin:4px 0 12px;">Payment Instructions</h2>
      <p>Dear ${escapeHtml(order.buyerName)},</p>
      <div style="background:#fbf9f5;border:1px solid #e7e5e4;padding:14px;margin:16px 0;white-space:pre-wrap;">
        ${escapeHtml(params.message)}
      </div>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tr><td style="padding:8px 0;border-bottom:1px solid #e7e5e4;">Invoice / Order</td><td style="padding:8px 0;border-bottom:1px solid #e7e5e4;text-align:right;"><strong>${escapeHtml(order.orderCode)}</strong></td></tr>
        <tr><td style="padding:8px 0;border-bottom:1px solid #e7e5e4;">Amount Due</td><td style="padding:8px 0;border-bottom:1px solid #e7e5e4;text-align:right;"><strong>${escapeHtml(formatMoneyPair(order.totalAmount, settings))}</strong></td></tr>
        <tr><td style="padding:8px 0;">Payment Status</td><td style="padding:8px 0;text-align:right;"><strong>NOT PAID</strong></td></tr>
      </table>
      <p style="font-size:12px;color:#78716c;margin-top:24px;border-top:1px solid #e7e5e4;padding-top:12px;">
        Please include <strong>${escapeHtml(order.orderCode)}</strong> and <strong>${escapeHtml(order.paymentGatewayRef)}</strong> in every payment confirmation.<br/>
        Orders & shipping: <a href="mailto:${escapeHtml(orderEmail)}">${escapeHtml(orderEmail)}</a>
      </p>
    </div>
  `;
  const text = `${subject}\n\nDear ${order.buyerName},\n\n${params.message}\n\nInvoice: ${order.orderCode}\nAmount Due: ${formatMoneyPair(order.totalAmount, settings)}\nReference: ${order.paymentGatewayRef}\nStatus: NOT PAID\nOrders Support: ${orderEmail}`;
  return sendGalleryMail({
    to: order.buyerEmail,
    subject,
    html,
    text,
    replyTo: orderEmail,
  });
}

export async function sendShippingTrackingEmail(
  order: Order,
  settings: SystemSettings
): Promise<EmailSendResult> {
  const orderEmail = settings.orderEmail || 'order@soullmongallery.com';
  const subject = `Shipment & Fulfillment Update — ${order.orderCode} | soullmongallery`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1c1917;line-height:1.6;">
      <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#78716c;">soullmongallery</p>
      <h2 style="margin:4px 0 12px;">Order Fulfillment Update</h2>
      <p>Dear ${escapeHtml(order.buyerName)},</p>
      <p>Your acquisition <strong>${escapeHtml(order.artworkTitle)}</strong> (${escapeHtml(order.orderCode)}) has been updated:</p>
      <p style="background:#fbf9f5;border:1px solid #e7e5e4;padding:12px;">
        <strong>Status:</strong> ${escapeHtml(order.fulfillmentStatus)}<br/>
        ${order.trackingNumber ? `<strong>Tracking Number:</strong> ${escapeHtml(order.trackingNumber)}<br/>` : ''}
        <strong>Destination:</strong> ${escapeHtml(order.shippingDetails.address)}
      </p>
      <p style="font-size:12px;color:#78716c;">Questions? Reply to <a href="mailto:${escapeHtml(orderEmail)}">${escapeHtml(orderEmail)}</a>.</p>
    </div>
  `;
  const text = `${subject}\nStatus: ${order.fulfillmentStatus}\nTracking: ${order.trackingNumber || '-'}\nContact: ${orderEmail}`;
  return sendGalleryMail({ to: order.buyerEmail, subject, html, text, replyTo: orderEmail });
}

export async function sendAuctionWonEmail(
  order: Order,
  settings: SystemSettings
): Promise<EmailSendResult> {
  const orderEmail = settings.orderEmail || 'order@soullmongallery.com';
  const domain = settings.galleryDomain || 'soullmongallery.com';
  const subject = `You Won the Auction: ${order.artworkTitle} (${order.orderCode}) | soullmongallery`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1c1917;line-height:1.6;">
      <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#78716c;">soullmongallery · ${escapeHtml(domain)}</p>
      <h2 style="margin:4px 0 12px;">Congratulations — Auction Lot Won</h2>
      <p>Dear ${escapeHtml(order.buyerName)},</p>
      <p>You placed the winning bid for <strong>${escapeHtml(order.artworkTitle)}</strong> (${escapeHtml(order.orderCode)}).</p>
      <p>Amount due (after any applied deposit): <strong>${escapeHtml(formatMoneyPair(order.totalAmount, settings))}</strong></p>
      <p>Please sign in to your collector portal on <a href="https://${escapeHtml(domain)}">${escapeHtml(domain)}</a> to choose crating & shipping and complete settlement within 48 hours.</p>
      <p style="font-size:12px;color:#78716c;">Order desk: <a href="mailto:${escapeHtml(orderEmail)}">${escapeHtml(orderEmail)}</a></p>
    </div>
  `;
  const text = `${subject}\nAmount due: ${formatMoneyPair(order.totalAmount, settings)}\nComplete settlement at https://${domain}\nContact: ${orderEmail}`;
  return sendGalleryMail({ to: order.buyerEmail, subject, html, text, replyTo: orderEmail });
}

export async function sendRegistrationOtpEmail(params: {
  to: string;
  name: string;
  code: string;
  settings: SystemSettings;
}): Promise<EmailSendResult> {
  const orderEmail = params.settings.orderEmail || 'order@soullmongallery.com';
  const domain = params.settings.galleryDomain || 'soullmongallery.com';
  const subject = `${params.code} — Verification Code for ${domain}`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1c1917;line-height:1.6;">
      <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#78716c;">soullmongallery · ${escapeHtml(domain)}</p>
      <h2 style="margin:4px 0 12px;">Verify Your Collector Email</h2>
      <p>Hello ${escapeHtml(params.name)},</p>
      <p>Use the verification code below to activate your collector account on <strong>${escapeHtml(domain)}</strong>. This code expires in 10 minutes.</p>
      <div style="margin:20px 0;padding:16px;background:#fbf9f5;border:1px solid #d6d3d1;text-align:center;">
        <span style="font-size:28px;font-weight:700;letter-spacing:6px;color:#1e3a8a;">${escapeHtml(params.code)}</span>
      </div>
      <p style="font-size:12px;color:#57534e;">If you did not request this account, please ignore this email.</p>
      <p style="font-size:12px;color:#78716c;margin-top:20px;border-top:1px solid #e7e5e4;padding-top:12px;">
        Gallery support: <a href="mailto:${escapeHtml(orderEmail)}">${escapeHtml(orderEmail)}</a>
      </p>
    </div>
  `;
  const text = `Your soullmongallery verification code is: ${params.code}\nThis code expires in 10 minutes.\nSupport: ${orderEmail}`;
  return sendGalleryMail({
    to: params.to,
    subject,
    html,
    text,
    replyTo: orderEmail,
  });
}

export async function sendTestEmail(
  recipientEmail: string,
  settings: SystemSettings
): Promise<EmailSendResult> {
  const orderEmail = settings.orderEmail || 'order@soullmongallery.com';
  const domain = settings.galleryDomain || 'soullmongallery.com';
  const subject = `SMTP Verification — ${domain}`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:540px;margin:0 auto;color:#1c1917;">
      <h3>soullmongallery Email System Active</h3>
      <p>This test email confirms your SMTP integration for <strong>${escapeHtml(domain)}</strong> is working properly.</p>
      <p style="font-size:12px;color:#78716c;">Sender / Reply-To: ${escapeHtml(orderEmail)}</p>
    </div>
  `;
  return sendGalleryMail({
    to: recipientEmail,
    subject,
    html,
    text: `soullmongallery SMTP verification succeeded for ${domain}.`,
    replyTo: orderEmail,
  });
}

export async function sendCustomAccountEmail(params: {
  recipientEmail: string;
  subject: string;
  message: string;
  settings: SystemSettings;
}): Promise<EmailSendResult> {
  const orderEmail = params.settings.orderEmail || 'order@soullmongallery.com';
  const domain = params.settings.galleryDomain || 'soullmongallery.com';
  const cleanMessage = String(params.message || '').trim();
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1c1917;">
      <p style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#78716c;">soullmongallery · ${escapeHtml(domain)}</p>
      <h2 style="margin-bottom:16px;">${escapeHtml(params.subject)}</h2>
      <div style="line-height:1.7;white-space:pre-wrap;">${escapeHtml(cleanMessage)}</div>
      <p style="margin-top:24px;font-size:12px;color:#78716c;">Reply to: ${escapeHtml(orderEmail)}</p>
    </div>
  `;
  return sendGalleryMail({
    to: params.recipientEmail,
    subject: params.subject,
    html,
    text: `${params.subject}\n\n${cleanMessage}`,
    replyTo: orderEmail,
  });
}
