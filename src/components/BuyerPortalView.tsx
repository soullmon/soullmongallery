import React, { useState } from 'react';
import { Bell, Award, MessageSquare, PackageCheck, ShieldCheck, Printer, CheckCircle2, CalendarDays, Upload } from 'lucide-react';
import { api } from '../api';
import {
  formatDateTime,
  RENTAL_PAYMENT_STATUS_LABEL,
  RENTAL_SHIPPING_MODE_LABEL,
  RENTAL_STATUS_LABEL,
} from '../assets';
import { useCurrency } from '../currency';
import type {
  Artwork,
  AuthSessionUser,
  DepositRecord,
  EditorialContent,
  Order,
  RentalBooking,
  SystemSettings,
  UserNotification,
} from '../../shared/types';

interface BuyerPortalViewProps {
  user: AuthSessionUser | null;
  artworks: Artwork[];
  editorial: EditorialContent;
  settings?: SystemSettings;
  deposits: DepositRecord[];
  orders: Order[];
  rentals?: RentalBooking[];
  notifications: UserNotification[];
  onRequireAuth: () => void;
  onMarkNotificationsRead: () => void;
  onSettleAuctionOrder: (order: Order, artwork: Artwork) => void;
  onRentalUpdated?: () => void;
}

export const BuyerPortalView: React.FC<BuyerPortalViewProps> = ({
  user,
  artworks,
  editorial,
  settings,
  deposits,
  orders,
  rentals = [],
  notifications,
  onRequireAuth,
  onMarkNotificationsRead,
  onSettleAuctionOrder,
  onRentalUpdated,
}) => {
  const { formatPrice } = useCurrency();
  const [certQuery, setCertQuery] = useState('COA-SG-2023-001');
  const [certResult, setCertResult] = useState<Awaited<ReturnType<typeof api.verifyCoa>> | null>(null);
  const [certError, setCertError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [uploadingProofId, setUploadingProofId] = useState<string | null>(null);
  const [proofError, setProofError] = useState('');
  const [uploadingOrderProofId, setUploadingOrderProofId] = useState<string | null>(null);
  const [orderProofError, setOrderProofError] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [savingCommentId, setSavingCommentId] = useState<string | null>(null);
  const [commentFeedback, setCommentFeedback] = useState<Record<string, string>>({});

  const handleSaveComment = async (orderId: string) => {
    setOrderProofError('');
    setSavingCommentId(orderId);
    try {
      const text = (commentDrafts[orderId] ?? '').trim();
      await api.saveOrderComment(orderId, text);
      setEditingCommentId(null);
      setCommentFeedback((prev) => ({
        ...prev,
        [orderId]: text ? 'Published to the Collectors page.' : 'Comment removed.',
      }));
      onRentalUpdated?.();
    } catch (err) {
      setOrderProofError(err instanceof Error ? err.message : 'Failed to save comment.');
    } finally {
      setSavingCommentId(null);
    }
  };

  const handleUploadOrderProof = async (
    orderId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOrderProofError('');
    setUploadingOrderProofId(orderId);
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
      await api.uploadOrderProof(orderId, {
        fileName: file.name,
        mimeType: file.type,
        base64Data: dataUrl,
      });
      onRentalUpdated?.();
    } catch (err) {
      setOrderProofError(err instanceof Error ? err.message : 'Failed to upload transfer proof.');
    } finally {
      setUploadingOrderProofId(null);
      e.target.value = '';
    }
  };

  const handleUploadRentalProof = async (
    rentalId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofError('');
    setUploadingProofId(rentalId);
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
      await api.uploadRentalProof(rentalId, {
        fileName: file.name,
        mimeType: file.type,
        base64Data: dataUrl,
      });
      onRentalUpdated?.();
    } catch (err) {
      setProofError(err instanceof Error ? err.message : 'Failed to upload transfer proof.');
    } finally {
      setUploadingProofId(null);
      e.target.value = '';
    }
  };

  const handleVerifyCoa = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);
    setCertError('');
    setCertResult(null);
    try {
      const res = await api.verifyCoa(certQuery);
      setCertResult(res);
    } catch (err) {
      setCertError(err instanceof Error ? err.message : 'Certificate not found.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-6 sm:py-10 space-y-8 sm:space-y-12">
      <div className="border-b border-stone-200 pb-5 sm:pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] sm:text-xs uppercase tracking-widest text-stone-500">
            {user ? 'Collector Portal, Tracking & Verification' : 'Archive & Authenticity'}
          </p>
          <h1 className="font-serif-display uppercase text-2xl sm:text-3xl font-semibold text-stone-900 mt-1">
            {user
              ? 'Orders, Rentals, Deposits & Notifications'
              : 'Certificate of Authenticity Verification'}
          </h1>
        </div>
      </div>

      {/* Buyer Authenticated Workspace */}
      {user && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Notifications & Bid Bond Deposits */}
          <div className="lg:col-span-5 space-y-6 sm:space-y-8">
            <section className="bg-white border border-stone-200 p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h2 className="font-semibold text-sm uppercase flex items-center gap-2 text-stone-900">
                  <Bell className="w-4 h-4 text-[#1E3A8A]" />
                  Auction & Order Notifications
                </h2>
                {notifications.some((n) => !n.read) && (
                  <button
                    type="button"
                    onClick={onMarkNotificationsRead}
                    className="text-xs text-[#1E3A8A] hover:underline"
                  >
                    Mark as Read
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <p className="text-xs text-stone-500">No recent notifications.</p>
              ) : (
                <div className="divide-y divide-stone-200 max-h-80 overflow-y-auto">
                  {notifications.map((n) => (
                    <div key={n.id} className={`py-3 ${!n.read ? 'bg-blue-50/30 px-2 -mx-2' : ''}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-stone-900">{n.title}</span>
                        <span className="text-[11px] text-stone-500">
                          {formatDateTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 mt-1">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white border border-stone-200 p-4 sm:p-6 space-y-4">
              <h2 className="font-semibold text-sm uppercase flex items-center gap-2 text-stone-900 border-b border-stone-200 pb-3">
                <ShieldCheck className="w-4 h-4 text-[#1E3A8A]" />
                Bid Bond Deposit History
              </h2>

              {deposits.length === 0 ? (
                <p className="text-xs text-stone-500">
                  You have not placed any security deposit on an auction session yet.
                </p>
              ) : (
                <div className="divide-y divide-stone-200">
                  {deposits.map((dep) => (
                    <div key={dep.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-stone-900 truncate">{dep.artworkTitle}</p>
                        <p className="text-stone-500 mt-0.5 truncate">{dep.paymentRef}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-sans tabular-nums font-semibold text-stone-900">
                          {formatPrice(dep.amount)}
                        </p>
                        <p className="uppercase text-[11px] font-medium text-stone-600 mt-0.5">
                          {dep.status}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right: Orders & Fulfillment + Rentals */}
          <div className="lg:col-span-7 space-y-6 sm:space-y-8">
            <section className="bg-white border border-stone-200 p-4 sm:p-6 space-y-5">
              <h2 className="font-semibold text-sm uppercase flex items-center gap-2 text-stone-900 border-b border-stone-200 pb-3">
                <PackageCheck className="w-4 h-4 text-[#1E3A8A]" />
                Orders & Shipment Tracking
              </h2>

              {orderProofError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                  {orderProofError}
                </p>
              )}

              {orders.length === 0 ? (
                <p className="text-sm text-stone-500">
                  No direct purchase orders or auction wins recorded yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {orders.map((order) => {
                    const art = artworks.find((a) => a.id === order.artworkId);
                    const paidIdr =
                      order.amountPaidIdr ?? (order.paymentStatus === 'paid' ? order.totalAmount : 0);
                    const remainingIdr =
                      order.remainingBalanceIdr ?? Math.max(0, order.totalAmount - paidIdr);
                    const modeKey =
                      order.shippingMode ||
                      (order.shippingMethod === 'self_pickup' ? 'pickup' : 'self_courier');
                    const needsPayment =
                      order.paymentStatus === 'pending' || order.paymentStatus === 'dp_paid';
                    const paymentLabel: Record<Order['paymentStatus'], string> = {
                      pending: 'Pending',
                      dp_paid: 'DP Confirmed',
                      paid: 'Paid in Full',
                      failed: 'Failed',
                      refunded: 'Refunded',
                    };
                    const fulfillmentLabel: Record<Order['fulfillmentStatus'], string> = {
                      awaiting_payment: 'Awaiting Payment',
                      crating: 'Wooden Crating',
                      packed: 'Packed',
                      ready_for_pickup: 'Ready for Pickup',
                      shipped: 'Shipped',
                      completed: 'Completed',
                    };
                    return (
                      <div key={order.id} className="border border-stone-200 p-4 sm:p-5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3 border-b border-stone-100 pb-3">
                          <div className="min-w-0">
                            <p className="text-xs text-stone-500">
                              {order.orderCode} · {order.type === 'auction_win' ? 'Auction Win' : 'Direct Purchase'} · {formatDateTime(order.createdAt)}
                            </p>
                            <h3 className="font-serif-display uppercase text-lg sm:text-xl font-semibold text-stone-900 mt-0.5">
                              {order.artworkTitle}
                            </h3>
                            {order.selectedFrame && (
                              <p className="text-xs text-stone-600 mt-0.5 tabular-nums">
                                Frame: {order.selectedFrame.name}
                                {(order.framePrice || 0) > 0
                                  ? ` (+${formatPrice(order.framePrice || 0)})`
                                  : ' (Included)'}
                              </p>
                            )}
                          </div>
                          <div className="sm:text-right shrink-0 tabular-nums">
                            <p className="font-sans text-base sm:text-lg font-semibold text-stone-900">
                              {formatPrice(order.totalAmount)}
                            </p>
                            <p className="text-xs font-medium text-[#1E3A8A]">
                              {paymentLabel[order.paymentStatus] || order.paymentStatus} ·{' '}
                              {fulfillmentLabel[order.fulfillmentStatus] || order.fulfillmentStatus}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-stone-600 tabular-nums">
                          <div>
                            <strong>Paid:</strong> {formatPrice(paidIdr)}
                            {order.paymentStage === 'dp' ? ' (DP Plan)' : ''}
                          </div>
                          {remainingIdr > 0 && (
                            <div className="text-amber-900 font-medium">
                              <strong>Remaining:</strong> {formatPrice(remainingIdr)}
                              {order.balanceDueDate ? ` (due ${order.balanceDueDate})` : ''}
                            </div>
                          )}
                          <div>
                            <strong>Delivery:</strong> {RENTAL_SHIPPING_MODE_LABEL[modeKey]}
                            {order.courierName ? ` — ${order.courierName}` : ''}
                          </div>
                          <div>
                            <strong>Tracking / Schedule:</strong>{' '}
                            {order.trackingNumber ||
                              (order.shippingDetails.pickupDate
                                ? `${order.shippingDetails.pickupDate} (${order.shippingDetails.pickupSlot})`
                                : 'Awaiting crating & dispatch')}
                          </div>
                          {order.etaText && (
                            <div className="sm:col-span-2 text-stone-700">
                              <strong>ETA:</strong> {order.etaText}
                            </div>
                          )}
                        </div>

                        {needsPayment && settings?.bankTransfer?.accountNumber && (
                          <div className="text-xs bg-[#FBF9F5] border border-stone-200 px-3 py-2 text-stone-700 space-y-1">
                            <p>
                              <strong>Bank Transfer:</strong> {settings.bankTransfer.bankName}{' '}
                              <span className="tabular-nums font-semibold">
                                {settings.bankTransfer.accountNumber}
                              </span>{' '}
                              (a/n {settings.bankTransfer.accountHolder})
                            </p>
                            {!order.proofUrl && order.paymentExpiresAt && (
                              <p className="text-[11px] text-amber-800">
                                Upload transfer proof before{' '}
                                <strong className="tabular-nums">
                                  {formatDateTime(order.paymentExpiresAt)}
                                </strong>{' '}
                                to keep this artwork reserved.
                              </p>
                            )}
                          </div>
                        )}
                        {order.autoExpired && order.paymentStatus === 'failed' && (
                          <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                            This order expired after 24 hours without a transfer proof. The artwork has been released.
                          </p>
                        )}

                        {order.trackingNotes && (
                          <p className="text-xs text-stone-600">
                            <strong>Delivery Note:</strong> {order.trackingNotes}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          {order.paymentStatus === 'pending' && art && (
                            <button
                              type="button"
                              onClick={() => onSettleAuctionOrder(order, art)}
                              className="bg-[#1E3A8A] text-white px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#1C1917]"
                            >
                              Complete Settlement & Shipping
                            </button>
                          )}
                          {order.proofUrl && (
                            <a
                              href={order.proofUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-medium text-[#1E3A8A] hover:underline"
                            >
                              View Uploaded Proof
                            </a>
                          )}
                          {needsPayment && (
                            <label className="inline-flex items-center gap-1.5 border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-800 cursor-pointer hover:bg-stone-50">
                              <Upload className="w-3.5 h-3.5" />
                              {uploadingOrderProofId === order.id
                                ? 'Uploading...'
                                : order.proofUrl
                                  ? 'Replace Transfer Proof'
                                  : 'Upload Transfer Proof'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                disabled={uploadingOrderProofId === order.id}
                                onChange={(e) => handleUploadOrderProof(order.id, e)}
                              />
                            </label>
                          )}
                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-1.5 border border-stone-300 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                          >
                            <Printer className="w-3.5 h-3.5" /> Print Summary
                          </button>
                        </div>

                        {(order.preShipPhotos?.length || 0) > 0 && (
                          <div className="pt-2 border-t border-stone-100 space-y-1.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                              Pre-Shipment Condition Photos
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {order.preShipPhotos!.map((url) => (
                                <a key={url} href={url} target="_blank" rel="noreferrer">
                                  <img
                                    src={url}
                                    alt="Pre-shipment condition"
                                    className="w-16 h-16 object-cover border border-stone-200 hover:border-[#1E3A8A]"
                                  />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {order.paymentStatus === 'paid' && (
                          <div className="pt-3 border-t border-stone-100 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                                <MessageSquare className="w-3.5 h-3.5 text-[#1E3A8A]" />
                                Your Collector Comment
                              </p>
                              {editingCommentId !== order.id && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCommentDrafts((prev) => ({
                                      ...prev,
                                      [order.id]: order.buyerComment || '',
                                    }));
                                    setEditingCommentId(order.id);
                                  }}
                                  className="text-[11px] font-medium text-[#1E3A8A] hover:underline"
                                >
                                  {order.buyerComment ? 'Edit Comment' : 'Write a Comment'}
                                </button>
                              )}
                            </div>

                            {editingCommentId === order.id ? (
                              <div className="space-y-2">
                                <textarea
                                  rows={2}
                                  maxLength={400}
                                  value={commentDrafts[order.id] ?? ''}
                                  onChange={(e) =>
                                    setCommentDrafts((prev) => ({
                                      ...prev,
                                      [order.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Share your impression of this artwork — it will appear on the Collectors page..."
                                  className="w-full border border-stone-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={savingCommentId === order.id}
                                    onClick={() => handleSaveComment(order.id)}
                                    className="bg-[#1C1917] text-white px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] disabled:opacity-50"
                                  >
                                    {savingCommentId === order.id
                                      ? 'Saving...'
                                      : 'Save to Collectors'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingCommentId(null)}
                                    className="border border-stone-300 px-3 py-1.5 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : order.buyerComment ? (
                              <p className="text-xs italic text-stone-700 bg-[#FBF9F5] border-l-2 border-[#1E3A8A]/40 px-3 py-2">
                                “{order.buyerComment}”
                              </p>
                            ) : (
                              <p className="text-[11px] text-stone-500">
                                Share a short note about this piece to display on the public Collectors page.
                              </p>
                            )}

                            {commentFeedback[order.id] && (
                              <p className="text-[11px] text-emerald-800">
                                {commentFeedback[order.id]}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="bg-white border border-stone-200 p-4 sm:p-6 space-y-5">
              <h2 className="font-semibold text-sm uppercase flex items-center gap-2 text-stone-900 border-b border-stone-200 pb-3">
                <CalendarDays className="w-4 h-4 text-[#1E3A8A]" />
                My Artwork Rentals
              </h2>

              {proofError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                  {proofError}
                </p>
              )}

              {rentals.length === 0 ? (
                <p className="text-sm text-stone-500">
                  No artwork or decor rentals requested yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {rentals.map((rental) => {
                    const paidIdr = rental.amountPaidIdr ?? (rental.paymentStatus === 'paid' ? rental.totalDueIdr : 0);
                    const remainingIdr = rental.remainingBalanceIdr ?? Math.max(0, rental.totalDueIdr - paidIdr);
                    const modeKey =
                      rental.shippingMode ||
                      (rental.shippingMethod === 'self_pickup' ? 'pickup' : 'self_courier');
                    const needsPayment = rental.paymentStatus === 'unpaid' || rental.paymentStatus === 'dp_paid';
                    return (
                      <div key={rental.id} className="border border-stone-200 p-4 sm:p-5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-stone-100 pb-3">
                          <div className="min-w-0">
                            <p className="text-xs text-stone-500">
                              {rental.rentalCode} · {rental.startDate} to {rental.endDate} ({rental.durationDays} days)
                            </p>
                            <h3 className="font-serif-display uppercase text-lg sm:text-xl font-semibold text-stone-900 mt-0.5">
                              {rental.artworkTitle}
                            </h3>
                          </div>
                          <div className="sm:text-right shrink-0 tabular-nums">
                            <p className="font-sans text-base sm:text-lg font-semibold text-stone-900">
                              {formatPrice(rental.totalDueIdr)}
                            </p>
                            <p className="text-xs font-medium text-[#1E3A8A]">
                              {RENTAL_STATUS_LABEL[rental.status] || rental.status}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-stone-600 tabular-nums">
                          <div>
                            <strong>Payment:</strong>{' '}
                            {RENTAL_PAYMENT_STATUS_LABEL[rental.paymentStatus] || rental.paymentStatus}{' '}
                            · <strong>Paid:</strong> {formatPrice(paidIdr)}
                          </div>
                          <div>
                            <strong>Deposit:</strong> {rental.depositStatus} ({formatPrice(rental.securityDepositIdr)})
                          </div>
                          {remainingIdr > 0 && (
                            <div className="text-amber-900 font-medium">
                              <strong>Remaining:</strong> {formatPrice(remainingIdr)}
                              {rental.balanceDueDate ? ` (due ${rental.balanceDueDate})` : ''}
                            </div>
                          )}
                          <div>
                            <strong>Delivery:</strong> {RENTAL_SHIPPING_MODE_LABEL[modeKey]}
                            {rental.courierName ? ` — ${rental.courierName}` : ''}
                          </div>
                          {(rental.trackingCode || rental.etaText) && (
                            <div className="sm:col-span-2 text-stone-700">
                              {rental.trackingCode && (
                                <>
                                  <strong>Tracking:</strong> {rental.trackingCode}{' '}
                                </>
                              )}
                              {rental.etaText && (
                                <>
                                  <strong>ETA:</strong> {rental.etaText}
                                </>
                              )}
                            </div>
                          )}
                        </div>

                        {needsPayment && settings?.bankTransfer?.accountNumber && (
                          <div className="text-xs bg-[#FBF9F5] border border-stone-200 px-3 py-2 text-stone-700 space-y-1">
                            <p>
                              <strong>Bank Transfer:</strong> {settings.bankTransfer.bankName}{' '}
                              <span className="tabular-nums font-semibold">
                                {settings.bankTransfer.accountNumber}
                              </span>{' '}
                              (a/n {settings.bankTransfer.accountHolder})
                            </p>
                            {!rental.proofUrl && rental.paymentExpiresAt && (
                              <p className="text-[11px] text-amber-800">
                                Upload transfer proof before{' '}
                                <strong className="tabular-nums">
                                  {formatDateTime(rental.paymentExpiresAt)}
                                </strong>{' '}
                                to keep these rental dates reserved.
                              </p>
                            )}
                          </div>
                        )}

                        {rental.trackingNotes && (
                          <p className="text-xs text-stone-600">
                            <strong>Delivery Note:</strong> {rental.trackingNotes}
                          </p>
                        )}

                        {rental.adminNotes && (
                          <p className="text-xs text-stone-700 bg-[#FBF9F5] border border-stone-200 px-3 py-2">
                            <strong>Gallery Note:</strong> {rental.adminNotes}
                          </p>
                        )}

                        {/* Proof Upload / Preview */}
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          {rental.proofUrl && (
                            <a
                              href={rental.proofUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-medium text-[#1E3A8A] hover:underline"
                            >
                              View Uploaded Proof
                            </a>
                          )}
                          {needsPayment && (
                            <label className="inline-flex items-center gap-1.5 border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 cursor-pointer hover:bg-stone-50">
                              <Upload className="w-3.5 h-3.5" />
                              {uploadingProofId === rental.id
                                ? 'Uploading...'
                                : rental.proofUrl
                                  ? 'Replace Transfer Proof'
                                  : 'Upload Transfer Proof'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                disabled={uploadingProofId === rental.id}
                                onChange={(e) => handleUploadRentalProof(rental.id, e)}
                              />
                            </label>
                          )}
                        </div>

                        {/* Pre-ship condition inspection photos */}
                        {(rental.preShipPhotos?.length || 0) > 0 && (
                          <div className="pt-2 border-t border-stone-100 space-y-1.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                              Pre-Shipment Condition Photos
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {rental.preShipPhotos!.map((url) => (
                                <a key={url} href={url} target="_blank" rel="noreferrer">
                                  <img
                                    src={url}
                                    alt="Pre-shipment condition"
                                    className="w-16 h-16 object-cover border border-stone-200 hover:border-[#1E3A8A]"
                                  />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Public COA Verification + Curatorial Note */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 pt-2 sm:pt-4">
        <section className="lg:col-span-6 bg-white border border-stone-200 p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-stone-200 pb-3">
            <Award className="w-4 h-4 text-[#9A3412]" />
            <h2 className="font-semibold text-sm uppercase text-stone-900">
              Certificate of Authenticity (COA) Verification
            </h2>
          </div>

          <form onSubmit={handleVerifyCoa} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={certQuery}
              onChange={(e) => setCertQuery(e.target.value)}
              placeholder="Enter COA number (e.g. COA-SG-2023-001)"
              className="flex-1 min-w-0 border border-stone-300 px-3 py-2 text-xs focus:outline-none focus:border-[#1E3A8A]"
            />
            <button
              type="submit"
              disabled={verifying}
              className="bg-[#1C1917] text-white px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] shrink-0"
            >
              {verifying ? 'Checking...' : 'Verify'}
            </button>
          </form>

          {certError && <p className="text-xs text-red-700">{certError}</p>}

          {certResult && (
            <div className="bg-[#FBF9F5] border border-stone-200 p-4 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 text-emerald-800 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Verified in soullmongallery Archive
              </div>
              <p>
                <strong>Artwork:</strong> {certResult.title} ({certResult.year})
              </p>
              <p>
                <strong>Medium & Dimensions:</strong> {certResult.medium} · {certResult.dimensions}
              </p>
              <p className="text-stone-600 break-all">
                Hash: {certResult.coa.verificationHash}
              </p>
            </div>
          )}
        </section>

        <section className="lg:col-span-6 bg-white border border-stone-200 p-4 sm:p-6 space-y-4">
          <h2 className="font-semibold text-sm uppercase text-stone-900 border-b border-stone-200 pb-3">
            Curatorial Note
          </h2>
          <p className="text-xs text-stone-700 leading-relaxed whitespace-pre-wrap">
            {editorial.curatorialNote ||
              'Every work at soullmongallery originates from physical material exploration in our South Jakarta studio.'}
          </p>
        </section>
      </div>

      {!user && (
        <div className="bg-white border border-stone-200 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs sm:text-sm text-stone-600">
            Have a collector account? Sign in to track orders, artwork rentals, auction deposits, and notifications.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="w-full sm:w-auto bg-[#1C1917] text-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] shrink-0"
          >
            Sign In
          </button>
        </div>
      )}
    </div>
  );
};
