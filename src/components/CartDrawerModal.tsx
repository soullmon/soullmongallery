import React from 'react';
import { X, ShoppingBag, Trash2, ArrowRight, ShieldCheck } from 'lucide-react';
import { getCategoryLabel, getFrameOptions } from '../assets';
import { useCurrency } from '../currency';
import type { Artwork, AuthSessionUser, SystemSettings } from '../../shared/types';
import { ArtworkImage } from './ArtworkImage';

interface CartDrawerModalProps {
  open: boolean;
  onClose: () => void;
  cartArtworks: Artwork[];
  settings?: SystemSettings | null;
  frameSelections?: Record<string, string>;
  onUpdateFrame?: (artworkId: string, frameOptionId?: string) => void;
  unavailableCount: number;
  user: AuthSessionUser | null;
  onRemoveItem: (artworkId: string) => void;
  onSelectArtwork: (artwork: Artwork) => void;
  onProceedToCheckout: () => void;
}

export const CartDrawerModal: React.FC<CartDrawerModalProps> = ({
  open,
  onClose,
  cartArtworks,
  settings,
  frameSelections = {},
  onUpdateFrame,
  unavailableCount,
  user,
  onRemoveItem,
  onSelectArtwork,
  onProceedToCheckout,
}) => {
  const { formatPrice } = useCurrency();
  if (!open) return null;

  const frameOptions = getFrameOptions(settings);
  const getSelectedFrame = (art: Artwork) => {
    if (art.previewSettings?.allowFrameSelection === false || frameOptions.length === 0) {
      return undefined;
    }
    const fid = frameSelections[art.id];
    return fid ? frameOptions.find((f) => f.id === fid) : undefined;
  };
  const subtotal = cartArtworks.reduce(
    (sum, art) => sum + art.priceIdr + (getSelectedFrame(art)?.priceIdr || 0),
    0
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55">
      <div
        className="flex-1"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="bg-white border-l border-stone-200 w-full max-w-md h-full flex flex-col shadow-2xl">
        <div className="px-6 py-5 border-b border-stone-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-stone-900" />
            <div>
              <h2 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
                Acquisition Cart
              </h2>
              <p className="text-xs text-stone-500">
                {cartArtworks.length} {cartArtworks.length === 1 ? 'work' : 'works'} selected
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="text-stone-500 hover:text-stone-900 p-1.5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {unavailableCount > 0 && (
            <div className="bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
              {unavailableCount} previously saved {unavailableCount === 1 ? 'work was' : 'works were'} removed because {unavailableCount === 1 ? 'it is' : 'they are'} no longer available.
            </div>
          )}

          {cartArtworks.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="w-8 h-8 text-stone-300 mx-auto" />
              <p className="font-serif-display uppercase text-lg text-stone-800">
                Your Cart Is Empty
              </p>
              <p className="text-xs text-stone-500 max-w-xs mx-auto leading-relaxed">
                Select available paintings, sculptures, or collectibles from the catalog to acquire them together.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-stone-200 border-t border-b border-stone-200">
              {cartArtworks.map((art) => {
                const selectedFrame = getSelectedFrame(art);
                const allowFrame =
                  art.previewSettings?.allowFrameSelection !== false && frameOptions.length > 0;
                const lineTotal = art.priceIdr + (selectedFrame?.priceIdr || 0);
                return (
                <div key={art.id} className="py-4 flex gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectArtwork(art);
                    }}
                    className="w-20 h-20 shrink-0 bg-stone-100 overflow-hidden"
                  >
                    <ArtworkImage src={art.images[0]} alt={art.title} />
                  </button>
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-stone-500 tabular-nums">
                        {art.accessionNumber} · {getCategoryLabel(art.category)}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectArtwork(art);
                        }}
                        className="font-serif-display uppercase text-base font-medium text-stone-900 hover:text-[#1E3A8A] text-left truncate block w-full"
                      >
                        {art.title}
                      </button>
                      <p className="text-xs text-stone-500">{art.dimensions.label}</p>
                      {allowFrame && onUpdateFrame && (
                        <div className="mt-1.5">
                          <select
                            aria-label={`Frame option for ${art.title}`}
                            value={selectedFrame?.id || ''}
                            onChange={(e) => onUpdateFrame(art.id, e.target.value || undefined)}
                            className="w-full border border-stone-200 bg-[#FBF9F5] px-2 py-1 text-[11px] text-stone-800 focus:outline-none focus:border-[#1E3A8A]"
                          >
                            {!frameOptions.some((f) => f.priceIdr === 0) && (
                              <option value="">No Frame (Free)</option>
                            )}
                            {frameOptions.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.name}
                                {opt.priceIdr > 0 ? ` (+${formatPrice(opt.priceIdr)})` : ' (Free)'}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <div>
                        <span className="text-sm font-semibold text-stone-900 tabular-nums">
                          {formatPrice(lineTotal)}
                        </span>
                        {selectedFrame && selectedFrame.priceIdr > 0 && (
                          <span className="block text-[10px] text-stone-500 tabular-nums">
                            Incl. {selectedFrame.name}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(art.id)}
                        className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>

        {cartArtworks.length > 0 && (
          <div className="border-t border-stone-200 bg-[#FBF9F5] p-6 space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-wider text-stone-500">
                Subtotal ({cartArtworks.length} {cartArtworks.length === 1 ? 'Work' : 'Works'})
              </span>
              <span className="text-xl font-semibold text-stone-900 tabular-nums">
                {formatPrice(subtotal)}
              </span>
            </div>

            {!user && (
              <div className="flex items-start gap-2 text-[11px] text-stone-600 bg-white border border-stone-200 p-3">
                <ShieldCheck className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
                <span>
                  You will be asked to sign in or register as a collector before completing checkout so every Certificate of Authenticity is issued to your account.
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full bg-[#1C1917] text-white py-3.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] transition-colors flex items-center justify-center gap-2"
            >
              <span>{user ? 'Proceed to Checkout' : 'Sign In / Register to Checkout'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
