import React, { useEffect, useState } from 'react';
import {
  X,
  Truck,
  MapPin,
  ShieldCheck,
  Package,
  Printer,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Clock,
  Check,
  Copy,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import { getFrameOptions } from '../assets';
import { useCurrency } from '../currency';
import type {
  Artwork,
  AuthSessionUser,
  Order,
  PaymentCapabilities,
  RentalPaymentStage,
  RentalShippingMode,
  ShippingMethod,
  ShippingQuote,
  SystemSettings,
} from '../../shared/types';
import { ArtworkImage } from './ArtworkImage';

async function downloadInvoicePdf(params: {
  orders: Order[];
  grandTotal: number;
  formatPrice: (amountIdr: number) => string;
  orderEmail: string;
}) {
  const { jsPDF } = await import('jspdf');
  const { orders, grandTotal, formatPrice, orderEmail } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const primary = orders[0];
  if (!primary) return;

  doc.setProperties({
    title: `Invoice ${orders.map((order) => order.orderCode).join(', ')}`,
    subject: 'soullmongallery acquisition invoice',
    author: 'soullmongallery',
  });

  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.text('SOULLMONGALLERY', 20, 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('INVOICE / TAGIHAN PEMBELIAN', 20, 29);

  doc.setDrawColor(180);
  doc.line(20, 34, 190, 34);
  doc.setFontSize(10);
  doc.text(`Invoice: ${orders.map((order) => order.orderCode).join(', ')}`, 20, 43);
  doc.text(`Date: ${new Date(primary.createdAt).toLocaleDateString('id-ID')}`, 20, 49);
  doc.text(`Reference: ${primary.paymentGatewayRef}`, 20, 55);

  doc.setFont('helvetica', 'bold');
  doc.text('BILL TO', 20, 67);
  doc.setFont('helvetica', 'normal');
  doc.text(primary.buyerName, 20, 73);
  doc.text(primary.buyerEmail, 20, 79);
  doc.text(primary.buyerPhone || '-', 20, 85);

  let y = 97;
  doc.setFillColor(245, 245, 244);
  doc.rect(20, y - 6, 170, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Artwork', 22, y);
  doc.text('Amount', 188, y, { align: 'right' });
  y += 12;
  doc.setFont('helvetica', 'normal');

  orders.forEach((order) => {
    doc.text(order.artworkTitle.slice(0, 48), 22, y);
    doc.text(formatPrice(order.itemPrice), 188, y, { align: 'right' });
    y += 6;
    if (order.selectedFrame && (order.framePrice || 0) > 0) {
      doc.setFontSize(9);
      doc.text(`+ Frame: ${order.selectedFrame.name}`.slice(0, 56), 24, y);
      doc.text(formatPrice(order.framePrice || 0), 188, y, { align: 'right' });
      y += 5;
      doc.setFontSize(10);
    }
    doc.setFontSize(8);
    doc.setTextColor(100);
    doc.text(
      order.selectedFrame ? `${order.orderCode} · ${order.selectedFrame.name}` : order.orderCode,
      22,
      y
    );
    doc.setTextColor(28);
    doc.setFontSize(10);
    y += 8;
  });

  const shipping = primary.shippingDetails;
  doc.line(20, y, 190, y);
  y += 8;
  doc.text(
    primary.shippingMethod === 'self_pickup'
      ? 'Self-Pickup'
      : `Shipping - ${shipping.destinationCity}`,
    22,
    y
  );
  doc.text(formatPrice(shipping.baseShippingCost), 188, y, { align: 'right' });
  y += 7;
  doc.text('Wooden Crate', 22, y);
  doc.text(formatPrice(shipping.woodenCrateCost), 188, y, { align: 'right' });
  y += 7;
  doc.text('Transit Insurance', 22, y);
  doc.text(formatPrice(shipping.insuranceCost), 188, y, { align: 'right' });
  y += 12;

  doc.setFillColor(28, 25, 23);
  doc.rect(20, y - 7, 170, 14, 'F');
  doc.setTextColor(255);
  doc.setFont('helvetica', 'bold');
  doc.text(primary.paymentStatus === 'paid' ? 'TOTAL PAID' : 'TOTAL AMOUNT DUE', 22, y + 2);
  doc.text(formatPrice(grandTotal), 188, y + 2, { align: 'right' });
  doc.setTextColor(28);

  y += 21;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(primary.paymentStatus === 'paid' ? 'PAYMENT STATUS: PAID' : 'PAYMENT STATUS: NOT PAID', 20, y);
  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Payment or transfer questions: ${orderEmail}`, 20, y);
  y += 6;
  doc.text('Please include the invoice number in every payment confirmation.', 20, y);

  doc.save(`soullmongallery-invoice-${primary.orderCode}.pdf`);
}

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  artwork: Artwork | null;
  cartArtworks?: Artwork[];
  initialFrameOptionId?: string;
  initialFrameSelections?: Record<string, string>;
  mode: 'direct' | 'buy_now' | 'settle_order' | 'cart';
  auctionId?: string;
  buyNowPrice?: number;
  existingOrder?: Order | null;
  settings: SystemSettings;
  paymentCapabilities?: PaymentCapabilities;
  user: AuthSessionUser | null;
  onRequireAuth: () => void;
  onOpenPolicy?: (tab: 'terms' | 'privacy') => void;
  onCompleted: (order: Order, purchasedArtworkIds?: string[]) => void;
}

const CITIES = [
  'Jabodetabek (Greater Jakarta)',
  'Java (Bandung / Surabaya / Yogyakarta)',
  'Bali & Nusa Tenggara',
  'Sumatra & Kalimantan',
  'Sulawesi & Eastern Indonesia',
  'International (DHL / Art Freight)',
];

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  open,
  onClose,
  artwork,
  cartArtworks = [],
  initialFrameOptionId,
  initialFrameSelections,
  mode,
  auctionId,
  buyNowPrice,
  existingOrder,
  settings,
  paymentCapabilities,
  user,
  onRequireAuth,
  onOpenPolicy,
  onCompleted,
}) => {
  const { currency, formatPrice } = useCurrency();
  const configuredBank = settings.bankTransfer?.accountNumber ? settings.bankTransfer : null;
  const rawEnabledMethods = settings.paymentMethods.filter((method) => method.enabled);
  const hasWireInSettings = rawEnabledMethods.some((m) => m.id === 'wire_transfer');
  const checkoutPaymentMethods = hasWireInSettings
    ? rawEnabledMethods
    : [
        {
          id: 'wire_transfer',
          label: configuredBank
            ? `Manual Bank Transfer (${configuredBank.bankName})`
            : 'Manual Bank Transfer',
          enabled: true,
          instructions:
            configuredBank?.instructions ||
            'Transfer via bank and upload your payment proof for gallery verification.',
        },
        ...rawEnabledMethods,
      ];
  const [buyerName, setBuyerName] = useState(user?.name || '');
  const [buyerEmail, setBuyerEmail] = useState(user?.email || '');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('cargo_volumetric');
  const [shippingMode, setShippingMode] = useState<RentalShippingMode>('self_courier');
  const [paymentStage, setPaymentStage] = useState<RentalPaymentStage>('full');
  const [destinationCity, setDestinationCity] = useState('Jabodetabek (Greater Jakarta)');
  const [address, setAddress] = useState('');
  const [woodenCrateSelected, setWoodenCrateSelected] = useState(true);
  const [insuranceSelected, setInsuranceSelected] = useState(true);
  const [pickupDate, setPickupDate] = useState('2026-12-15');
  const [pickupSlot, setPickupSlot] = useState('10:00 - 13:00 WIB');
  const [paymentMethod, setPaymentMethod] = useState(
    configuredBank
      ? 'wire_transfer'
      : checkoutPaymentMethods[0]?.id || 'wire_transfer'
  );
  const [quote, setQuote] = useState<ShippingQuote | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [completedCartResult, setCompletedCartResult] = useState<{
    orders: Order[];
    grandTotal: number;
  } | null>(null);
  const [pendingGateway, setPendingGateway] = useState<{
    orders: Order[];
    grandTotal: number;
    gateway: 'stripe' | 'midtrans';
    url: string;
    refreshing: boolean;
    statusNotice: string;
  } | null>(null);
  const [pendingWire, setPendingWire] = useState<{
    orders: Order[];
    grandTotal: number;
    proofUrl?: string;
    uploading?: boolean;
    proofError?: string;
  } | null>(null);
  const [copiedBank, setCopiedBank] = useState(false);
  const [frameDrafts, setFrameDrafts] = useState<Record<string, string>>({});

  const activeItems: Artwork[] =
    mode === 'cart' ? cartArtworks : artwork ? [artwork] : [];

  const frameOptions = getFrameOptions(settings);
  const getSelectedFrameForItem = (item: Artwork) => {
    if (mode === 'settle_order' && existingOrder?.selectedFrame) {
      return existingOrder.selectedFrame;
    }
    if (item.previewSettings?.allowFrameSelection === false || frameOptions.length === 0) {
      return undefined;
    }
    const fid = frameDrafts[item.id];
    return fid ? frameOptions.find((f) => f.id === fid) : undefined;
  };

  useEffect(() => {
    if (!open) return;
    if (mode === 'cart') {
      setFrameDrafts({ ...(initialFrameSelections || {}) });
    } else if (mode === 'settle_order' && existingOrder?.artworkId) {
      setFrameDrafts(
        existingOrder.selectedFrame?.id
          ? { [existingOrder.artworkId]: existingOrder.selectedFrame.id }
          : {}
      );
    } else if (artwork) {
      setFrameDrafts(initialFrameOptionId ? { [artwork.id]: initialFrameOptionId } : {});
    }
  }, [open, mode, artwork?.id, initialFrameOptionId, initialFrameSelections, existingOrder?.id]);

  useEffect(() => {
    if (user) {
      setBuyerName((prev) => prev || user.name);
      setBuyerEmail((prev) => prev || user.email);
    }
  }, [user]);

  useEffect(() => {
    if (!open || activeItems.length === 0) return;
    setCompletedOrder(null);
    setCompletedCartResult(null);
    setPendingGateway(null);
    setPendingWire(null);
    setPaymentStage('full');
    setCopiedBank(false);
    setError('');
    const frameTotal =
      mode === 'settle_order'
        ? existingOrder?.framePrice || 0
        : activeItems.reduce(
            (sum, item) => sum + (getSelectedFrameForItem(item)?.priceIdr || 0),
            0
          );
    const declaredValue =
      (mode === 'cart'
        ? activeItems.reduce((sum, item) => sum + item.priceIdr, 0)
        : mode === 'buy_now' && buyNowPrice
          ? buyNowPrice
          : existingOrder
            ? existingOrder.itemPrice
            : activeItems[0].priceIdr) + frameTotal;

    api
      .calculateShipping({
        ...(mode === 'cart'
          ? { artworkIds: activeItems.map((a) => a.id) }
          : { artworkId: activeItems[0].id }),
        method: shippingMethod,
        destinationCity,
        woodenCrateSelected,
        insuranceSelected,
        declaredValue,
      })
      .then(setQuote)
      .catch(() => undefined);
  }, [
    open,
    artwork,
    cartArtworks,
    mode,
    buyNowPrice,
    existingOrder,
    shippingMethod,
    destinationCity,
    woodenCrateSelected,
    insuranceSelected,
    frameDrafts,
  ]);

  if (!open || activeItems.length === 0) return null;

  const primaryArtwork = activeItems[0];
  const itemPrice =
    mode === 'cart'
      ? activeItems.reduce((sum, item) => sum + item.priceIdr, 0)
      : mode === 'buy_now' && buyNowPrice
        ? buyNowPrice
        : existingOrder
          ? existingOrder.itemPrice
          : primaryArtwork.priceIdr;
  const totalFramePrice =
    mode === 'settle_order'
      ? existingOrder?.framePrice || 0
      : activeItems.reduce(
          (sum, item) => sum + (getSelectedFrameForItem(item)?.priceIdr || 0),
          0
        );
  const depositApplied = existingOrder?.depositApplied || 0;
  const shippingCost = quote?.totalShippingCost ?? 0;
  const grandTotal = Math.max(0, itemPrice + totalFramePrice - depositApplied + shippingCost);

  const isSelectedGatewayLive =
    paymentMethod === 'wire_transfer' ||
    (paymentMethod === 'stripe_card' && Boolean(paymentCapabilities?.stripeConfigured)) ||
    (['va_bca', 'qris', 'cc_escrow'].includes(paymentMethod) &&
      Boolean(paymentCapabilities?.midtransConfigured));

  const applyOrderOutcome = (
    orders: Order[],
    total: number,
    gateway?: 'stripe' | 'midtrans' | 'manual_wire' | 'simulation',
    paymentRedirectUrl?: string
  ) => {
    const purchasedIds = orders.map((o) => o.artworkId);
    if (paymentRedirectUrl && (gateway === 'stripe' || gateway === 'midtrans')) {
      setPendingGateway({
        orders,
        grandTotal: total,
        gateway,
        url: paymentRedirectUrl,
        refreshing: false,
        statusNotice: '',
      });
      onCompleted(orders[0], purchasedIds);
      return;
    }
    if (gateway === 'manual_wire' || orders[0]?.paymentStatus === 'pending') {
      setPendingWire({ orders, grandTotal: total });
      onCompleted(orders[0], purchasedIds);
      return;
    }
    if (orders.length > 1) {
      setCompletedCartResult({ orders, grandTotal: total });
    } else {
      setCompletedOrder(orders[0]);
    }
    onCompleted(orders[0], purchasedIds);
  };

  const handleRefreshGatewayStatus = async () => {
    if (!pendingGateway || pendingGateway.orders.length === 0) return;
    setPendingGateway((prev) => (prev ? { ...prev, refreshing: true, statusNotice: '' } : prev));
    try {
      const { order } = await api.getOrderStatus(pendingGateway.orders[0].id);
      if (order.paymentStatus === 'paid') {
        const updatedOrders = pendingGateway.orders.map((o, idx) =>
          idx === 0 ? order : { ...o, paymentStatus: 'paid' as const }
        );
        const total = pendingGateway.grandTotal;
        setPendingGateway(null);
        if (updatedOrders.length > 1) {
          setCompletedCartResult({ orders: updatedOrders, grandTotal: total });
        } else {
          setCompletedOrder(order);
        }
        onCompleted(
          order,
          updatedOrders.map((o) => o.artworkId)
        );
      } else {
        setPendingGateway((prev) =>
          prev
            ? {
                ...prev,
                refreshing: false,
                statusNotice:
                  'Payment is not settled yet. Please complete payment in the opened checkout tab, then click check again.',
              }
            : prev
        );
      }
    } catch (err) {
      setPendingGateway((prev) =>
        prev
          ? {
              ...prev,
              refreshing: false,
              statusNotice:
                err instanceof Error ? err.message : 'Unable to verify payment status.',
            }
          : prev
      );
    }
  };

  const handleConfirmAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const shippingPayload = {
        method: shippingMethod,
        destinationCity,
        address: shippingMethod === 'self_pickup' ? settings.pickupAddress : address,
        woodenCrateSelected,
        insuranceSelected,
        pickupDate: shippingMethod === 'self_pickup' ? pickupDate : undefined,
        pickupSlot: shippingMethod === 'self_pickup' ? pickupSlot : undefined,
      };

      const effectiveShippingMode: RentalShippingMode =
        shippingMethod === 'self_pickup' ? 'pickup' : shippingMode;
      const effectiveStage: RentalPaymentStage =
        paymentMethod === 'wire_transfer' ? paymentStage : 'full';

      if (mode === 'cart') {
        const res = await api.createCartOrders({
          artworkIds: activeItems.map((a) => a.id),
          frameSelections: frameDrafts,
          buyerName,
          buyerEmail,
          buyerPhone,
          paymentMethod,
          paymentStage: effectiveStage,
          shippingMode: effectiveShippingMode,
          currency,
          shipping: shippingPayload,
        });
        applyOrderOutcome(res.orders, res.grandTotal, res.gateway, res.paymentRedirectUrl);
      } else if (mode === 'settle_order' && existingOrder) {
        const res = await api.payOrder(existingOrder.id, {
          paymentMethod,
          paymentStage: effectiveStage,
          shippingMode: effectiveShippingMode,
          buyerPhone,
          currency,
          shipping: shippingPayload,
        });
        applyOrderOutcome(
          [res.order],
          res.order.totalAmount,
          res.gateway,
          res.paymentRedirectUrl
        );
      } else if (mode === 'buy_now' && auctionId) {
        const created = await api.buyItNow(auctionId, {
          buyerName,
          buyerEmail,
          buyerPhone,
          paymentMethod,
          frameOptionId: frameDrafts[primaryArtwork.id] || undefined,
          shipping: shippingPayload,
        });
        const paid = await api.payOrder(created.order.id, {
          paymentMethod,
          paymentStage: effectiveStage,
          shippingMode: effectiveShippingMode,
          currency,
        });
        applyOrderOutcome(
          [paid.order],
          paid.order.totalAmount,
          paid.gateway,
          paid.paymentRedirectUrl
        );
      } else {
        const created = await api.createDirectOrder({
          artworkId: primaryArtwork.id,
          buyerName,
          buyerEmail,
          buyerPhone,
          paymentMethod,
          frameOptionId: frameDrafts[primaryArtwork.id] || undefined,
          shipping: shippingPayload,
        });
        const paid = await api.payOrder(created.order.id, {
          paymentMethod,
          paymentStage: effectiveStage,
          shippingMode: effectiveShippingMode,
          currency,
        });
        applyOrderOutcome(
          [paid.order],
          paid.order.totalAmount,
          paid.gateway,
          paid.paymentRedirectUrl
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="checkout-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4">
      <div className="bg-white border border-stone-200 w-full max-w-4xl max-h-[94vh] overflow-y-auto relative shadow-2xl">
        <button
          onClick={onClose}
          aria-label="Close checkout"
          className="no-print absolute top-4 right-4 sm:top-5 sm:right-5 text-stone-500 hover:text-stone-900 p-1.5"
        >
          <X className="w-5 h-5" />
        </button>

        {pendingGateway ? (
          <div className="invoice-sheet p-5 sm:p-8 md:p-10 space-y-6">
            <div className="flex items-start gap-4 border-b border-stone-200 pb-6">
              <ExternalLink className="w-8 h-8 text-[#1E3A8A] shrink-0 mt-1" />
              <div>
                <p className="text-xs uppercase tracking-widest text-stone-500 tabular-nums">
                  {pendingGateway.gateway === 'stripe' ? 'Stripe Secure Checkout' : 'Midtrans Snap Payment'}{' '}
                  · {pendingGateway.orders.map((o) => o.orderCode).join(', ')}
                </p>
                <h2 className="font-serif-display uppercase text-3xl font-semibold text-stone-900 mt-1">
                  Complete Secure Payment
                </h2>
                <p className="text-sm text-stone-600 mt-1 tabular-nums">
                  Gateway Reference:{' '}
                  <span className="font-medium text-stone-900">
                    {pendingGateway.orders[0]?.paymentGatewayRef}
                  </span>
                </p>
              </div>
            </div>

            <div className="bg-[#FBF9F5] border border-stone-200 p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-stone-500">Total Amount Due</p>
                <p className="text-xs text-stone-600 mt-1">
                  {pendingGateway.orders.map((o) => o.artworkTitle).join(', ')}
                </p>
              </div>
              <span className="tabular-nums text-2xl font-semibold text-stone-900">
                {formatPrice(pendingGateway.grandTotal)}
              </span>
            </div>

            <p className="text-sm text-stone-600 leading-relaxed">
              Click below to open the encrypted{' '}
              {pendingGateway.gateway === 'stripe' ? 'Stripe' : 'Midtrans'} payment page in a new
              tab. Once finished, return here and check your confirmation status.
            </p>

            {pendingGateway.statusNotice && (
              <div className="bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                {pendingGateway.statusNotice}
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  downloadInvoicePdf({
                    orders: pendingGateway.orders,
                    grandTotal: pendingGateway.grandTotal,
                    formatPrice,
                    orderEmail: settings.orderEmail || 'order@soullmongallery.com',
                  })
                }
                className="inline-flex items-center gap-2 border border-stone-300 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-stone-800 hover:bg-stone-100"
              >
                <Printer className="w-4 h-4" />
                Download Invoice PDF
              </button>
              <a
                href={pendingGateway.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-[#1E3A8A] text-white px-6 py-3 text-xs font-semibold uppercase tracking-wider hover:bg-[#1C1917] transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Open {pendingGateway.gateway === 'stripe' ? 'Stripe' : 'Midtrans'} Checkout
              </a>
              <button
                type="button"
                disabled={pendingGateway.refreshing}
                onClick={handleRefreshGatewayStatus}
                className="inline-flex items-center gap-2 border border-stone-300 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-stone-800 hover:bg-stone-100 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-4 h-4 ${pendingGateway.refreshing ? 'animate-spin' : ''}`}
                />
                {pendingGateway.refreshing ? 'Checking...' : 'Check Payment Confirmation'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-3 text-xs font-medium text-stone-600 hover:text-stone-900"
              >
                Pay Later in Orders & COA
              </button>
            </div>
          </div>
        ) : pendingWire ? (
          <div className="invoice-sheet p-5 sm:p-8 md:p-10 space-y-6">
            <div className="flex items-start gap-4 border-b border-stone-200 pb-6">
              <Clock className="w-8 h-8 text-amber-700 shrink-0 mt-1" />
              <div>
                <p className="text-xs uppercase tracking-widest text-stone-500 tabular-nums">
                  Awaiting Bank Wire · {pendingWire.orders.map((o) => o.orderCode).join(', ')}
                </p>
                <h2 className="font-serif-display uppercase text-3xl font-semibold text-stone-900 mt-1">
                  Order Registered — Wire Transfer Pending
                </h2>
                <p className="text-sm text-stone-600 mt-1 tabular-nums">
                  Payment Reference:{' '}
                  <span className="font-medium text-stone-900">
                    {pendingWire.orders[0]?.paymentGatewayRef}
                  </span>
                </p>
              </div>
            </div>

            <div className="bg-[#FBF9F5] border border-stone-200 p-5 space-y-3 text-sm">
              <p className="text-xs uppercase tracking-widest text-stone-500">
                Manual Bank Transfer Account
              </p>
              {configuredBank ? (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-stone-200 p-3">
                  <div>
                    <p className="text-[11px] uppercase text-stone-500">{configuredBank.bankName}</p>
                    <p className="text-base font-bold text-stone-900 tabular-nums tracking-wide">
                      {configuredBank.accountNumber}
                    </p>
                    <p className="text-xs text-stone-600">a/n {configuredBank.accountHolder}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(configuredBank.accountNumber);
                        setCopiedBank(true);
                        setTimeout(() => setCopiedBank(false), 1800);
                      } catch {
                        // ignore clipboard restriction
                      }
                    }}
                    className="inline-flex items-center gap-1.5 border border-stone-300 px-3 py-1.5 text-xs font-medium hover:bg-stone-100"
                  >
                    {copiedBank ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy No.
                      </>
                    )}
                  </button>
                </div>
              ) : null}
              <p className="text-xs font-medium text-stone-900 whitespace-pre-line leading-relaxed">
                {configuredBank?.instructions ||
                  settings.paymentMethods.find((p) => p.id === 'wire_transfer')?.instructions ||
                  'Transfer to soullmongallery account and include your payment reference.'}
              </p>
              <p className="text-xs text-stone-600">
                Include reference{' '}
                <strong className="text-stone-900">
                  {pendingWire.orders[0]?.paymentGatewayRef}
                </strong>{' '}
                and upload proof below, or email{' '}
                <a
                  href={`mailto:${settings.orderEmail || 'order@soullmongallery.com'}`}
                  className="underline text-stone-900"
                >
                  {settings.orderEmail || 'order@soullmongallery.com'}
                </a>
                .
              </p>
            </div>

            <div className="no-print border border-stone-200 p-4 space-y-2.5 text-xs">
              <p className="font-semibold uppercase tracking-wider text-stone-800">
                Upload Transfer Proof (Optional Now)
              </p>
              {pendingWire.proofUrl ? (
                <div className="flex items-center gap-3">
                  <img
                    src={pendingWire.proofUrl}
                    alt="Uploaded transfer proof"
                    className="w-16 h-16 object-cover border border-stone-200"
                  />
                  <span className="font-medium text-emerald-800">
                    Proof uploaded — awaiting gallery verification.
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 border border-[#1C1917] bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer hover:bg-stone-100">
                    <Upload className="w-3.5 h-3.5" />
                    {pendingWire.uploading ? 'Uploading...' : 'Select Proof Image'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      disabled={pendingWire.uploading}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        const targetOrder = pendingWire.orders[0];
                        if (!file || !targetOrder) return;
                        setPendingWire((prev) =>
                          prev ? { ...prev, uploading: true, proofError: '' } : prev
                        );
                        try {
                          const dataUrl = await new Promise<string>((resolve, reject) => {
                            const reader = new FileReader();
                            reader.onload = () =>
                              typeof reader.result === 'string'
                                ? resolve(reader.result)
                                : reject(new Error('Failed to read file.'));
                            reader.onerror = () => reject(new Error('Failed to read file.'));
                            reader.readAsDataURL(file);
                          });
                          const res = await api.uploadOrderProof(targetOrder.id, {
                            fileName: file.name,
                            mimeType: file.type,
                            base64Data: dataUrl,
                          });
                          setPendingWire((prev) =>
                            prev ? { ...prev, uploading: false, proofUrl: res.proofUrl } : prev
                          );
                          onCompleted(res.order);
                        } catch (err) {
                          setPendingWire((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  uploading: false,
                                  proofError:
                                    err instanceof Error
                                      ? err.message
                                      : 'Failed to upload transfer proof.',
                                }
                              : prev
                          );
                        } finally {
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                  {configuredBank?.whatsappNumber && (
                    <a
                      href={`https://wa.me/${configuredBank.whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(
                        `Hello soullmongallery, I just placed order ${pendingWire.orders
                          .map((o) => o.orderCode)
                          .join(', ')} (Ref: ${pendingWire.orders[0]?.paymentGatewayRef}).`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 border border-emerald-700 text-emerald-800 px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-emerald-50"
                    >
                      Confirm via WhatsApp
                    </a>
                  )}
                </div>
              )}
              {pendingWire.proofError && (
                <p className="text-red-700">{pendingWire.proofError}</p>
              )}
            </div>

            <div className="border-t border-stone-200 pt-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-sm text-stone-600">Total Order Amount</span>
                <span className="tabular-nums text-2xl font-semibold text-stone-900">
                  {formatPrice(pendingWire.grandTotal)}
                </span>
              </div>
              {pendingWire.orders[0]?.paymentStage === 'dp' && (
                <div className="flex items-center justify-between text-xs font-semibold text-[#1E3A8A] tabular-nums">
                  <span>
                    Initial DP ({settings.defaultRentalDpPercent ?? 50}%) to confirm
                  </span>
                  <span>
                    {formatPrice(
                      Math.round(
                        (pendingWire.grandTotal * (settings.defaultRentalDpPercent ?? 50)) / 100
                      )
                    )}
                  </span>
                </div>
              )}
            </div>

            <div className="no-print flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  downloadInvoicePdf({
                    orders: pendingWire.orders,
                    grandTotal: pendingWire.grandTotal,
                    formatPrice,
                    orderEmail: settings.orderEmail || 'order@soullmongallery.com',
                  })
                }
                className="inline-flex items-center gap-2 border border-stone-300 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-stone-800 hover:bg-stone-100"
              >
                <Printer className="w-4 h-4" />
                Download Invoice PDF
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 border border-stone-300 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-stone-800 hover:bg-stone-100"
              >
                <Printer className="w-4 h-4" />
                Print Invoice
              </button>
              <button
                type="button"
                onClick={onClose}
                className="bg-[#1C1917] text-white px-6 py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A]"
              >
                Done
              </button>
            </div>
          </div>
        ) : completedCartResult ? (
          <div className="invoice-sheet p-5 sm:p-8 md:p-10 space-y-6">
            <div className="flex items-start gap-4 border-b border-stone-200 pb-6">
              <CheckCircle2 className="w-8 h-8 text-emerald-700 shrink-0 mt-1" />
              <div>
                <p className="text-xs uppercase tracking-widest text-stone-500 tabular-nums">
                  Payment Confirmed · {completedCartResult.orders.length}{' '}
                  {completedCartResult.orders.length === 1 ? 'Work' : 'Works'} Acquired
                </p>
                <h2 className="font-serif-display uppercase text-3xl font-semibold text-stone-900 mt-1">
                  Cart Acquisition Confirmed
                </h2>
                <p className="text-sm text-stone-600 mt-1 tabular-nums">
                  Gateway Reference:{' '}
                  <span className="font-medium text-stone-900">
                    {completedCartResult.orders[0]?.paymentGatewayRef}
                  </span>
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs uppercase tracking-widest text-stone-500">
                Acquired Works & Order Codes
              </p>
              <div className="divide-y divide-stone-200 border border-stone-200 bg-[#FBF9F5]">
                {completedCartResult.orders.map((ord) => (
                  <div key={ord.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="text-xs text-stone-500 tabular-nums">{ord.orderCode}</p>
                      <p className="font-serif-display uppercase text-lg font-medium text-stone-900">
                        {ord.artworkTitle}
                      </p>
                    </div>
                    <span className="font-semibold text-stone-900 tabular-nums">
                      {formatPrice(ord.totalAmount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-stone-200 pt-4 flex items-center justify-between">
              <span className="text-sm text-stone-600">Total Paid</span>
              <span className="tabular-nums text-2xl font-semibold text-stone-900">
                {formatPrice(completedCartResult.grandTotal)}
              </span>
            </div>

            <div className="no-print flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 border border-stone-300 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-stone-800 hover:bg-stone-100"
              >
                <Printer className="w-4 h-4" />
                Print Receipt
              </button>
              <button
                type="button"
                onClick={onClose}
                className="bg-[#1C1917] text-white px-6 py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A]"
              >
                Done
              </button>
            </div>
          </div>
        ) : completedOrder ? (
          <div className="invoice-sheet p-5 sm:p-8 md:p-10 space-y-6">
            <div className="flex items-start gap-4 border-b border-stone-200 pb-6">
              <CheckCircle2 className="w-8 h-8 text-emerald-700 shrink-0 mt-1" />
              <div>
                <p className="text-xs uppercase tracking-widest text-stone-500 tabular-nums">
                  Payment Confirmed · {completedOrder.orderCode}
                </p>
                <h2 className="font-serif-display uppercase text-3xl font-semibold text-stone-900 mt-1">
                  Artwork Acquisition Confirmed
                </h2>
                <p className="text-sm text-stone-600 mt-1">
                  Gateway Reference:{' '}
                  <span className="font-medium text-stone-900 tabular-nums">
                    {completedOrder.paymentGatewayRef}
                  </span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="bg-[#FBF9F5] border border-stone-200 p-5 space-y-2">
                <p className="text-xs uppercase tracking-widest text-stone-500">Artwork Details</p>
                <p className="font-serif-display uppercase text-xl font-medium text-stone-900">
                  {completedOrder.artworkTitle}
                </p>
                <p className="text-stone-600">Collector: {completedOrder.buyerName}</p>
                <p className="text-stone-600">Email: {completedOrder.buyerEmail}</p>
              </div>

              <div className="bg-[#FBF9F5] border border-stone-200 p-5 space-y-2">
                <p className="text-xs uppercase tracking-widest text-stone-500">
                  Logistics & Handover
                </p>
                <p className="font-medium text-stone-900">
                  {completedOrder.shippingMethod === 'self_pickup'
                    ? 'Studio Self-Pickup'
                    : `Art Freight (${completedOrder.shippingDetails.destinationCity})`}
                </p>
                <p className="text-stone-600">{completedOrder.shippingDetails.address}</p>
                {completedOrder.shippingMethod === 'self_pickup' ? (
                  <p className="text-xs text-stone-700 tabular-nums">
                    Schedule: {completedOrder.shippingDetails.pickupDate} ·{' '}
                    {completedOrder.shippingDetails.pickupSlot}
                  </p>
                ) : (
                  <p className="text-xs text-stone-700 tabular-nums">
                    Chargeable Weight: {completedOrder.shippingDetails.chargeableWeightKg} kg ·{' '}
                    {completedOrder.shippingDetails.woodenCrateSelected
                      ? 'Includes Wooden Crate'
                      : 'Standard Packaging'}
                  </p>
                )}
              </div>
            </div>

            <div className="border-t border-stone-200 pt-4 flex items-center justify-between">
              <span className="text-sm text-stone-600">Total Paid</span>
              <span className="tabular-nums text-2xl font-semibold text-stone-900">
                {formatPrice(completedOrder.totalAmount)}
              </span>
            </div>

            <p className="text-xs text-stone-500">
              Questions regarding crating, shipping, or handover? Contact{' '}
              <a
                href={`mailto:${settings.orderEmail || 'order@soullmongallery.com'}`}
                className="text-stone-900 underline underline-offset-2"
              >
                {settings.orderEmail || 'order@soullmongallery.com'}
              </a>
              .
            </p>

            <div className="no-print flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 border border-stone-300 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-stone-800 hover:bg-stone-100"
              >
                <Printer className="w-4 h-4" />
                Print Receipt
              </button>
              <button
                type="button"
                onClick={onClose}
                className="bg-[#1C1917] text-white px-6 py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirmAndPay} className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Form */}
            <div className="lg:col-span-7 p-6 md:p-8 space-y-6 border-b lg:border-b-0 lg:border-r border-stone-200">
              <div>
                <p className="text-xs uppercase tracking-widest text-stone-500">
                  {mode === 'cart'
                    ? `Collector Cart Checkout (${activeItems.length} ${
                        activeItems.length === 1 ? 'Work' : 'Works'
                      })`
                    : mode === 'settle_order'
                      ? 'Auction Winner Settlement'
                      : mode === 'buy_now'
                        ? 'Instant Acquisition — Buy It Now'
                        : 'Gallery Direct Purchase'}
                </p>
                <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 mt-1">
                  Shipping, Crating & Payment
                </h2>
              </div>

              {!user && (
                <div className="bg-amber-50 border border-amber-200 p-4 flex items-center justify-between gap-4">
                  <p className="text-xs text-amber-900">
                    Sign in as a collector first so your order & COA are recorded in your account.
                  </p>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="shrink-0 bg-[#1C1917] text-white px-4 py-2 text-xs font-medium"
                  >
                    Sign In / Register
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Recipient Name
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="w-full border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Phone / WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="+62 812-xxxx-xxxx"
                    className="w-full border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>

              {/* Shipping Method */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-600 mb-2.5">
                  Artwork Delivery Method
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setShippingMethod('cargo_volumetric')}
                    className={`p-3.5 border text-left transition-colors ${
                      shippingMethod === 'cargo_volumetric'
                        ? 'border-[#1E3A8A] bg-blue-50/40'
                        : 'border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
                      <Truck className="w-4 h-4 text-[#1E3A8A]" />
                      Art Freight (Volumetric)
                    </div>
                    <p className="text-xs text-stone-500 mt-1">
                      Automatic volumetric & actual weight quote.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShippingMethod('self_pickup')}
                    className={`p-3.5 border text-left transition-colors ${
                      shippingMethod === 'self_pickup'
                        ? 'border-[#1E3A8A] bg-blue-50/40'
                        : 'border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
                      <MapPin className="w-4 h-4 text-[#1E3A8A]" />
                      Studio Self-Pickup
                    </div>
                    <p className="text-xs text-stone-500 mt-1">
                      Collect directly by appointment at the studio.
                    </p>
                  </button>
                </div>
              </div>

              {shippingMethod === 'cargo_volumetric' ? (
                <div className="space-y-4 bg-[#FBF9F5] border border-stone-200 p-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Destination Zone / City
                      </label>
                      <select
                        value={destinationCity}
                        onChange={(e) => setDestinationCity(e.target.value)}
                        className="w-full border border-stone-300 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#1E3A8A]"
                      >
                        {CITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="text-xs text-stone-600 flex flex-col justify-center">
                      <span>
                        Dimensions:{' '}
                        <strong className="tabular-nums font-semibold">
                          {mode === 'cart' && activeItems.length > 1
                            ? `${activeItems.length} packaged items`
                            : primaryArtwork.dimensions.label}
                        </strong>
                      </span>
                      {quote && (
                        <span className="mt-1 tabular-nums">
                          Actual {quote.actualWeightKg} kg · Volumetric {quote.volumetricWeightKg} kg
                          {' → '}
                          <strong>{quote.chargeableWeightKg} kg</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Full Delivery Address
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Street, building/house number, district, postal code"
                      className="w-full border border-stone-300 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <label className="flex items-start gap-2.5 p-3 bg-white border border-stone-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={woodenCrateSelected}
                        onChange={(e) => setWoodenCrateSelected(e.target.checked)}
                        className="mt-0.5 accent-[#1E3A8A]"
                      />
                      <span className="text-xs">
                        <strong className="block text-stone-900 flex items-center gap-1">
                          <Package className="w-3.5 h-3.5" /> Custom Wooden Crate
                        </strong>
                        <span className="text-stone-500">
                          Museum foam-lined crate ({quote ? formatPrice(quote.woodenCrateCost) : '...'})
                        </span>
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 p-3 bg-white border border-stone-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={insuranceSelected}
                        onChange={(e) => setInsuranceSelected(e.target.checked)}
                        className="mt-0.5 accent-[#1E3A8A]"
                      />
                      <span className="text-xs">
                        <strong className="block text-stone-900 flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" /> Fine Art Insurance ({settings.insuranceRatePercent}%)
                        </strong>
                        <span className="text-stone-500">
                          Full declared value coverage ({quote ? formatPrice(quote.insuranceCost) : '...'})
                        </span>
                      </span>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 bg-[#FBF9F5] border border-stone-200 p-4">
                  <p className="text-xs text-stone-700">
                    <strong>Studio Address:</strong> {settings.pickupAddress}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Pickup Date
                      </label>
                      <input
                        type="date"
                        required
                        value={pickupDate}
                        onChange={(e) => setPickupDate(e.target.value)}
                        className="w-full border border-stone-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Studio Time Slot
                      </label>
                      <select
                        value={pickupSlot}
                        onChange={(e) => setPickupSlot(e.target.value)}
                        className="w-full border border-stone-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="10:00 - 13:00 WIB">10:00 - 13:00 WIB</option>
                        <option value="13:00 - 16:00 WIB">13:00 - 16:00 WIB</option>
                        <option value="16:00 - 18:00 WIB">16:00 - 18:00 WIB</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Delivery Mode Choice when shipping */}
              {shippingMethod !== 'self_pickup' && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-600 mb-2">
                    Preferred Courier Handling
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setShippingMode('self_courier')}
                      className={`p-2.5 border text-left text-xs ${
                        shippingMode === 'self_courier'
                          ? 'border-[#1E3A8A] bg-blue-50/30 font-semibold text-stone-900'
                          : 'border-stone-200 text-stone-600'
                      }`}
                    >
                      Gallery Courier / Van (In-city fragile handling)
                    </button>
                    <button
                      type="button"
                      onClick={() => setShippingMode('external_cargo')}
                      className={`p-2.5 border text-left text-xs ${
                        shippingMode === 'external_cargo'
                          ? 'border-[#1E3A8A] bg-blue-50/30 font-semibold text-stone-900'
                          : 'border-stone-200 text-stone-600'
                      }`}
                    >
                      External Fragile Cargo / Expedition
                    </button>
                  </div>
                </div>
              )}

              {/* Payment Method */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-600 mb-2.5">
                  Payment Method
                </p>
                <div className="space-y-2">
                  {checkoutPaymentMethods.map((pm) => (
                    <label
                      key={pm.id}
                      className={`flex items-start gap-3 p-3 border cursor-pointer ${
                        paymentMethod === pm.id
                          ? 'border-[#1E3A8A] bg-blue-50/30'
                          : 'border-stone-200'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={pm.id}
                        checked={paymentMethod === pm.id}
                        onChange={() => setPaymentMethod(pm.id)}
                        className="mt-1 accent-[#1E3A8A]"
                      />
                      <div>
                        <div className="text-sm font-medium text-stone-900">{pm.label}</div>
                        <div className="text-xs text-stone-500">{pm.instructions}</div>
                      </div>
                    </label>
                  ))}
                </div>
                {paymentMethod === 'wire_transfer' && (
                  <div className="mt-3 pt-3 border-t border-stone-200 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                      Bank Transfer Option
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentStage('full')}
                        className={`p-2.5 border text-left text-xs ${
                          paymentStage === 'full'
                            ? 'border-[#1E3A8A] bg-blue-50/30 font-semibold text-stone-900'
                            : 'border-stone-200 text-stone-600'
                        }`}
                      >
                        Full Payment (100%)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentStage('dp')}
                        className={`p-2.5 border text-left text-xs ${
                          paymentStage === 'dp'
                            ? 'border-[#1E3A8A] bg-blue-50/30 font-semibold text-stone-900'
                            : 'border-stone-200 text-stone-600'
                        }`}
                      >
                        Down Payment (DP {settings.defaultRentalDpPercent ?? 50}%)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Summary */}
            <div className="lg:col-span-5 bg-[#FBF9F5] p-6 md:p-8 flex flex-col justify-between">
              <div className="space-y-5">
                <p className="text-xs uppercase tracking-widest text-stone-500">
                  Acquisition Summary
                </p>

                <div className="space-y-3 border-b border-stone-200 pb-4">
                  {activeItems.map((item) => {
                    const selectedFrame = getSelectedFrameForItem(item);
                    const allowEditFrame =
                      mode !== 'settle_order' &&
                      item.previewSettings?.allowFrameSelection !== false &&
                      frameOptions.length > 0;
                    return (
                    <div key={item.id} className="space-y-2">
                      <div className="flex gap-4 items-center">
                        <div className="w-16 h-16 shrink-0 overflow-hidden bg-stone-200">
                          <ArtworkImage src={item.images[0]} alt={item.title} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] text-stone-500 tabular-nums">
                            {item.accessionNumber}
                          </p>
                          <h3 className="font-serif-display uppercase text-base font-medium text-stone-900 truncate">
                            {item.title}
                          </h3>
                          <p className="text-xs text-stone-600 truncate">
                            {item.medium}
                            {selectedFrame ? ` · ${selectedFrame.name}` : ''}
                          </p>
                        </div>
                        {activeItems.length > 1 && (
                          <span className="text-xs font-semibold text-stone-900 tabular-nums shrink-0">
                            {formatPrice(item.priceIdr + (selectedFrame?.priceIdr || 0))}
                          </span>
                        )}
                      </div>
                      {allowEditFrame && (
                        <select
                          aria-label={`Frame for ${item.title}`}
                          value={frameDrafts[item.id] || ''}
                          onChange={(e) =>
                            setFrameDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="w-full border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] text-stone-800 focus:outline-none focus:border-[#1E3A8A]"
                        >
                          {!frameOptions.some((f) => f.priceIdr === 0) && (
                            <option value="">No Frame (Free)</option>
                          )}
                          {frameOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              Frame: {opt.name}
                              {opt.priceIdr > 0 ? ` (+${formatPrice(opt.priceIdr)})` : ' (Free)'}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    );
                  })}
                </div>

                <dl className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-stone-600">
                      {activeItems.length > 1 ? 'Combined Artwork Value' : 'Artwork Value'}
                    </dt>
                    <dd className="tabular-nums font-medium text-stone-900">
                      {formatPrice(itemPrice)}
                    </dd>
                  </div>
                  {totalFramePrice > 0 && (
                    <div className="flex justify-between">
                      <dt className="text-stone-600">
                        Frame Add-On
                        {activeItems.length === 1 && getSelectedFrameForItem(primaryArtwork)
                          ? ` (${getSelectedFrameForItem(primaryArtwork)?.name})`
                          : ''}
                      </dt>
                      <dd className="tabular-nums font-medium text-stone-900">
                        {formatPrice(totalFramePrice)}
                      </dd>
                    </div>
                  )}
                  {depositApplied > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <dt>Bid Bond Applied</dt>
                      <dd className="tabular-nums">-{formatPrice(depositApplied)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt className="text-stone-600">Freight / Pickup Fee</dt>
                    <dd className="tabular-nums text-stone-900">
                      {quote ? formatPrice(quote.baseShippingCost) : formatPrice(0)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-stone-600">Wooden Crate</dt>
                    <dd className="tabular-nums text-stone-900">
                      {quote ? formatPrice(quote.woodenCrateCost) : formatPrice(0)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-stone-600">Transit Insurance</dt>
                    <dd className="tabular-nums text-stone-900">
                      {quote ? formatPrice(quote.insuranceCost) : formatPrice(0)}
                    </dd>
                  </div>
                </dl>

                <div className="border-t border-stone-300 pt-4 space-y-1.5">
                  <div className="flex justify-between items-baseline">
                    <span className="text-sm font-semibold text-stone-900">Total Payment</span>
                    <span className="tabular-nums text-2xl font-semibold text-stone-900">
                      {formatPrice(grandTotal)}
                    </span>
                  </div>
                  {paymentMethod === 'wire_transfer' && paymentStage === 'dp' && (
                    <div className="flex justify-between text-xs font-semibold text-[#1E3A8A] tabular-nums">
                      <span>Initial DP ({settings.defaultRentalDpPercent ?? 50}%)</span>
                      <span>
                        {formatPrice(
                          Math.round((grandTotal * (settings.defaultRentalDpPercent ?? 50)) / 100)
                        )}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-6 space-y-3">
                {!isSelectedGatewayLive && (
                  <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 p-3 leading-relaxed">
                    Preview Mode: Live payment gateway credentials for this method are not yet
                    configured on the server, so submitting completes as a test order.
                  </div>
                )}
                {error && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 p-3">
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-[#1E3A8A] text-white py-3.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1C1917] transition-colors disabled:opacity-50"
                >
                  {submitting
                    ? 'Processing Acquisition...'
                    : isSelectedGatewayLive && paymentMethod !== 'wire_transfer'
                      ? 'Proceed to Secure Payment'
                      : paymentMethod === 'wire_transfer'
                        ? 'Register Order & Wire Instructions'
                        : 'Confirm & Pay Now'}
                </button>
                <p className="text-[11px] text-stone-500 leading-relaxed">
                  {activeItems.length > 1
                    ? `Certificates of Authenticity (${activeItems.length} COAs) are included with your acquisition delivery.`
                    : `Certificate of Authenticity (COA) No. ${primaryArtwork.coa.certificateNo} is included with the artwork delivery.`}
                </p>
                {onOpenPolicy && (
                  <p className="text-[11px] text-stone-500 leading-relaxed">
                    By submitting, you agree to our{' '}
                    <button
                      type="button"
                      onClick={() => onOpenPolicy('terms')}
                      className="underline text-stone-800 hover:text-[#1E3A8A]"
                    >
                      Terms &amp; Service
                    </button>{' '}
                    and{' '}
                    <button
                      type="button"
                      onClick={() => onOpenPolicy('privacy')}
                      className="underline text-stone-800 hover:text-[#1E3A8A]"
                    >
                      Privacy Policy
                    </button>
                    .
                  </p>
                )}
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
