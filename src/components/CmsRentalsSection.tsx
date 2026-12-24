import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  MessageCircle,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import {
  formatDateTime,
  RENTAL_PAYMENT_STATUS_LABEL,
  RENTAL_SHIPPING_MODE_LABEL,
  RENTAL_STATUS_LABEL,
} from '../assets';
import { useCurrency } from '../currency';
import type {
  RentalBooking,
  RentalPaymentStage,
  RentalShippingMode,
  RentalStatus,
} from '../../shared/types';

interface CmsRentalsSectionProps {
  rentals: RentalBooking[];
  onUpdated: (message: string) => void;
  onError: (message: string) => void;
}

interface RowDraft {
  status: RentalStatus;
  paymentStatus: 'unpaid' | 'dp_paid' | 'paid' | 'refunded';
  paymentStage: RentalPaymentStage;
  amountPaidIdr: number;
  balanceDueDate: string;
  depositStatus: 'pending' | 'held' | 'refunded' | 'forfeited';
  shippingMode: RentalShippingMode;
  courierName: string;
  trackingCode: string;
  etaText: string;
  trackingNotes: string;
  adminNotes: string;
}

const RENTAL_STATUS_OPTIONS: RentalStatus[] = [
  'pending_payment',
  'dp_confirmed',
  'paid_in_full',
  'packed',
  'shipped',
  'active_rental',
  'return_inspection',
  'completed',
  'cancelled',
];

function buildConfirmationTemplate(rental: RentalBooking, draft: RowDraft): string {
  const paid = Math.max(0, Math.round(draft.amountPaidIdr || 0));
  const remaining = Math.max(0, rental.totalDueIdr - paid);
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
  const trackingParts = [draft.trackingCode, draft.trackingNotes].filter(Boolean).join(' — ');
  const etaPart = draft.etaText ? ` — estimasi kirim ${draft.etaText}` : '';
  const photoLine =
    (rental.preShipPhotos?.length || 0) > 0
      ? ' Foto kondisi sebelum kirim sudah kami lampirkan.'
      : '';

  if (draft.paymentStatus === 'paid') {
    const confirmedAmount = paid > 0 ? paid : rental.totalDueIdr;
    return `Halo ${rental.renterName}, pembayaran Lunas sebesar Rp${confirmedAmount.toLocaleString(
      'id-ID'
    )} untuk rental ${rental.artworkTitle} (${rental.rentalCode}) sudah kami konfirmasi.\n\nKarya sedang kami siapkan dengan pengiriman ${modeLabel}${etaPart}${
      trackingParts ? `, resi/info: ${trackingParts}` : ''
    }.${photoLine}`;
  }

  if (draft.paymentStatus === 'dp_paid') {
    return `Halo ${rental.renterName}, pembayaran DP sebesar Rp${paid.toLocaleString(
      'id-ID'
    )} untuk rental ${rental.artworkTitle} (${rental.rentalCode}) sudah kami konfirmasi.${remainingLine}\n\nKarya sedang kami siapkan dengan pengiriman ${modeLabel}${etaPart}${
      trackingParts ? `, resi/info: ${trackingParts}` : ''
    }.${photoLine}`;
  }

  if (draft.paymentStatus === 'refunded') {
    return `Halo ${rental.renterName}, pembayaran/deposit untuk rental ${rental.artworkTitle} (${rental.rentalCode}) telah kami proses pengembalian (refund). Silakan hubungi kami jika ada pertanyaan.`;
  }

  return `Halo ${rental.renterName}, booking rental ${rental.artworkTitle} (${rental.rentalCode}) sebesar Rp${rental.totalDueIdr.toLocaleString(
    'id-ID'
  )} sedang menunggu pembayaran (DP atau Lunas). Silakan transfer ke rekening galeri lalu unggah bukti transfer di menu Orders/Rentals agar kami verifikasi dan proses pengiriman (${modeLabel}).`;
}

