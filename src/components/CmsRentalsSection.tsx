import React, { useState } from 'react';
import { CalendarDays, Save } from 'lucide-react';
import { api } from '../api';
import { formatDateTime, RENTAL_STATUS_LABEL } from '../assets';
import { useCurrency } from '../currency';
import type { RentalBooking, RentalStatus } from '../../shared/types';

interface CmsRentalsSectionProps {
  rentals: RentalBooking[];
  onUpdated: (message: string) => void;
  onError: (message: string) => void;
}

interface RowDraft {
  status: RentalStatus;
  paymentStatus: 'unpaid' | 'paid' | 'refunded';
  depositStatus: 'pending' | 'held' | 'refunded' | 'forfeited';
  adminNotes: string;
}

const RENTAL_STATUS_OPTIONS: RentalStatus[] = [
  'pending_approval',
  'awaiting_payment',
  'active',
  'returned',
  'cancelled',
];

export const CmsRentalsSection: React.FC<CmsRentalsSectionProps> = ({
  rentals,
  onUpdated,
  onError,
}) => {
  const { formatPrice } = useCurrency();
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const getDraft = (rental: RentalBooking): RowDraft =>
    drafts[rental.id] || {
      status: rental.status,
      paymentStatus: rental.paymentStatus,
      depositStatus: rental.depositStatus,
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
        depositStatus: draft.depositStatus,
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

  return (
    <section className="bg-white border border-stone-200 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#1E3A8A]" />
            Artwork & Decor Rentals
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Review booking requests, verify payment and refundable security deposits, and update artwork rental status. Activating a booking automatically marks the piece as On Rental.
          </p>
        </div>
        <span className="text-xs font-medium text-stone-600 tabular-nums">
          {rentals.length} booking{rentals.length === 1 ? '' : 's'}
        </span>
      </div>

      {rentals.length === 0 ? (
        <div className="border border-stone-200 bg-[#FBF9F5] p-8 text-center text-xs text-stone-500">
          No rental bookings yet. Enable rental pricing on any artwork in Catalog & COA to start accepting bookings.
        </div>
      ) : (
        <div className="space-y-4">
          {rentals.map((rental) => {
            const draft = getDraft(rental);
            const dirty =
              draft.status !== rental.status ||
              draft.paymentStatus !== rental.paymentStatus ||
              draft.depositStatus !== rental.depositStatus ||
              draft.adminNotes !== (rental.adminNotes || '');

            return (
              <div
                key={rental.id}
                className="border border-stone-200 p-4 sm:p-5 space-y-4 text-xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-stone-100 pb-3">
                  <div className="space-y-1 min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-stone-500">
                      {rental.rentalCode} · Requested {formatDateTime(rental.createdAt)}
                    </p>
                    <h3 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
                      {rental.artworkTitle}
                    </h3>
                    <p className="text-stone-700">
                      <strong>Dates:</strong> {rental.startDate} to {rental.endDate} ({rental.durationDays}{' '}
                      day{rental.durationDays === 1 ? '' : 's'} · {rental.billingMode})
                    </p>
                  </div>

                  <div className="lg:text-right shrink-0 space-y-0.5 tabular-nums">
                    <p className="text-lg font-semibold text-stone-900">
                      {formatPrice(rental.totalDueIdr)}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Fee {formatPrice(rental.rentalFeeIdr)} · Deposit {formatPrice(rental.securityDepositIdr)}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Delivery {formatPrice(rental.shippingCostIdr)}
                    </p>
                    <p className="text-[11px] font-semibold uppercase text-[#1E3A8A]">
                      {RENTAL_STATUS_LABEL[rental.status] || rental.status}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-stone-700">
                  <div>
                    <p className="text-[11px] uppercase text-stone-400">Renter</p>
                    <p className="font-medium text-stone-900">{rental.renterName}</p>
                    <p className="text-stone-600">{rental.renterEmail}</p>
                    <p className="text-stone-600">{rental.renterPhone}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase text-stone-400">Use & Organization</p>
                    <p className="font-medium text-stone-900">{rental.eventType || 'Not specified'}</p>
                    {rental.organization && <p className="text-stone-600">{rental.organization}</p>}
                    {rental.notes && (
                      <p className="text-stone-500 mt-1 italic">“{rental.notes}”</p>
                    )}
                  </div>
                  <div>
                    <p className="text-[11px] uppercase text-stone-400">Logistics</p>
                    <p className="font-medium text-stone-900">
                      {rental.shippingMethod === 'self_pickup'
                        ? 'Studio Self-Pickup'
                        : `Art Freight (${rental.destinationCity})`}
                    </p>
                    {rental.deliveryAddress && (
                      <p className="text-stone-600">{rental.deliveryAddress}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-stone-100">
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Booking Status</label>
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        updateDraft(rental, { status: e.target.value as RentalStatus })
                      }
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                    >
                      {RENTAL_STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {RENTAL_STATUS_LABEL[status]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Payment Status</label>
                    <select
                      value={draft.paymentStatus}
                      onChange={(e) =>
                        updateDraft(rental, {
                          paymentStatus: e.target.value as RowDraft['paymentStatus'],
                        })
                      }
                      className="w-full border border-stone-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                    >
                      <option value="unpaid">Unpaid</option>
                      <option value="paid">Paid</option>
                      <option value="refunded">Refunded</option>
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
                  <div className="flex items-end">
                    <button
                      type="button"
                      disabled={savingId === rental.id || !dirty}
                      onClick={() => handleSave(rental)}
                      className="w-full inline-flex items-center justify-center gap-1.5 bg-[#1C1917] text-white px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] disabled:opacity-40 transition-colors"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingId === rental.id ? 'Saving...' : 'Save Update'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-stone-500 mb-1">
                    Admin Notes (Visible to renter)
                  </label>
                  <input
                    type="text"
                    value={draft.adminNotes}
                    onChange={(e) => updateDraft(rental, { adminNotes: e.target.value })}
                    placeholder="Pickup instructions, wire transfer details, or return inspection notes..."
                    className="w-full border border-stone-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
