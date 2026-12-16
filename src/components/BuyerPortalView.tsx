import React, { useState } from 'react';
import { Bell, Award, PackageCheck, ShieldCheck, Printer, CheckCircle2, UserCircle, LogOut } from 'lucide-react';
import { api } from '../api';
import { formatDateTime } from '../assets';
import { useCurrency } from '../currency';
import type {
  Artwork,
  AuthSessionUser,
  DepositRecord,
  EditorialContent,
  Order,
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
  notifications: UserNotification[];
  onRequireAuth: () => void;
  onSignOut: () => void;
  onMarkNotificationsRead: () => void;
  onSettleAuctionOrder: (order: Order, artwork: Artwork) => void;
}

export const BuyerPortalView: React.FC<BuyerPortalViewProps> = ({
  user,
  artworks,
  editorial,
  settings,
  deposits,
  orders,
  notifications,
  onRequireAuth,
  onSignOut,
  onMarkNotificationsRead,
  onSettleAuctionOrder,
}) => {
  const { formatPrice } = useCurrency();
  const [certQuery, setCertQuery] = useState('COA-SG-2023-001');
  const [certResult, setCertResult] = useState<Awaited<ReturnType<typeof api.verifyCoa>> | null>(null);
  const [certError, setCertError] = useState('');
  const [verifying, setVerifying] = useState(false);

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
            Collector Portal, Tracking & Verification
          </p>
          <h1 className="font-serif-display uppercase text-2xl sm:text-3xl font-semibold text-stone-900 mt-1">
            Notifications, Deposits & Order History
          </h1>
          <p className="text-xs text-stone-500 mt-2 leading-relaxed">
            Orders & Acquisitions:{' '}
            <a
              href={`mailto:${settings?.orderEmail || 'order@soullmongallery.com'}`}
              className="text-stone-800 hover:underline break-all"
            >
              {settings?.orderEmail || 'order@soullmongallery.com'}
            </a>
            {' · '}Client Services & Partnerships:{' '}
            <a
              href={`mailto:${settings?.studioEmail || 'studio@soullmongallery.com'}`}
              className="text-stone-800 hover:underline break-all"
            >
              {settings?.studioEmail || 'studio@soullmongallery.com'}
            </a>
          </p>
        </div>
        {!user && (
          <button
            type="button"
            onClick={onRequireAuth}
            className="w-full sm:w-auto bg-[#1C1917] text-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A]"
          >
            Sign In
          </button>
        )}
      </div>

      {/* Buyer Authenticated Workspace */}
      {user ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Notifications & Bid Bond Deposits */}
          <div className="lg:col-span-5 space-y-6 sm:space-y-8">
            <section className="bg-white border border-stone-200 p-4 sm:p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 shrink-0 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center">
                  <UserCircle className="w-7 h-7" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] uppercase tracking-widest text-stone-500">Collector Account</p>
                  <h2 className="font-serif-display text-lg font-semibold text-stone-900 truncate">{user.name}</h2>
                  {user.alias && <p className="text-xs text-stone-600 truncate">{user.alias}</p>}
                  <p className="text-xs text-stone-500 truncate">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="shrink-0 inline-flex items-center gap-1.5 border border-stone-300 px-3 py-2 text-xs font-medium text-stone-700 hover:border-red-700 hover:text-red-700"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </section>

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

          {/* Right: Orders & Fulfillment */}
          <div className="lg:col-span-7">
            <section className="bg-white border border-stone-200 p-4 sm:p-6 space-y-5">
              <h2 className="font-semibold text-sm uppercase flex items-center gap-2 text-stone-900 border-b border-stone-200 pb-3">
                <PackageCheck className="w-4 h-4 text-[#1E3A8A]" />
                Orders & Shipment Tracking
              </h2>

              {orders.length === 0 ? (
                <p className="text-sm text-stone-500">
                  No direct purchase orders or auction wins recorded yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {orders.map((order) => {
                    const art = artworks.find((a) => a.id === order.artworkId);
                    return (
                      <div key={order.id} className="border border-stone-200 p-4 sm:p-5 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3 border-b border-stone-100 pb-3">
                          <div className="min-w-0">
                            <p className="text-xs text-stone-500">
                              {order.orderCode} · {formatDateTime(order.createdAt)}
                            </p>
                            <h3 className="font-serif-display uppercase text-lg sm:text-xl font-semibold text-stone-900 mt-0.5">
                              {order.artworkTitle}
                            </h3>
                          </div>
                          <div className="sm:text-right shrink-0">
                            <p className="font-sans tabular-nums text-base sm:text-lg font-semibold text-stone-900">
                              {formatPrice(order.totalAmount)}
                            </p>
                            <p className="text-xs font-medium text-[#1E3A8A]">
                              Payment: {order.paymentStatus} · Status: {order.fulfillmentStatus}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-stone-600">
                          <div>
                            <strong>Method:</strong>{' '}
                            {order.shippingMethod === 'self_pickup'
                              ? 'Studio Self-Pickup'
                              : `Art Freight (${order.shippingDetails.destinationCity})`}
                          </div>
                          <div>
                            <strong>Tracking / Schedule:</strong>{' '}
                            {order.trackingNumber ||
                              (order.shippingDetails.pickupDate
                                ? `${order.shippingDetails.pickupDate} (${order.shippingDetails.pickupSlot})`
                                : 'Awaiting crating & dispatch')}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-3 pt-1">
                          {order.paymentStatus === 'pending' && art && (
                            <button
                              type="button"
                              onClick={() => onSettleAuctionOrder(order, art)}
                              className="bg-[#1E3A8A] text-white px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#1C1917]"
                            >
                              Complete Settlement & Shipping
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-1.5 border border-stone-300 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                          >
                            <Printer className="w-3.5 h-3.5" /> Print Summary
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-stone-200 p-8 text-center space-y-3">
          <p className="text-sm text-stone-600">
            Please sign in to your collector account to view outbid alerts, bid bond refund status, and artwork shipment tracking.
          </p>
        </div>
      )}

      {/* Public COA Verification + Auction Rules */}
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
            Auction, Deposit & Shipping Terms
          </h2>
          <ol className="space-y-2.5 text-xs text-stone-700 list-decimal pl-4 leading-relaxed">
            {editorial.auctionRules.map((rule, idx) => (
              <li key={idx}>{rule}</li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
};
