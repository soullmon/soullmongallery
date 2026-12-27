import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  MessageCircle,
  Printer,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import { formatDateTime, RENTAL_SHIPPING_MODE_LABEL } from '../assets';
import { useCurrency } from '../currency';
import type {
  Order,
  RentalPaymentStage,
  RentalShippingMode,
} from '../../shared/types';

interface CmsOrdersSectionProps {
  orders: Order[];
  orderEmail: string;
  onUpdated: (message: string) => void;
  onError: (message: string) => void;
}

interface OrderRowDraft {
  paymentStatus: Order['paymentStatus'];
  paymentStage: RentalPaymentStage;
  amountPaidIdr: number;
  balanceDueDate: string;
  fulfillmentStatus: Order['fulfillmentStatus'];
  shippingMode: RentalShippingMode;
  courierName: string;
  trackingNumber: string;
  etaText: string;
  trackingNotes: string;
}

function buildOrderMessage(order: Order, draft: OrderRowDraft): string {
  const paid = Math.max(0, Math.round(draft.amountPaidIdr || 0));
  const remaining = Math.max(0, order.totalAmount - paid);
  const modeLabel =
    draft.shippingMode === 'self_courier'
      ? `Kurir Galeri${draft.courierName ? ` (${draft.courierName})` : ''}`
      : draft.shippingMode === 'external_cargo'
        ? `Ekspedisi${draft.courierName ? ` (${draft.courierName})` : ''}`
        : 'Self-Pickup Studio';
  const remainingLine =
    remaining > 0
      ? ` (Sisa pelunasan: Rp${remaining.toLocaleString('id-ID')}${
          draft.balanceDueDate ? `, jatuh tempo ${draft.balanceDueDate}` : ''
        })`
      : '';
  const trackingParts = [draft.trackingNumber, draft.trackingNotes].filter(Boolean).join(' — ');
  const etaPart = draft.etaText ? ` — estimasi kirim ${draft.etaText}` : '';
  const photoLine =
    (order.preShipPhotos?.length || 0) > 0
      ? ' Foto kondisi sebelum kirim sudah kami lampirkan.'
      : '';
  const typeLabel = order.type === 'auction_win' ? 'lelang' : 'pembelian';

  if (draft.paymentStatus === 'paid') {
    const confirmedAmount = paid > 0 ? paid : order.totalAmount;
    return `Halo ${order.buyerName}, pembayaran Lunas sebesar Rp${confirmedAmount.toLocaleString(
      'id-ID'
    )} untuk ${typeLabel} ${order.artworkTitle} (${order.orderCode}) sudah kami konfirmasi.\n\nKarya sedang kami siapkan dengan pengiriman ${modeLabel}${etaPart}${
      trackingParts ? `, resi/info: ${trackingParts}` : ''
    }.${photoLine}`;
  }

  if (draft.paymentStatus === 'dp_paid') {
    return `Halo ${order.buyerName}, pembayaran DP sebesar Rp${paid.toLocaleString(
      'id-ID'
    )} untuk ${typeLabel} ${order.artworkTitle} (${order.orderCode}) sudah kami konfirmasi.${remainingLine}\n\nKarya sedang kami siapkan dengan pengiriman ${modeLabel}${etaPart}${
      trackingParts ? `, resi/info: ${trackingParts}` : ''
    }.${photoLine}`;
  }

  if (draft.paymentStatus === 'refunded') {
    return `Halo ${order.buyerName}, dana untuk ${typeLabel} ${order.artworkTitle} (${order.orderCode}) telah kami proses pengembalian (refund). Silakan hubungi kami jika ada pertanyaan.`;
  }

  if (draft.paymentStatus === 'failed') {
    return `Halo ${order.buyerName}, pembayaran untuk ${typeLabel} ${order.artworkTitle} (${order.orderCode}) sebesar Rp${order.totalAmount.toLocaleString(
      'id-ID'
    )} belum berhasil/kedaluwarsa. Jika masih berminat, silakan lakukan transfer manual dan unggah bukti transfer di menu Orders.`;
  }

  return `Halo ${order.buyerName}, pesanan ${typeLabel} ${order.artworkTitle} (${order.orderCode}) sebesar Rp${order.totalAmount.toLocaleString(
    'id-ID'
  )} sedang menunggu pembayaran (DP atau Lunas). Silakan transfer ke rekening galeri lalu unggah bukti transfer di menu Orders agar kami verifikasi dan proses pengiriman (${modeLabel}).`;
}

