import React, { useEffect, useState } from 'react';
import { Bell, LogOut, PackageCheck, ShieldCheck, ShoppingBag, UserCircle, Camera } from 'lucide-react';
import { api } from '../api';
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
  onProfileUpdated: (user: AuthSessionUser) => void;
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
  onProfileUpdated,
}) => {
  const { formatPrice } = useCurrency();
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [photoSaved, setPhotoSaved] = useState(false);
  const [draft, setDraft] = useState({
    name: user?.name || '',
    alias: user?.alias || '',
    bio: user?.bio || '',
    profileImageUrl: user?.profileImageUrl || '',
    socialLinks: {
      instagram: user?.socialLinks?.instagram || '',
      facebook: user?.socialLinks?.facebook || '',
      tiktok: user?.socialLinks?.tiktok || '',
      website: user?.socialLinks?.website || '',
    },
  });

  useEffect(() => {
    if (!user) return;
    setDraft({
      name: user.name,
      alias: user.alias || '',
      bio: user.bio || '',
      profileImageUrl: user.profileImageUrl || '',
      socialLinks: {
        instagram: user.socialLinks?.instagram || '',
        facebook: user.socialLinks?.facebook || '',
        tiktok: user.socialLinks?.tiktok || '',
        website: user.socialLinks?.website || '',
      },
    });
  }, [user]);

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

  const handleAvatarUpload = async (file: File) => {
    setError('');
    setPhotoSaved(false);
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          typeof reader.result === 'string'
            ? resolve(reader.result)
            : reject(new Error('Failed to read profile photo.'));
        reader.onerror = () => reject(new Error('Failed to read profile photo.'));
        reader.readAsDataURL(file);
      });
      const result = await api.uploadCollectorAvatar({
        fileName: file.name,
        mimeType: file.type,
        base64Data: dataUrl,
      });
      setDraft((prev) => ({ ...prev, profileImageUrl: result.imageUrl }));
      if (result.user) {
        onProfileUpdated(result.user);
      } else {
        onProfileUpdated({ ...user, profileImageUrl: result.imageUrl });
      }
      setPhotoSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload profile photo.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const result = await api.updateCollectorProfile(draft);
      onProfileUpdated(result.user);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="bg-white border border-stone-200 p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <label className="relative shrink-0 cursor-pointer group" title="Change profile photo">
              {user.profileImageUrl ? (
                <img
                  src={user.profileImageUrl}
                  alt={user.name}
                  className="w-16 h-16 rounded-full object-cover border border-stone-200"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center text-2xl font-serif-display">
                  {initial}
                </div>
              )}
              <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-stone-900 text-white border border-white flex items-center justify-center group-hover:bg-[#1E3A8A] transition-colors">
                <Camera className="w-3 h-3" />
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleAvatarUpload(file);
                  event.target.value = '';
                }}
              />
            </label>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-widest text-stone-500">Collector Profile</p>
              <h1 className="font-serif-display text-2xl sm:text-3xl font-semibold text-stone-900 truncate">
                {user.name}
              </h1>
              {user.alias && <p className="text-sm text-stone-600 truncate">{user.alias}</p>}
              <p className="text-xs text-stone-500 truncate">{user.email}</p>
              {user.bio && <p className="text-xs text-stone-600 mt-2 max-w-xl line-clamp-2">{user.bio}</p>}
              {user.socialLinks && (
                <div className="flex flex-wrap gap-3 mt-2">
                  {(['instagram', 'facebook', 'tiktok', 'website'] as const).map((network) => {
                    const link = user.socialLinks?.[network];
                    if (!link) return null;
                    const href =
                      /^https?:\/\//i.test(link)
                        ? link
                        : ['instagram', 'facebook', 'tiktok'].includes(network)
                          ? `https://${network === 'instagram' ? 'instagram.com' : network === 'facebook' ? 'facebook.com' : 'tiktok.com'}/${link.replace(/^@/, '')}`
                          : link;
                    return (
                      <a
                        key={network}
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-[#1E3A8A] hover:underline capitalize"
                      >
                        {network}
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing((prev) => !prev)}
              className="border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700 hover:border-stone-900"
            >
              {editing ? 'Close Editor' : 'Edit Profile'}
            </button>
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
      </div>

      {editing && (
        <form onSubmit={handleSaveProfile} className="bg-white border border-stone-200 p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-4 border-b border-stone-200 pb-4">
            {draft.profileImageUrl ? (
              <img src={draft.profileImageUrl} alt="Profile preview" className="w-20 h-20 rounded-full object-cover border border-stone-200" />
            ) : (
              <div className="w-20 h-20 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center text-2xl font-serif-display">
                {draft.name.trim().charAt(0).toUpperCase() || 'C'}
              </div>
            )}
            <label className="inline-flex items-center gap-2 border border-stone-300 px-3 py-2 text-xs font-medium cursor-pointer hover:border-stone-900">
              <Camera className="w-4 h-4" />
              {uploading ? 'Uploading...' : 'Change Photo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleAvatarUpload(file);
                  event.target.value = '';
                }}
              />
            </label>
          </div>

          {error && <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
          {photoSaved && !error && (
            <div className="border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              Profile photo uploaded and saved to your account.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Username / Display Name</label>
              <input
                value={draft.name}
                onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))}
                className="w-full border border-stone-300 px-3 py-2 text-sm"
                maxLength={80}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Collector Alias</label>
              <input
                value={draft.alias}
                onChange={(event) => setDraft((prev) => ({ ...prev, alias: event.target.value }))}
                className="w-full border border-stone-300 px-3 py-2 text-sm"
                maxLength={80}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Bio</label>
            <textarea
              value={draft.bio}
              onChange={(event) => setDraft((prev) => ({ ...prev, bio: event.target.value }))}
              className="w-full border border-stone-300 px-3 py-2 text-sm"
              rows={4}
              maxLength={500}
              placeholder="Tell others about your art collection..."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['instagram', 'facebook', 'tiktok', 'website'] as const).map((network) => (
              <div key={network}>
                <label className="block text-xs font-medium text-stone-700 mb-1 capitalize">
                  {network === 'website' ? 'Website / Other Link' : network}
                </label>
                <input
                  value={draft.socialLinks[network]}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      socialLinks: { ...prev.socialLinks, [network]: event.target.value },
                    }))
                  }
                  className="w-full border border-stone-300 px-3 py-2 text-sm"
                  placeholder={network === 'website' ? 'https://...' : '@username'}
                  maxLength={240}
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditing(false)} className="border border-stone-300 px-4 py-2 text-xs font-medium">
              Cancel
            </button>
            <button type="submit" disabled={saving || uploading} className="bg-[#1C1917] text-white px-5 py-2 text-xs font-semibold uppercase tracking-wider disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      )}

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