export const CmsRentalsSection: React.FC<CmsRentalsSectionProps> = ({
  rentals,
  onUpdated,
  onError,
}) => {
  const { formatPrice } = useCurrency();
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const getDraft = (rental: RentalBooking): RowDraft =>
    drafts[rental.id] || {
      status: rental.status,
      paymentStatus: rental.paymentStatus,
      paymentStage: rental.paymentStage || 'full',
      amountPaidIdr: rental.amountPaidIdr ?? (rental.paymentStatus === 'paid' ? rental.totalDueIdr : 0),
      balanceDueDate: rental.balanceDueDate || '',
      depositStatus: rental.depositStatus,
      shippingMode:
        rental.shippingMode || (rental.shippingMethod === 'self_pickup' ? 'pickup' : 'self_courier'),
      courierName: rental.courierName || '',
      trackingCode: rental.trackingCode || '',
      etaText: rental.etaText || '',
      trackingNotes: rental.trackingNotes || '',
      adminNotes: rental.adminNotes || '',
    };

  const updateDraft = (rental: RentalBooking, patch: Partial<RowDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [rental.id]: { ...getDraft(rental), ...patch },
    }));
  };

  const handleSave = async (rental: RentalBooking) => {
    const draft = getDraft(rental);
    setSavingId(rental.id);
    onError('');
    try {
      await api.adminUpdateRental(rental.id, {
        status: draft.status,
        paymentStatus: draft.paymentStatus,
        paymentStage: draft.paymentStage,
        amountPaidIdr: draft.amountPaidIdr,
        balanceDueDate: draft.balanceDueDate || undefined,
        depositStatus: draft.depositStatus,
        shippingMode: draft.shippingMode,
        courierName: draft.courierName.trim(),
        trackingCode: draft.trackingCode.trim(),
        etaText: draft.etaText.trim(),
        trackingNotes: draft.trackingNotes.trim(),
        adminNotes: draft.adminNotes.trim(),
      });
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[rental.id];
        return next;
      });
      onUpdated(`Rental ${rental.rentalCode} updated.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update rental booking.');
    } finally {
      setSavingId(null);
    }
  };

  const handleUploadInspectionPhoto = async (
    rental: RentalBooking,
    kind: 'pre_ship' | 'return',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingKey(`${rental.id}:${kind}`);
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
        await api.adminUploadRentalPhoto(rental.id, {
          kind,
          fileName: file.name,
          mimeType: file.type,
          base64Data: dataUrl,
        });
      }
      onUpdated(
        `Uploaded ${files.length} ${kind === 'pre_ship' ? 'pre-shipment' : 'return'} photo(s) for ${rental.rentalCode}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to upload inspection photo.');
    } finally {
      setUploadingKey(null);
      e.target.value = '';
    }
  };

  const handleDeletePhoto = async (
    rental: RentalBooking,
    kind: 'pre_ship' | 'return',
    imageUrl: string
  ) => {
    onError('');
    try {
      await api.adminDeleteRentalPhoto(rental.id, { kind, imageUrl });
      onUpdated(`Removed inspection photo from ${rental.rentalCode}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to remove photo.');
    }
  };

  const handleCopyMessage = async (rentalId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(rentalId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API may be blocked inside iframe
    }
  };

  return (
    <section className="bg-white border border-stone-200 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#1E3A8A]" />
            Rent
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Manual bank transfer verification, flexible DP & remaining balance tracking, inspection photos (front, back, frame, corner), and gallery courier / fragile cargo coordination.
          </p>
        </div>
        <span className="text-xs font-medium text-stone-600 tabular-nums">
          {rentals.length} booking{rentals.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[11px] text-amber-900">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          <strong>SOP Reminder:</strong> Always verify incoming bank mutations directly (not screenshots alone) before setting DP/Paid. Capture front, back, frame, and corner inspection photos before packing to prevent transit disputes.
        </p>
      </div>

      {rentals.length === 0 ? (
        <div className="border border-stone-200 bg-[#FBF9F5] p-8 text-center text-xs text-stone-500">
          No rental bookings yet. Enable rental pricing on any artwork in Catalog & COA to start accepting bookings.
        </div>
      ) : (
        <div className="border border-stone-200 divide-y divide-stone-200">
          <div className="hidden lg:grid lg:grid-cols-12 gap-3 px-4 py-2 bg-[#FBF9F5] border-b border-stone-200 text-[10px] font-semibold uppercase tracking-wider text-stone-500">
            <div className="col-span-3">Renter</div>
            <div className="col-span-3">Artwork / Dates</div>
            <div className="col-span-2 text-right">Total</div>
            <div className="col-span-3">Status</div>
            <div className="col-span-1 text-right">Action</div>
          </div>
          {rentals.map((rental) => {
            const draft = getDraft(rental);
            const remainingIdr = Math.max(0, rental.totalDueIdr - Math.max(0, draft.amountPaidIdr || 0));
            const waMsg = buildConfirmationTemplate(rental, draft);
            const phoneDigits = (rental.renterPhone || '').replace(/\D/g, '');
            const waPhone = phoneDigits.startsWith('0') ? `62${phoneDigits.slice(1)}` : phoneDigits;
            const waHref = waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waMsg)}` : '';
            const isExpanded = expandedId === rental.id;
            const statusTone =
              rental.status === 'completed' || rental.paymentStatus === 'paid'
                ? 'text-emerald-800'
                : rental.status === 'cancelled'
                  ? 'text-red-700'
                  : rental.status === 'pending_payment' || rental.status === 'awaiting_payment'
                    ? 'text-amber-800'
                    : 'text-[#1E3A8A]';

            return (
              <div key={rental.id} className="bg-white text-xs">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : rental.id)}
                  className={`w-full text-left px-4 py-3.5 grid grid-cols-1 lg:grid-cols-12 gap-2 lg:gap-3 items-center transition-colors ${
                    isExpanded ? 'bg-[#FBF9F5]' : 'hover:bg-stone-50'
                  }`}
                >
                  <div className="lg:col-span-3 min-w-0">
                    <p className="font-semibold text-stone-900 truncate">{rental.renterName}</p>
                    <p className="text-[11px] text-stone-500 truncate">
                      {rental.renterEmail}
                      {rental.renterPhone ? ` · ${rental.renterPhone}` : ''}
                    </p>
                  </div>

                  <div className="lg:col-span-3 min-w-0">
                    <p className="font-serif-display uppercase text-sm font-semibold text-stone-900 truncate">
                      {rental.artworkTitle}
                    </p>
                    <p className="text-[11px] text-stone-500 tabular-nums truncate">
                      {rental.startDate} → {rental.endDate} ({rental.durationDays}d)
                      {rental.proofUrl ? ' · Proof uploaded' : ''}
                    </p>
                  </div>

                  <div className="lg:col-span-2 lg:text-right tabular-nums">
                    <p className="font-semibold text-stone-900">{formatPrice(rental.totalDueIdr)}</p>
                    <p className="text-[11px] text-stone-500">
                      Paid: {formatPrice(draft.amountPaidIdr)}
                    </p>
                  </div>

                  <div className="lg:col-span-3 min-w-0">
                    <p className={`text-[11px] uppercase font-semibold ${statusTone}`}>
                      {RENTAL_STATUS_LABEL[rental.status] || rental.status}
                    </p>
                    {rental.autoExpired && rental.status === 'cancelled' ? (
                      <p className="text-[11px] text-red-700">Auto-expired (24h unpaid)</p>
                    ) : (rental.status === 'pending_payment' ||
                        rental.status === 'awaiting_payment') &&
                      rental.paymentStatus === 'unpaid' &&
                      !rental.proofUrl &&
                      rental.paymentExpiresAt ? (
                      <p className="text-[11px] text-amber-800 truncate">
                        Due: {formatDateTime(rental.paymentExpiresAt)}
                      </p>
                    ) : (
                      <p className="text-[11px] text-stone-500 truncate">
                        {RENTAL_PAYMENT_STATUS_LABEL[rental.paymentStatus] || rental.paymentStatus} · Deposit: {rental.depositStatus}
                      </p>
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
                  <div className="border-t border-stone-200 p-4 sm:p-5 space-y-5 bg-white">
                    <div className="flex flex-wrap items-start justify-between gap-2 text-[11px] text-stone-600">
                      <p className="tabular-nums">
                        <strong>{rental.rentalCode}</strong> · Requested {formatDateTime(rental.createdAt)} · Fee {formatPrice(rental.rentalFeeIdr)} · Deposit {formatPrice(rental.securityDepositIdr)} · Ship {formatPrice(rental.shippingCostIdr)}
                      </p>
                      <p className="tabular-nums font-medium text-emerald-800">
                        Paid: {formatPrice(draft.amountPaidIdr)} · Remaining: {formatPrice(remainingIdr)}
                      </p>
                    </div>

                {/* Logistics & Transfer Proof */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#FBF9F5] border border-stone-200 p-3.5">
                  <div className="space-y-1">
                    <p className="text-[11px] uppercase tracking-wider text-stone-500 font-semibold">
                      Event & Delivery Address
                    </p>
                    <p className="text-stone-800">{rental.eventType || 'Not specified'}</p>
                    <p className="text-stone-600">
                      {RENTAL_SHIPPING_MODE_LABEL[draft.shippingMode]} · {rental.destinationCity}
                    </p>
                    {rental.deliveryAddress && (
                      <p className="text-stone-600">{rental.deliveryAddress}</p>
                    )}
                    {rental.notes && (
                      <p className="text-stone-500 italic pt-1">“{rental.notes}”</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] uppercase tracking-wider text-stone-500 font-semibold">
                      Bank Transfer Proof & Verification
                    </p>
                    {rental.proofUrl ? (
                      <div className="flex items-center gap-3">
                        <a href={rental.proofUrl} target="_blank" rel="noreferrer">
                          <img
                            src={rental.proofUrl}
                            alt={`Proof for ${rental.rentalCode}`}
                            className="w-16 h-16 object-cover border border-stone-300 bg-white"
                          />
                        </a>
                        <div className="space-y-0.5">
                          <a
                            href={rental.proofUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#1E3A8A] font-medium hover:underline block"
                          >
                            Open Transfer Proof
                          </a>
                          {rental.proofUploadedAt && (
                            <p className="text-[11px] text-stone-500">
                              Uploaded {formatDateTime(rental.proofUploadedAt)}
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-stone-500">No transfer proof uploaded yet.</p>
                    )}
                    {rental.verifiedBy && (
                      <p className="text-[11px] text-emerald-800">
                        Verified by <strong>{rental.verifiedBy}</strong>
                        {rental.verifiedAt ? ` on ${formatDateTime(rental.verifiedAt)}` : ''}
                      </p>
                    )}
                  </div>
                </div>

                {/* Status, Payment & Flexible DP Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Order Status</label>
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        updateDraft(rental, { status: e.target.value as RentalStatus })
                      }
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                    >
                      {RENTAL_STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {RENTAL_STATUS_LABEL[status] || status}
                        </option>
                      ))}
                      {!RENTAL_STATUS_OPTIONS.includes(draft.status) && (
                        <option value={draft.status}>
                          {RENTAL_STATUS_LABEL[draft.status] || draft.status}
                        </option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Payment Status</label>
                    <select
                      value={draft.paymentStatus}
                      onChange={(e) => {
                        const nextPay = e.target.value as RowDraft['paymentStatus'];
                        const patch: Partial<RowDraft> = { paymentStatus: nextPay };
                        if (nextPay === 'paid') {
                          patch.amountPaidIdr = rental.totalDueIdr;
                          patch.status = draft.status === 'pending_payment' ? 'paid_in_full' : draft.status;
                          if (rental.securityDepositIdr > 0 && draft.depositStatus === 'pending') {
                            patch.depositStatus = 'held';
                          }
                        } else if (nextPay === 'dp_paid') {
                          patch.paymentStage = 'dp';
                          patch.status = draft.status === 'pending_payment' ? 'dp_confirmed' : draft.status;
                        } else if (nextPay === 'unpaid') {
                          patch.amountPaidIdr = 0;
                        }
                        updateDraft(rental, patch);
                      }}
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                    >
                      {Object.entries(RENTAL_PAYMENT_STATUS_LABEL).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">
                      Amount Paid (IDR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={rental.totalDueIdr}
                      value={draft.amountPaidIdr}
                      onChange={(e) =>
                        updateDraft(rental, { amountPaidIdr: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs tabular-nums focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">
                      Balance Due Date (DP)
                    </label>
                    <input
                      type="date"
                      value={draft.balanceDueDate}
                      onChange={(e) => updateDraft(rental, { balanceDueDate: e.target.value })}
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Payment Stage</label>
                    <select
                      value={draft.paymentStage}
                      onChange={(e) =>
                        updateDraft(rental, { paymentStage: e.target.value as RentalPaymentStage })
                      }
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                    >
                      <option value="dp">Down Payment (DP)</option>
                      <option value="full">Full Payment</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Security Deposit</label>
                    <select
                      value={draft.depositStatus}
                      onChange={(e) =>
                        updateDraft(rental, {
                          depositStatus: e.target.value as RowDraft['depositStatus'],
                        })
                      }
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                    >
                      <option value="pending">Pending</option>
                      <option value="held">Held</option>
                      <option value="refunded">Refunded</option>
                      <option value="forfeited">Forfeited</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Shipping Mode</label>
                    <select
                      value={draft.shippingMode}
                      onChange={(e) =>
                        updateDraft(rental, { shippingMode: e.target.value as RentalShippingMode })
                      }
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                    >
                      <option value="self_courier">Gallery Courier / Van</option>
                      <option value="external_cargo">External Fragile Cargo</option>
                      <option value="pickup">Studio Self-Pickup</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">
                      Courier / Driver Name
                    </label>
                    <input
                      type="text"
                      value={draft.courierName}
                      onChange={(e) => updateDraft(rental, { courierName: e.target.value })}
                      placeholder="e.g. Gallery Van / JNE Trucking"
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">
                      Tracking Code / Resi
                    </label>
                    <input
                      type="text"
                      value={draft.trackingCode}
                      onChange={(e) => updateDraft(rental, { trackingCode: e.target.value })}
                      placeholder="Optional resi or plate no."
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">
                      ETA / Handover Schedule
                    </label>
                    <input
                      type="text"
                      value={draft.etaText}
                      onChange={(e) => updateDraft(rental, { etaText: e.target.value })}
                      placeholder="e.g. 24 Dec, 14:00 WIB"
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-stone-500 mb-1">Tracking Notes</label>
                    <input
                      type="text"
                      value={draft.trackingNotes}
                      onChange={(e) => updateDraft(rental, { trackingNotes: e.target.value })}
                      placeholder="Packing note, driver contact, or handover instructions..."
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                </div>

                {/* Inspection Photos (Pre-Ship & Return) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-stone-100">
                  {(['pre_ship', 'return'] as const).map((kind) => {
                    const photos =
                      kind === 'pre_ship' ? rental.preShipPhotos || [] : rental.returnPhotos || [];
                    const isUploading = uploadingKey === `${rental.id}:${kind}`;
                    return (
                      <div key={kind} className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[11px] uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                            <Camera className="w-3.5 h-3.5 text-[#1E3A8A]" />
                            {kind === 'pre_ship'
                              ? 'Pre-Ship Photos (Front / Back / Frame / Corner)'
                              : 'Return Inspection Photos'}
                          </span>
                          <label className="inline-flex items-center gap-1 border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-stone-50 shrink-0">
                            <Upload className="w-3 h-3" />
                            {isUploading ? 'Uploading...' : 'Add'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              multiple
                              className="hidden"
                              disabled={isUploading}
                              onChange={(e) => handleUploadInspectionPhoto(rental, kind, e)}
                            />
                          </label>
                        </div>
                        {photos.length === 0 ? (
                          <p className="text-[11px] text-stone-400">No photos uploaded yet.</p>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {photos.map((url) => (
                              <div key={url} className="relative group w-16 h-16 border border-stone-200">
                                <a href={url} target="_blank" rel="noreferrer">
                                  <img
                                    src={url}
                                    alt={`${kind} inspection`}
                                    className="w-full h-full object-cover"
                                  />
                                </a>
                                <button
                                  type="button"
                                  aria-label="Remove inspection photo"
                                  onClick={() => handleDeletePhoto(rental, kind, url)}
                                  className="absolute -top-1.5 -right-1.5 bg-red-700 text-white p-0.5 opacity-90 hover:opacity-100"
                                >
                                  <Trash2 className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Admin Notes + Save + WA/Email Confirmation Template */}
                <div className="space-y-3 pt-3 border-t border-stone-100">
                  <div className="flex flex-col sm:flex-row gap-3 items-end">
                    <div className="flex-1 w-full">
                      <label className="block text-[11px] text-stone-500 mb-1">
                        Admin Notes (Visible to renter)
                      </label>
                      <input
                        type="text"
                        value={draft.adminNotes}
                        onChange={(e) => updateDraft(rental, { adminNotes: e.target.value })}
                        placeholder="Payment instructions, deposit refund confirmation, or return checklist..."
                        className="w-full border border-stone-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={savingId === rental.id}
                      onClick={() => handleSave(rental)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 bg-[#1C1917] text-white px-5 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] disabled:opacity-40 transition-colors shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingId === rental.id ? 'Saving...' : 'Save Update'}
                    </button>
                  </div>

                  {/* Ready-to-send WA / Email Template */}
                  <div className="border border-stone-200 bg-[#FBF9F5] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-700">
                        Ready-to-Send Confirmation Message (WA / Email)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(rental.id, waMsg)}
                          className="inline-flex items-center gap-1 border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium hover:bg-stone-100"
                        >
                          {copiedId === rental.id ? (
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
                      </div>
                    </div>
                    <p className="text-[11px] text-stone-700 whitespace-pre-line leading-relaxed bg-white border border-stone-200 p-2.5">
                      {waMsg}
                    </p>
                  </div>
                </div>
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
