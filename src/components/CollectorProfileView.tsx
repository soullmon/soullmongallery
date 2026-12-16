import React from 'react';
import { Bell, LogOut, PackageCheck, ShieldCheck, ShoppingBag, UserCircle } from 'lucide-react';
import { useCurrency } from '../currency';
import type {
  AuthSessionUser,
  DepositRecord,
  Order,
  UserNotification,
} from '../../shared/types';

interface CollectorProfileViewProps {
  user: AuthSessionUser | null;
  deposits: DepositRecord[];
  orders: Order[];
  notifications: UserNotification[];
  onRequireAuth: () => void;
  onSignOut: () => void;
  onOpenOrders: () => void;
  onOpenAuctions: () => void;
  onMarkNotificationsRead: () => void;
}

export const CollectorProfileView: React.FC<CollectorProfileViewProps> = ({
  user,
  deposits,
  orders,
  notifications,
  onRequireAuth,
  onSignOut,
  onOpenOrders,
  onOpenAuctions,
  onMarkNotificationsRead,
}) => {
  const { formatPrice } = useCurrency();

  if (!user) {
    return (
      <div className="max-w-[900px] mx-auto px-4 py-12">
        <div className="bg-white border border-stone-200 p-8 text-center space-y-4">
          <UserCircle className="w-10 h-10 mx-auto text-stone-400" />
          <h1 className="font-serif-display text-2xl font-semibold text-stone-900">Collector Profile</h1>
          <p className="text-sm text-stone-600">Sign in to view your collector profile and account activity.</p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="bg-[#1C1917] text-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wider"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const initial = user.name.trim().charAt(0).toUpperCase() || 'C';
  const unreadCount = notifications.filter((notification) => !notification.read).length;
  const heldDeposits = deposits.filter((deposit) => deposit.status === 'held');

  return (
    <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="bg-white border border-stone-200 p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 shrink-0 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center text-2xl font-serif-display">
              {initial}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-widest text-stone-500">Collector Profile</p>
              <h1 className="font-serif-display text-2xl sm:text-3xl font-semibold text-stone-900 truncate">
                {user.name}
              </h1>
              {user.alias && <p className="text-sm text-stone-600 truncate">{user.alias}</p>}
              <p className="text-xs text-stone-500 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center justify-center gap-2 border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700 hover:border-red-700 hover:text-red-700"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-stone-200 p-4">
          <PackageCheck className="w-4 h-4 text-[#1E3A8A] mb-2" />
          <p className="text-2xl font-serif-display font-semibold text-stone-900">{orders.length}</p>
          <p className="text-[11px] uppercase tracking-wider text-stone-500">Orders</p>
        </div>
        <div className="bg-white border border-stone-200 p-4">
          <ShieldCheck className="w-4 h-4 text-[#1E3A8A] mb-2" />
          <p className="text-2xl font-serif-display font-semibold text-stone-900">{heldDeposits.length}</p>
          <p className="text-[11px] uppercase tracking-wider text-stone-500">Held Deposits</p>
        </div>
        <div className="bg-white border border-stone-200 p-4">
          <Bell className="w-4 h-4 text-[#1E3A8A] mb-2" />
          <p className="text-2xl font-serif-display font-semibold text-stone-900">{unreadCount}</p>
          <p className="text-[11px] uppercase tracking-wider text-stone-500">Unread Notifications</p>
        </div>
        <button
          type="button"
          onClick={onOpenAuctions}
          className="bg-[#1C1917] text-white border border-[#1C1917] p-4 text-left hover:bg-[#1E3A8A]"
        >
          <ShoppingBag className="w-4 h-4 mb-2" />
          <p className="text-sm font-semibold">Browse Auctions</p>
          <p className="text-[11px] text-stone-300 mt-1">Open live auctions</p>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-stone-200 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <h2 className="text-sm font-semibold uppercase">Recent Notifications</h2>
            {unreadCount > 0 && (
              <button type="button" onClick={onMarkNotificationsRead} className="text-xs text-[#1E3A8A] hover:underline">
                Mark as Read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-stone-500">No notifications yet.</p>
          ) : (
            <div className="divide-y divide-stone-200">
              {notifications.slice(0, 5).map((notification) => (
                <div key={notification.id} className={`py-3 ${notification.read ? '' : 'bg-blue-50/40 px-2'}`}>
                  <p className="text-xs font-semibold text-stone-900">{notification.title}</p>
                  <p className="text-xs text-stone-600 mt-1">{notification.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-stone-200 p-5 space-y-4">
          <h2 className="text-sm font-semibold uppercase border-b border-stone-200 pb-3">Recent Orders</h2>
          {orders.length === 0 ? (
            <p className="text-xs text-stone-500">No orders have been placed yet.</p>
          ) : (
            <div className="divide-y divide-stone-200">
              {orders.slice(0, 4).map((order) => (
                <div key={order.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-stone-900 truncate">{order.artworkTitle}</p>
                    <p className="text-[11px] text-stone-500">{order.orderCode}</p>
                  </div>
                  <p className="text-xs font-semibold text-stone-900 whitespace-nowrap">
                    {formatPrice(order.totalAmount)}
                  </p>
                </div>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={onOpenOrders}
            className="border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700 hover:border-stone-900"
          >
            View All Orders &amp; COA
          </button>
        </section>
      </div>
    </div>
  );
};
