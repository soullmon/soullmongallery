import React, { useEffect, useState } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  MapPin,
  ShieldCheck,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../api';
import { useCurrency } from '../currency';
import type {
  Artwork,
  AuthSessionUser,
  RentalBooking,
  RentalPaymentStage,
  RentalQuote,
  RentalShippingMode,
  ShippingMethod,
  SystemSettings,
} from '../../shared/types';
import { ArtworkImage } from './ArtworkImage';

interface RentalBookingModalProps {
  open: boolean;
  artwork: Artwork | null;
  settings?: SystemSettings | null;
  user: AuthSessionUser | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onOpenPolicy?: (tab: 'terms' | 'privacy') => void;
  onCompleted: (rental: RentalBooking) => void;
}

const CITIES = [
  'Jabodetabek (Greater Jakarta)',
  'Java (Bandung / Surabaya / Yogyakarta)',
  'Bali & Nusa Tenggara',
  'Sumatra & Kalimantan',
  'Sulawesi & Eastern Indonesia',
  'International (DHL / Art Freight)',
];

const EVENT_TYPES = [
  'Home / Interior Styling',
  'Office / Lobby',
  'Exhibition / Gallery Loan',
  'Photo / Film Shoot',
  'Private Event',
];

function addDaysIso(baseDate: Date, days: number): string {
  const next = new Date(baseDate.getTime());
  next.setDate(next.getDate() + days);
  const y = next.getFullYear();
  const m = String(next.getMonth() + 1).padStart(2, '0');
  const d = String(next.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const RentalBookingModal: React.FC<RentalBookingModalProps> = ({
  open,
  artwork,
  settings,
  user,
  onClose,
  onRequireAuth,
  onOpenPolicy,
  onCompleted,
}) => {
  const { formatPrice } = useCurrency();
  const [bookedRanges, setBookedRanges] = useState<
    Array<{ startDate: string; endDate: string; status: string }>
  >([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [eventType, setEventType] = useState(EVENT_TYPES[0]);
  const [organization, setOrganization] = useState('');
  const [renterPhone, setRenterPhone] = useState('');
  const [shippingMode, setShippingMode] = useState<RentalShippingMode>('self_courier');
  const [paymentStage, setPaymentStage] = useState<RentalPaymentStage>('dp');
  const [destinationCity, setDestinationCity] = useState(CITIES[0]);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [quote, setQuote] = useState<RentalQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmedRental, setConfirmedRental] = useState<RentalBooking | null>(null);

  const [proofUploading, setProofUploading] = useState(false);
  const [proofError, setProofError] = useState('');
  const [copiedAccount, setCopiedAccount] = useState(false);

  const shippingMethod: ShippingMethod =
    shippingMode === 'pickup' ? 'self_pickup' : 'cargo_volumetric';
  const dpPercent = Math.max(10, Math.min(100, settings?.defaultRentalDpPercent ?? 50));
  const bankInfo = settings?.bankTransfer;

  useEffect(() => {
    if (!open || !artwork) return;
    const minDays = Math.max(1, artwork.rental?.minDays || 3);
    const defaultStart = addDaysIso(new Date(), 3);
    const defaultEnd = addDaysIso(new Date(), 3 + minDays);
    setStartDate(defaultStart);
    setEndDate(defaultEnd);
    setEventType(EVENT_TYPES[0]);
    setOrganization('');
    setRenterPhone('');
    setShippingMode('self_courier');
    setPaymentStage('dp');
    setDestinationCity(CITIES[0]);
    setDeliveryAddress('');
    setNotes('');
    setQuote(null);
    setQuoteError('');
    setSubmitError('');
    setConfirmedRental(null);
    setProofError('');
    setCopiedAccount(false);

    let active = true;
    api
      .getRentalAvailability(artwork.id)
      .then((res) => {
        if (active) setBookedRanges(res.bookedRanges || []);
      })
      .catch(() => {
        if (active) setBookedRanges([]);
      });
    return () => {
      active = false;
    };
  }, [open, artwork?.id]);

  useEffect(() => {
    if (!open || !artwork || !startDate || !endDate || confirmedRental) return;
    let active = true;
    setQuoteLoading(true);
    setQuoteError('');
    api
      .getRentalQuote({
        artworkId: artwork.id,
        startDate,
        endDate,
        shippingMethod,
        destinationCity,
      })
      .then((res) => {
        if (active) setQuote(res.quote);
      })
      .catch((err) => {
        if (active) {
          setQuote(null);
          setQuoteError(err instanceof Error ? err.message : 'Unable to calculate rental quote.');
        }
      })
      .finally(() => {
        if (active) setQuoteLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, artwork?.id, startDate, endDate, shippingMethod, destinationCity, confirmedRental]);

  if (!open || !artwork || !artwork.rental?.enabled) return null;

  const rental = artwork.rental;
  const estimatedDpIdr = quote ? Math.round((quote.totalDueIdr * dpPercent) / 100) : 0;

  const handleCopyAccount = async () => {
    if (!bankInfo?.accountNumber) return;
    try {
      await navigator.clipboard.writeText(bankInfo.accountNumber);
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 1800);
    } catch {
      // Clipboard may be unavailable inside some iframes
    }
  };

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !confirmedRental) return;
    setProofError('');
    setProofUploading(true);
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
      const res = await api.uploadRentalProof(confirmedRental.id, {
        fileName: file.name,
        mimeType: file.type,
        base64Data: dataUrl,
      });
      setConfirmedRental(res.rental);
      onCompleted(res.rental);
    } catch (err) {
      setProofError(err instanceof Error ? err.message : 'Failed to upload transfer proof.');
    } finally {
      setProofUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!quote) {
      setSubmitError(quoteError || 'Please select a valid rental date range first.');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await api.createRentalBooking({
        artworkId: artwork.id,
        startDate,
        endDate,
        shippingMethod,
        shippingMode,
        paymentStage,
        destinationCity,
        deliveryAddress: shippingMode === 'pickup' ? 'Studio Self-Pickup' : deliveryAddress,
        renterPhone,
        organization,
        eventType,
        notes,
      });
      setConfirmedRental(res.rental);
      onCompleted(res.rental);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit rental request.');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappDigits = (bankInfo?.whatsappNumber || '').replace(/\D/g, '');
  const transferDueNowIdr = confirmedRental
    ? confirmedRental.paymentStage === 'dp'
      ? Math.round((confirmedRental.totalDueIdr * dpPercent) / 100)
      : confirmedRental.totalDueIdr
    : 0;
  const waConfirmHref =
    confirmedRental && whatsappDigits
      ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
          `Hello soullmongallery, I just created rental booking ${confirmedRental.rentalCode} for "${confirmedRental.artworkTitle}" (${confirmedRental.startDate} to ${confirmedRental.endDate}). Payment option: ${
            confirmedRental.paymentStage === 'dp' ? `DP (${dpPercent}%)` : 'Full Payment'
          }.`
        )}`
      : '';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-2 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Request rental for ${artwork.title}`}
    >
      <div className="bg-white w-full max-w-3xl max-h-[94vh] overflow-y-auto border border-stone-300 relative my-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-stone-200 px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-stone-500 flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5 text-[#1E3A8A]" />
              Rent · Manual Bank Transfer
            </p>
            <h2 className="font-serif-display uppercase text-xl sm:text-2xl font-semibold text-stone-900">
              {artwork.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rental modal"
            className="p-2 border border-stone-200 text-stone-600 hover:bg-stone-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-6">
          {confirmedRental ? (
            <div className="space-y-5 text-xs">
              <div className="border border-emerald-200 bg-emerald-50 p-5 space-y-3">
                <div className="flex items-center gap-2 text-emerald-900 font-semibold text-sm uppercase">
                  <CheckCircle2 className="w-5 h-5" />
                  Booking Recorded — Pending Bank Transfer
                </div>
                <p className="text-stone-700 leading-relaxed">
                  Please transfer via bank transfer and upload your payment proof below (or from <strong>Authentic → My Artwork Rentals</strong> anytime). Our gallery team will verify your incoming transfer before confirming and preparing the artwork.
                </p>
                <div className="bg-white border border-emerald-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <span className="text-stone-500 block">Reference Code</span>
                    <strong className="text-stone-900">{confirmedRental.rentalCode}</strong>
                  </div>
                  <div>
                    <span className="text-stone-500 block">Rental Period</span>
                    <strong className="text-stone-900">
                      {confirmedRental.startDate} to {confirmedRental.endDate} ({confirmedRental.durationDays} days)
                    </strong>
                  </div>
                  <div>
                    <span className="text-stone-500 block">Total Estimate (Incl. Deposit)</span>
                    <strong className="text-stone-900 tabular-nums">
                      {formatPrice(confirmedRental.totalDueIdr)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-stone-500 block">
                      {confirmedRental.paymentStage === 'dp'
                        ? `Initial DP (${dpPercent}%)`
                        : 'Full Payment Due'}
                    </span>
                    <strong className="text-[#1E3A8A] tabular-nums">
                      {formatPrice(transferDueNowIdr)}
                    </strong>
                    {confirmedRental.balanceDueDate && (
                      <span className="block text-[11px] text-stone-500 mt-0.5">
                        Balance due by {confirmedRental.balanceDueDate}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Manual Bank Transfer Instructions */}
              <div className="border border-stone-200 bg-[#FBF9F5] p-5 space-y-3">
                <div className="flex items-center gap-2 text-stone-900 font-semibold uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4 text-[#1E3A8A]" />
                  Bank Transfer Account
                </div>
                {bankInfo?.accountNumber ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-stone-200 p-3">
                      <div>
                        <p className="text-[11px] uppercase text-stone-500">{bankInfo.bankName}</p>
                        <p className="text-base font-bold text-stone-900 tabular-nums tracking-wide">
                          {bankInfo.accountNumber}
                        </p>
                        <p className="text-stone-600">a/n {bankInfo.accountHolder}</p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyAccount}
                        className="inline-flex items-center gap-1.5 border border-stone-300 px-3 py-1.5 text-[11px] font-medium hover:bg-stone-100"
                      >
                        {copiedAccount ? (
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
                    {bankInfo.instructions && (
                      <p className="text-stone-600 whitespace-pre-line leading-relaxed">
                        {bankInfo.instructions}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-stone-600">
                    Bank account details will be sent by our gallery team shortly via WhatsApp or email ({settings?.orderEmail || 'order@soullmongallery.com'}). Include reference code <strong>{confirmedRental.rentalCode}</strong> in your transfer memo.
                  </p>
                )}
              </div>

              {/* Upload Proof */}
              <div className="border border-stone-200 p-5 space-y-3">
                <p className="font-semibold uppercase tracking-wider text-stone-900">
                  Upload Transfer Proof (Optional Now)
                </p>
                {confirmedRental.proofUrl ? (
                  <div className="flex flex-wrap items-center gap-4">
                    <img
                      src={confirmedRental.proofUrl}
                      alt="Uploaded transfer proof"
                      className="w-24 h-24 object-cover border border-stone-200"
                    />
                    <div className="space-y-1">
                      <p className="font-medium text-emerald-800">
                        Proof uploaded — awaiting gallery verification.
                      </p>
                      <a
                        href={confirmedRental.proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#1E3A8A] hover:underline"
                      >
                        View full image
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 border border-[#1C1917] bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer hover:bg-stone-100">
                      <Upload className="w-3.5 h-3.5" />
                      {proofUploading ? 'Uploading...' : 'Select Proof Image'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        disabled={proofUploading}
                        onChange={handleUploadProof}
                      />
                    </label>
                    {waConfirmHref && (
                      <a
                        href={waConfirmHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 border border-emerald-700 text-emerald-800 px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-emerald-50"
                      >
                        Confirm via WhatsApp
                      </a>
                    )}
                  </div>
                )}
                {proofError && <p className="text-red-700">{proofError}</p>}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="bg-[#1C1917] text-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A]"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6 text-xs">
              {/* Artwork Summary */}
              <div className="flex flex-col sm:flex-row gap-4 border border-stone-200 bg-[#FBF9F5] p-3 sm:p-4">
                <div className="w-full sm:w-28 aspect-[4/3] sm:aspect-square bg-stone-200 shrink-0 overflow-hidden">
                  <ArtworkImage
                    src={artwork.images[0]}
                    alt={artwork.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <p className="text-[11px] uppercase tracking-wider text-stone-500">
                    {artwork.accessionNumber} · {artwork.dimensions.label}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums text-stone-800">
                    <span>
                      <strong>Daily:</strong> {formatPrice(rental.dailyRateIdr)}
                    </span>
                    {typeof rental.weeklyRateIdr === 'number' && rental.weeklyRateIdr > 0 && (
                      <span>
                        <strong>Weekly:</strong> {formatPrice(rental.weeklyRateIdr)}
                      </span>
                    )}
                    {rental.monthlyRateIdr > 0 && (
                      <span>
                        <strong>Monthly:</strong> {formatPrice(rental.monthlyRateIdr)}
                      </span>
                    )}
                  </div>
                  <p className="text-stone-600 tabular-nums">
                    Refundable security deposit: <strong>{formatPrice(rental.securityDepositIdr)}</strong> · Min {rental.minDays} days / Max {rental.maxDays} days
                  </p>
                  {rental.notes && (
                    <p className="text-stone-500 leading-relaxed whitespace-pre-line">
                      {rental.notes}
                    </p>
                  )}
                </div>
              </div>

              {/* Booked ranges */}
              {bookedRanges.length > 0 && (
                <div className="border border-amber-200 bg-amber-50 p-3 space-y-1.5">
                  <p className="font-semibold text-amber-900">Already Reserved Dates</p>
                  <div className="flex flex-wrap gap-2">
                    {bookedRanges.map((range, idx) => (
                      <span
                        key={`${range.startDate}-${range.endDate}-${idx}`}
                        className="bg-white border border-amber-200 px-2 py-0.5 text-[11px] text-amber-900 tabular-nums"
                      >
                        {range.startDate} to {range.endDate}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Dates & Event Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-stone-600 font-medium mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    min={addDaysIso(new Date(), 1)}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full border border-stone-300 bg-white px-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 font-medium mb-1">Return Date</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    min={startDate || addDaysIso(new Date(), 2)}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full border border-stone-300 bg-white px-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 font-medium mb-1">Intended Use</label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                    className="w-full border border-stone-300 bg-white px-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    {EVENT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-stone-600 font-medium mb-1">
                    Company / Studio / Organization (Optional)
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="e.g. Kemang Design House"
                    className="w-full border border-stone-300 bg-white px-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>

              {/* Payment Plan */}
              <div className="space-y-2.5 border-t border-stone-200 pt-4">
                <p className="font-semibold uppercase tracking-wider text-stone-800">
                  Payment Plan (Manual Bank Transfer)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentStage('dp')}
                    className={`border p-3 text-left transition-colors ${
                      paymentStage === 'dp'
                        ? 'border-[#1E3A8A] bg-blue-50/40'
                        : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <p className="font-semibold text-stone-900">
                      Down Payment (DP {dpPercent}%)
                    </p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Reserve dates now; remaining balance due H-1 before delivery/pickup.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentStage('full')}
                    className={`border p-3 text-left transition-colors ${
                      paymentStage === 'full'
                        ? 'border-[#1E3A8A] bg-blue-50/40'
                        : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <p className="font-semibold text-stone-900">Full Payment (100%)</p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Settle rental fee, refundable deposit & delivery in one transfer.
                    </p>
                  </button>
                </div>
              </div>

              {/* Contact & Logistics */}
              <div className="space-y-3 border-t border-stone-200 pt-4">
                <p className="font-semibold uppercase tracking-wider text-stone-800">
                  Delivery Mode & Contact Details
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShippingMode('self_courier')}
                    className={`border p-3 text-left flex items-start gap-2 transition-colors ${
                      shippingMode === 'self_courier'
                        ? 'border-[#1E3A8A] bg-blue-50/40'
                        : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <Truck className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-stone-900">Gallery Courier</p>
                      <p className="text-[11px] text-stone-500">
                        Internal van / fragile in-city handling
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShippingMode('external_cargo')}
                    className={`border p-3 text-left flex items-start gap-2 transition-colors ${
                      shippingMode === 'external_cargo'
                        ? 'border-[#1E3A8A] bg-blue-50/40'
                        : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <Truck className="w-4 h-4 text-stone-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-stone-900">External Cargo</p>
                      <p className="text-[11px] text-stone-500">
                        Out-of-city fragile freight
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShippingMode('pickup')}
                    className={`border p-3 text-left flex items-start gap-2 transition-colors ${
                      shippingMode === 'pickup'
                        ? 'border-[#1E3A8A] bg-blue-50/40'
                        : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <MapPin className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-stone-900">Self-Pickup</p>
                      <p className="text-[11px] text-stone-500">
                        Free collection at studio
                      </p>
                    </div>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-stone-600 font-medium mb-1">Phone / WhatsApp</label>
                    <input
                      type="tel"
                      required
                      value={renterPhone}
                      onChange={(e) => setRenterPhone(e.target.value)}
                      placeholder="+62 812 ..."
                      className="w-full border border-stone-300 bg-white px-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                  {shippingMode !== 'pickup' && (
                    <div>
                      <label className="block text-stone-600 font-medium mb-1">Destination Area</label>
                      <select
                        value={destinationCity}
                        onChange={(e) => setDestinationCity(e.target.value)}
                        className="w-full border border-stone-300 bg-white px-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
                      >
                        {CITIES.map((city) => (
                          <option key={city} value={city}>
                            {city}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {shippingMode !== 'pickup' && (
                  <div>
                    <label className="block text-stone-600 font-medium mb-1">Delivery Address</label>
                    <textarea
                      required
                      rows={2}
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Full street address, building / floor, and receiving contact"
                      className="w-full border border-stone-300 bg-white px-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-stone-600 font-medium mb-1">Notes (Optional)</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Installation wall details, preferred delivery window, or special handling..."
                    className="w-full border border-stone-300 bg-white px-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>

              {/* Server-calculated quote */}
              <div className="border border-stone-200 bg-[#FBF9F5] p-4 space-y-2 tabular-nums">
                <p className="font-semibold uppercase tracking-wider text-stone-800">
                  Rental Quote Summary
                </p>
                {quoteLoading ? (
                  <p className="text-stone-500">Calculating quote...</p>
                ) : quoteError ? (
                  <p className="text-red-700">{quoteError}</p>
                ) : quote ? (
                  <div className="space-y-1.5 text-stone-700">
                    <div className="flex justify-between">
                      <span>
                        Rental Fee ({quote.durationDays} day{quote.durationDays === 1 ? '' : 's'} · {quote.billingMode} rate)
                      </span>
                      <span className="font-medium text-stone-900">{formatPrice(quote.rentalFeeIdr)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Refundable Security Deposit</span>
                      <span className="font-medium text-stone-900">
                        {formatPrice(quote.securityDepositIdr)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>
                        {shippingMode === 'pickup' ? 'Studio Self-Pickup' : 'Estimated Delivery'}
                      </span>
                      <span className="font-medium text-stone-900">
                        {formatPrice(quote.shippingCostIdr)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-stone-300 text-sm font-semibold text-stone-900">
                      <span>Total Estimate</span>
                      <span>{formatPrice(quote.totalDueIdr)}</span>
                    </div>
                    {paymentStage === 'dp' && (
                      <div className="flex justify-between text-xs font-semibold text-[#1E3A8A]">
                        <span>Estimated DP ({dpPercent}%) due to book</span>
                        <span>{formatPrice(estimatedDpIdr)}</span>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {submitError && (
                <div className="border border-red-200 bg-red-50 px-3 py-2 text-red-800">
                  {submitError}
                </div>
              )}

              {!user ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-stone-200 bg-stone-50 p-4">
                  <p className="text-stone-700">
                    Sign in to your collector account to create a booking, view transfer instructions, and upload proof.
                  </p>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="bg-[#1C1917] text-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] shrink-0"
                  >
                    Sign In to Request
                  </button>
                </div>
              ) : (
                <div className="space-y-3 pt-2 border-t border-stone-200">
                  {onOpenPolicy && (
                    <p className="text-[11px] text-stone-500">
                      By submitting this rental request, you agree to our{' '}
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
                  <div className="flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={onClose}
                      className="border border-stone-300 px-4 py-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || quoteLoading || !quote}
                      className="bg-[#1C1917] text-white px-6 py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] disabled:opacity-40 transition-colors"
                    >
                      {submitting ? 'Creating Booking...' : 'Create Booking & See Transfer Info'}
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