export const CmsOrdersSection: React.FC<CmsOrdersSectionProps> = ({
  orders,
  orderEmail,
  onUpdated,
  onError,
}) => {
  const { formatPrice } = useCurrency();
  const [drafts, setDrafts] = useState<Record<string, OrderRowDraft>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [emailDrafts, setEmailDrafts] = useState<
    Record<string, { subject: string; message: string; open: boolean }>
  >({});

  const getDraft = (ord: Order): OrderRowDraft =>
    drafts[ord.id] || {
      paymentStatus: ord.paymentStatus,
      paymentStage: ord.paymentStage || 'full',
      amountPaidIdr: ord.amountPaidIdr ?? (ord.paymentStatus === 'paid' ? ord.totalAmount : 0),
      balanceDueDate: ord.balanceDueDate || '',
      fulfillmentStatus: ord.fulfillmentStatus,
      shippingMode:
        ord.shippingMode ||
        (ord.shippingMethod === 'self_pickup'
          ? 'pickup'
          : /international|dhl|fedex|cargo|freight/i.test(ord.shippingDetails.destinationCity || '')
            ? 'external_cargo'
            : 'self_courier'),
      courierName: ord.courierName || '',
      trackingNumber: ord.trackingNumber || '',
      etaText: ord.etaText || '',
      trackingNotes: ord.trackingNotes || '',
    };

  const updateDraft = (ord: Order, patch: Partial<OrderRowDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [ord.id]: { ...getDraft(ord), ...patch },
    }));
  };

  const handleSave = async (ord: Order) => {
    const draft = getDraft(ord);
    setSavingId(ord.id);
    onError('');
    try {
      await api.adminUpdateOrder(ord.id, {
        paymentStatus: draft.paymentStatus,
        paymentStage: draft.paymentStage,
        amountPaidIdr: draft.amountPaidIdr,
        balanceDueDate: draft.balanceDueDate || undefined,
        fulfillmentStatus: draft.fulfillmentStatus,
        shippingMode: draft.shippingMode,
        courierName: draft.courierName.trim(),
        trackingNumber: draft.trackingNumber.trim(),
        etaText: draft.etaText.trim(),
        trackingNotes: draft.trackingNotes.trim(),
      });
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[ord.id];
        return next;
      });
      onUpdated(`Order ${ord.orderCode} updated.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update order.');
    } finally {
      setSavingId(null);
    }
  };

  const handleUploadPhoto = async (ord: Order, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingId(ord.id);
    onError('');
    try {
      for (const file of files) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === 'string'
              ? resolve(reader.result)
              : reject(new Error('Failed to read image.'));
          reader.onerror = () => reject(new Error('Failed to read image.'));
          reader.readAsDataURL(file);
        });
        await api.adminUploadOrderPhoto(ord.id, {
          fileName: file.name,
          mimeType: file.type,
          base64Data: dataUrl,
        });
      }
      onUpdated(`Uploaded ${files.length} pre-shipment photo(s) for ${ord.orderCode}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to upload photo.');
    } finally {
      setUploadingId(null);
      e.target.value = '';
    }
  };

  const handleDeletePhoto = async (ord: Order, imageUrl: string) => {
    onError('');
    try {
      await api.adminDeleteOrderPhoto(ord.id, { imageUrl });
      onUpdated(`Removed inspection photo from ${ord.orderCode}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to remove photo.');
    }
  };

  return (
    <section className="bg-white border border-stone-200 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
        <div>
          <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900">
            Orders, Manual Transfer & Shipping
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Direct purchases and auction wins — verify bank transfers, manage DP/balance, attach pre-ship condition photos, and coordinate courier or fragile cargo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-1.5 border border-stone-300 px-3 py-1.5 text-xs font-medium hover:bg-stone-50"
        >
          <Printer className="w-3.5 h-3.5" /> Print Summary
        </button>
      </div>

      <div className="no-print flex items-start gap-2.5 bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[11px] text-amber-900">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          <strong>SOP Reminder:</strong> Check actual bank mutation before confirming DP/Paid. Document front, back, frame, and corner inspection photos before packing fragile artworks.
        </p>
      </div>

      {orders.length === 0 ? (
        <p className="text-xs text-stone-500">No orders recorded yet.</p>
      ) : (
        <div className="border border-stone-200 divide-y divide-stone-200">
          <div className="hidden lg:grid lg:grid-cols-12 gap-3 px-4 py-2 bg-[#FBF9F5] border-b border-stone-200 text-[10px] font-semibold uppercase tracking-wider text-stone-500">
            <div className="col-span-3">Buyer</div>
            <div className="col-span-3">Artwork / Order</div>
            <div className="col-span-2 text-right">Total</div>
            <div className="col-span-3">Status</div>
            <div className="col-span-1 text-right">Action</div>
          </div>
          {orders.map((ord) => {
            const draft = getDraft(ord);
            const remainingIdr = Math.max(0, ord.totalAmount - Math.max(0, draft.amountPaidIdr || 0));
            const waMsg = buildOrderMessage(ord, draft);
            const phoneDigits = (ord.buyerPhone || '').replace(/\D/g, '');
            const waPhone = phoneDigits.startsWith('0') ? `62${phoneDigits.slice(1)}` : phoneDigits;
            const waHref = waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waMsg)}` : '';
            const emailDraft = emailDrafts[ord.id];
            const isExpanded = expandedId === ord.id;
            const statusTone =
              ord.paymentStatus === 'paid'
                ? 'text-emerald-800'
                : ord.paymentStatus === 'dp_paid'
                  ? 'text-[#1E3A8A]'
                  : ord.paymentStatus === 'failed'
                    ? 'text-red-700'
                    : 'text-amber-800';

            return (
              <div key={ord.id} className="bg-white text-xs">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : ord.id)}
                  className={`w-full text-left px-4 py-3.5 grid grid-cols-1 lg:grid-cols-12 gap-2 lg:gap-3 items-center transition-colors ${
                    isExpanded ? 'bg-[#FBF9F5]' : 'hover:bg-stone-50'
                  }`}
                >
                  <div className="lg:col-span-3 min-w-0">
                    <p className="font-semibold text-stone-900 truncate">{ord.buyerName}</p>
                    <p className="text-[11px] text-stone-500 truncate">
                      {ord.buyerEmail}
                      {ord.buyerPhone && ord.buyerPhone !== '-' ? ` · ${ord.buyerPhone}` : ''}
                    </p>
                  </div>

                  <div className="lg:col-span-3 min-w-0">
                    <p className="font-serif-display uppercase text-sm font-semibold text-stone-900 truncate">
                      {ord.artworkTitle}
                    </p>
                    <p className="text-[11px] text-stone-500 tabular-nums truncate">
                      {ord.orderCode} · {ord.type === 'auction_win' ? 'Auction' : 'Direct Buy'}
                      {ord.selectedFrame ? ` · Frame: ${ord.selectedFrame.name}` : ''}
                      {ord.proofUrl ? ' · Proof uploaded' : ''}
                    </p>
                  </div>

                  <div className="lg:col-span-2 lg:text-right tabular-nums">
                    <p className="font-semibold text-stone-900">{formatPrice(ord.totalAmount)}</p>
                    <p className="text-[11px] text-stone-500">
                      Paid: {formatPrice(draft.amountPaidIdr)}
                    </p>
                  </div>

                  <div className="lg:col-span-3 min-w-0">
                    <p className={`text-[11px] uppercase font-semibold ${statusTone}`}>
                      {ord.paymentStatus.replace(/_/g, ' ')} · {ord.fulfillmentStatus.replace(/_/g, ' ')}
                    </p>
                    {ord.autoExpired && ord.paymentStatus === 'failed' ? (
                      <p className="text-[11px] text-red-700">Auto-expired (24h unpaid)</p>
                    ) : (
                      ord.paymentStatus === 'pending' &&
                      !ord.proofUrl &&
                      ord.paymentExpiresAt && (
                        <p className="text-[11px] text-amber-800 truncate">
                          Due: {formatDateTime(ord.paymentExpiresAt)}
                        </p>
                      )
                    )}
                  </div>

                  <div className="lg:col-span-1 flex lg:justify-end items-center gap-1 text-[11px] font-medium text-[#1E3A8A]">
                    <span>{isExpanded ? 'Hide' : 'Manage'}</span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-stone-200 p-4 sm:p-5 space-y-4 bg-white">
                    <div className="flex flex-wrap items-start justify-between gap-2 text-[11px] text-stone-600">
                      <p className="tabular-nums">
                        Ref: <strong>{ord.paymentGatewayRef}</strong> ·{' '}
                        {RENTAL_SHIPPING_MODE_LABEL[draft.shippingMode]} ·{' '}
                        {ord.shippingMethod === 'self_pickup'
                          ? ord.shippingDetails.pickupDate || 'Flexible schedule'
                          : `${ord.shippingDetails.destinationCity} (${ord.shippingDetails.chargeableWeightKg} kg${
                              ord.shippingDetails.woodenCrateSelected ? ' + Wooden Crate' : ''
                            })`}
                      </p>
                      <p className="tabular-nums font-medium text-emerald-800">
                        Paid: {formatPrice(draft.amountPaidIdr)} · Remaining: {formatPrice(remainingIdr)}
                      </p>
                    </div>

                {/* Transfer proof & verifier */}
                <div className="bg-[#FBF9F5] border border-stone-200 p-3 flex flex-wrap items-center justify-between gap-3">
                  {ord.proofUrl ? (
                    <div className="flex items-center gap-3">
                      <a href={ord.proofUrl} target="_blank" rel="noreferrer">
                        <img
                          src={ord.proofUrl}
                          alt={`Proof for ${ord.orderCode}`}
                          className="w-14 h-14 object-cover border border-stone-300 bg-white"
                        />
                      </a>
                      <div>
                        <a
                          href={ord.proofUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#1E3A8A] font-medium hover:underline block"
                        >
                          Open Transfer Proof
                        </a>
                        {ord.proofUploadedAt && (
                          <span className="text-[11px] text-stone-500">
                            Uploaded {formatDateTime(ord.proofUploadedAt)}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <span className="text-stone-500">No transfer proof uploaded yet.</span>
                  )}
                  {ord.verifiedBy && (
                    <span className="text-[11px] text-emerald-800">
                      Verified by <strong>{ord.verifiedBy}</strong>
                      {ord.verifiedAt ? ` on ${formatDateTime(ord.verifiedAt)}` : ''}
                    </span>
                  )}
                </div>

                {/* Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Payment Status</label>
                    <select
                      aria-label="Payment status"
                      value={draft.paymentStatus}
                      onChange={(e) => {
                        const nextPay = e.target.value as Order['paymentStatus'];
                        const patch: Partial<OrderRowDraft> = { paymentStatus: nextPay };
                        if (nextPay === 'paid') {
                          patch.amountPaidIdr = ord.totalAmount;
                        } else if (nextPay === 'dp_paid') {
                          patch.paymentStage = 'dp';
                        } else if (nextPay === 'pending' || nextPay === 'failed') {
                          patch.amountPaidIdr = 0;
                        }
                        updateDraft(ord, patch);
                      }}
                      className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                    >
                      <option value="pending">Pending</option>
                      <option value="dp_paid">DP Paid</option>
                      <option value="paid">Paid in Full</option>
                      <option value="failed">Failed</option>
                      <option value="refunded">Refunded</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Amount Paid (IDR)</label>
                    <input
                      type="number"
                      min={0}
                      max={ord.totalAmount}
                      value={draft.amountPaidIdr}
                      onChange={(e) =>
                        updateDraft(ord, { amountPaidIdr: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-full border border-stone-300 px-2.5 py-2 bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Balance Due Date</label>
                    <input
                      type="date"
                      value={draft.balanceDueDate}
                      onChange={(e) => updateDraft(ord, { balanceDueDate: e.target.value })}
                      className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Fulfillment Status</label>
                    <select
                      aria-label="Fulfillment status"
                      value={draft.fulfillmentStatus}
                      onChange={(e) =>
                        updateDraft(ord, {
                          fulfillmentStatus: e.target.value as Order['fulfillmentStatus'],
                        })
                      }
                      className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                    >
                      <option value="awaiting_payment">Awaiting Payment</option>
                      <option value="crating">Wooden Crating</option>
                      <option value="packed">Packed & Ready</option>
                      <option value="ready_for_pickup">Ready for Self-Pickup</option>
                      <option value="shipped">Shipped / In Transit</option>
                      <option value="completed">Delivered / Completed</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Shipping Mode</label>
                    <select
                      value={draft.shippingMode}
                      onChange={(e) =>
                        updateDraft(ord, { shippingMode: e.target.value as RentalShippingMode })
                      }
                      className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                    >
                      <option value="self_courier">Gallery Courier / Van</option>
                      <option value="external_cargo">External Fragile Cargo</option>
                      <option value="pickup">Studio Self-Pickup</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Courier / Driver</label>
                    <input
                      type="text"
                      value={draft.courierName}
                      onChange={(e) => updateDraft(ord, { courierName: e.target.value })}
                      placeholder="e.g. Gallery Van / JNE Trucking"
                      className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Tracking No. / Resi</label>
                    <input
                      type="text"
                      value={draft.trackingNumber}
                      onChange={(e) => updateDraft(ord, { trackingNumber: e.target.value })}
                      placeholder="Freight tracking or plate no."
                      className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">ETA / Schedule</label>
                    <input
                      type="text"
                      value={draft.etaText}
                      onChange={(e) => updateDraft(ord, { etaText: e.target.value })}
                      placeholder="e.g. 24 Dec, 14:00 WIB"
                      className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-[11px] text-stone-500 mb-1">Tracking Notes</label>
                    <input
                      type="text"
                      value={draft.trackingNotes}
                      onChange={(e) => updateDraft(ord, { trackingNotes: e.target.value })}
                      placeholder="Packing note, driver contact, or handover instructions..."
                      className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      disabled={savingId === ord.id}
                      onClick={() => handleSave(ord)}
                      className="w-full inline-flex items-center justify-center gap-1.5 bg-[#1C1917] text-white px-4 py-2 font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] disabled:opacity-40"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingId === ord.id ? 'Saving...' : 'Save Order'}
                    </button>
                  </div>
                </div>

                {/* Pre-ship condition inspection photos */}
                <div className="pt-2 border-t border-stone-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[11px] uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-[#1E3A8A]" />
                      Pre-Ship Condition Photos (Front / Back / Frame / Corner)
                    </span>
                    <label className="inline-flex items-center gap-1 border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-stone-50">
                      <Upload className="w-3 h-3" />
                      {uploadingId === ord.id ? 'Uploading...' : 'Add Photos'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        className="hidden"
                        disabled={uploadingId === ord.id}
                        onChange={(e) => handleUploadPhoto(ord, e)}
                      />
                    </label>
                  </div>
                  {(ord.preShipPhotos?.length || 0) === 0 ? (
                    <p className="text-[11px] text-stone-400">No inspection photos uploaded yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {ord.preShipPhotos!.map((url) => (
                        <div key={url} className="relative w-16 h-16 border border-stone-200">
                          <a href={url} target="_blank" rel="noreferrer">
                            <img
                              src={url}
                              alt="Pre-ship inspection"
                              className="w-full h-full object-cover"
                            />
                          </a>
                          <button
                            type="button"
                            aria-label="Remove inspection photo"
                            onClick={() => handleDeletePhoto(ord, url)}
                            className="absolute -top-1.5 -right-1.5 bg-red-700 text-white p-0.5"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* WA / Email Confirmation Template + Email Payment Instructions */}
                <div className="no-print border border-stone-200 bg-[#FBF9F5] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-700">
                      Ready-to-Send Confirmation Message (WA / Email)
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(waMsg);
                            setCopiedId(ord.id);
                            setTimeout(() => setCopiedId(null), 1800);
                          } catch {
                            // ignore clipboard restriction
                          }
                        }}
                        className="inline-flex items-center gap-1 border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium hover:bg-stone-100"
                      >
                        {copiedId === ord.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-700" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy
                          </>
                        )}
                      </button>
                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-medium hover:bg-emerald-800"
                        >
                          <MessageCircle className="w-3 h-3" />
                          Send WA
                        </a>
                      )}
                      {ord.paymentStatus !== 'paid' && (
                        <button
                          type="button"
                          onClick={() =>
                            setEmailDrafts((prev) => ({
                              ...prev,
                              [ord.id]: prev[ord.id]?.open
                                ? { ...prev[ord.id], open: false }
                                : {
                                    subject: `Payment Instructions — ${ord.orderCode}`,
                                    message: `Please complete payment for ${ord.artworkTitle}.\n\nInvoice: ${ord.orderCode}\nAmount due: ${formatPrice(ord.totalAmount)}\nReference: ${ord.paymentGatewayRef}\n\nPlease reply to ${orderEmail} with your transfer confirmation.`,
                                    open: true,
                                  },
                            }))
                          }
                          className="border border-[#1E3A8A] bg-white text-[#1E3A8A] px-2.5 py-1 text-[11px] font-medium"
                        >
                          Email Instructions
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-stone-700 whitespace-pre-line leading-relaxed bg-white border border-stone-200 p-2.5">
                    {waMsg}
                  </p>
                </div>

                {emailDraft?.open && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!emailDraft.message.trim()) return;
                      try {
                        const res = await api.adminSendOrderPaymentInstructions(ord.id, {
                          subject: emailDraft.subject,
                          message: emailDraft.message,
                        });
                        setEmailDrafts((prev) => ({
                          ...prev,
                          [ord.id]: { ...emailDraft, open: false },
                        }));
                        onUpdated(
                          res.emailed
                            ? `Payment instructions emailed to ${ord.buyerEmail}.`
                            : 'Payment instructions logged; email delivery unavailable.'
                        );
                      } catch (err) {
                        onError(
                          err instanceof Error ? err.message : 'Failed to send payment instructions.'
                        );
                      }
                    }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2 bg-[#FBF9F5] border border-stone-200 p-3"
                  >
                    <input
                      value={emailDraft.subject}
                      onChange={(e) =>
                        setEmailDrafts((prev) => ({
                          ...prev,
                          [ord.id]: { ...emailDraft, subject: e.target.value },
                        }))
                      }
                      className="md:col-span-4 border border-stone-300 bg-white px-2.5 py-1.5"
                      placeholder="Email subject"
                      required
                    />
                    <textarea
                      value={emailDraft.message}
                      onChange={(e) =>
                        setEmailDrafts((prev) => ({
                          ...prev,
                          [ord.id]: { ...emailDraft, message: e.target.value },
                        }))
                      }
                      className="md:col-span-6 border border-stone-300 bg-white px-2.5 py-1.5"
                      rows={3}
                      required
                    />
                    <div className="md:col-span-2 flex gap-2">
                      <button type="submit" className="bg-[#1E3A8A] text-white px-3 py-1.5">
                        Send Email
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEmailDrafts((prev) => ({
                            ...prev,
                            [ord.id]: { ...emailDraft, open: false },
                          }))
                        }
                        className="border border-stone-300 px-3 py-1.5"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
