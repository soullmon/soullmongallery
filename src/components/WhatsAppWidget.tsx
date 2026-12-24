import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { SystemSettings } from '../../shared/types';

interface WhatsAppWidgetProps {
  open: boolean;
  onToggle: (open: boolean) => void;
  settings?: SystemSettings;
  onOpenPrivacy: () => void;
}

export const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M16.01 3.2c-7.06 0-12.8 5.74-12.8 12.8 0 2.26.59 4.46 1.71 6.4L3.1 28.8l6.58-1.72a12.76 12.76 0 0 0 6.33 1.67h.01c7.06 0 12.8-5.74 12.8-12.8 0-3.42-1.33-6.64-3.75-9.06A12.72 12.72 0 0 0 16.01 3.2Zm0 23.38h-.01a10.6 10.6 0 0 1-5.4-1.48l-.39-.23-3.9 1.02 1.04-3.8-.25-.39a10.57 10.57 0 0 1-1.62-5.7c0-5.85 4.76-10.62 10.62-10.62 2.84 0 5.5 1.1 7.5 3.1a10.55 10.55 0 0 1 3.11 7.52c0 5.85-4.76 10.58-10.7 10.58Zm5.82-7.95c-.32-.16-1.88-.93-2.18-1.03-.29-.11-.5-.16-.72.16-.21.32-.82 1.03-1.01 1.24-.19.22-.37.24-.69.08-.32-.16-1.34-.49-2.55-1.57-.94-.84-1.58-1.88-1.76-2.2-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.22.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.36-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66 0 1.56 1.14 3.07 1.3 3.29.16.21 2.25 3.43 5.44 4.81.76.33 1.35.52 1.81.67.76.24 1.46.21 2.01.13.61-.09 1.88-.77 2.15-1.51.26-.74.26-1.38.18-1.51-.07-.14-.29-.22-.61-.37Z" />
  </svg>
);

const STORAGE_KEY = 'soullmon_wa_privacy_accepted';

export const WhatsAppWidget: React.FC<WhatsAppWidgetProps> = ({
  open,
  onToggle,
  settings,
  onOpenPrivacy,
}) => {
  const [acceptedPrivacy, setAcceptedPrivacy] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [needsConsentHint, setNeedsConsentHint] = useState(false);

  useEffect(() => {
    try {
      if (acceptedPrivacy) {
        localStorage.setItem(STORAGE_KEY, '1');
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in private browsing
    }
  }, [acceptedPrivacy]);

  useEffect(() => {
    if (!open) {
      setNeedsConsentHint(false);
    }
  }, [open]);

  const rawNumber = settings?.bankTransfer?.whatsappNumber || '';
  const cleanedDigits = rawNumber.replace(/\D/g, '');
  const whatsappDigits = cleanedDigits.startsWith('0')
    ? `62${cleanedDigits.slice(1)}`
    : cleanedDigits;
  const brandName = 'Soullmon';
  const greeting = encodeURIComponent(
    `Hello ${brandName}, I would like to inquire about an artwork, auction, or rental.`
  );
  const waHref = whatsappDigits ? `https://wa.me/${whatsappDigits}?text=${greeting}` : '';

  const handleBlockedClick = (e: React.MouseEvent) => {
    if (!acceptedPrivacy) {
      e.preventDefault();
      setNeedsConsentHint(true);
    } else if (!waHref) {
      e.preventDefault();
    }
  };

  return (
    <div className="no-print fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-label="Start a WhatsApp conversation"
          className="w-[min(340px,calc(100vw-2.5rem))] rounded-xl overflow-hidden bg-white shadow-[0_18px_50px_rgba(0,0,0,0.24)] border border-stone-200 animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          {/* Green Header */}
          <div className="bg-[#25B946] text-white px-5 py-4 flex items-start gap-3.5">
            <div className="shrink-0 mt-0.5">
              <WhatsAppIcon className="w-8 h-8 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[17px] font-semibold leading-snug tracking-tight">
                Start a Conversation
              </h3>
              <p className="text-[12.5px] text-white/90 leading-relaxed mt-1">
                Hi! Click our team member below to chat on WhatsApp.
              </p>
            </div>
          </div>

          {/* Body */}
          <div className="p-4 sm:p-5 bg-white">
            <p className="text-[11.5px] text-stone-400 mb-3">
              The team typically replies in a few minutes.
            </p>

            <label className="flex items-start gap-2 text-[12px] text-stone-600 leading-snug cursor-pointer select-none mb-4">
              <input
                type="checkbox"
                checked={acceptedPrivacy}
                onChange={(e) => {
                  setAcceptedPrivacy(e.target.checked);
                  if (e.target.checked) setNeedsConsentHint(false);
                }}
                className="mt-0.5 h-3.5 w-3.5 rounded border-stone-300 accent-[#25B946] shrink-0"
              />
              <span>
                Please accept our{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onToggle(false);
                    onOpenPrivacy();
                  }}
                  className="underline underline-offset-2 text-stone-800 hover:text-[#1D9638] font-medium"
                >
                  privacy policy
                </button>{' '}
                first to start a conversation.
              </span>
            </label>

            {needsConsentHint && !acceptedPrivacy && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5 mb-3">
                Please check the privacy policy box above to continue.
              </p>
            )}

            <a
              href={acceptedPrivacy && waHref ? waHref : '#'}
              target={acceptedPrivacy && waHref ? '_blank' : undefined}
              rel={acceptedPrivacy && waHref ? 'noopener noreferrer' : undefined}
              onClick={handleBlockedClick}
              aria-disabled={!acceptedPrivacy || !waHref}
              title={
                !waHref
                  ? 'Set WhatsApp Admin number in CMS Settings'
                  : !acceptedPrivacy
                    ? 'Accept privacy policy first'
                    : `Chat with ${brandName} on WhatsApp`
              }
              className={`group flex items-center justify-between gap-3 rounded-lg bg-[#F5F7F9] border-l-[3px] border-[#25B946] px-3.5 py-3 transition-all ${
                acceptedPrivacy && waHref
                  ? 'hover:bg-[#EDF7EF] cursor-pointer shadow-sm'
                  : 'opacity-65 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-[#25B946] text-white flex items-center justify-center shrink-0 shadow-sm">
                  <WhatsAppIcon className="w-6 h-6" />
                </div>
                <p className="text-[15px] font-semibold text-stone-800 truncate">
                  {brandName}
                </p>
              </div>
              <WhatsAppIcon className="w-5 h-5 text-[#25B946] shrink-0 transition-transform group-hover:scale-110" />
            </a>
          </div>
        </div>
      )}

      {/* Floating Toggle Button + Speech Bubble */}
      <div className="flex items-center gap-3">
        {!open && (
          <button
            type="button"
            onClick={() => onToggle(true)}
            className="relative bg-white hover:bg-stone-50 text-stone-800 border border-stone-200 rounded-lg px-3.5 py-2 shadow-[0_6px_20px_rgba(0,0,0,0.14)] text-xs font-semibold leading-tight text-left transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="block text-[10px] font-medium text-stone-500">Need help?</span>
            <span className="block text-[12px] text-stone-900">Chat with Us</span>
            <span
              aria-hidden="true"
              className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 bg-white border-r border-t border-stone-200 rotate-45"
            />
          </button>
        )}
        <button
          type="button"
          onClick={() => onToggle(!open)}
          aria-label={open ? 'Close WhatsApp chat' : 'Chat on WhatsApp'}
          aria-expanded={open}
          className="w-14 h-14 rounded-full bg-[#25B946] hover:bg-[#1FA53D] active:scale-95 text-white shadow-[0_8px_24px_rgba(37,185,70,0.45)] flex items-center justify-center transition-all cursor-pointer shrink-0"
        >
          {open ? <X className="w-6 h-6" strokeWidth={2.2} /> : <WhatsAppIcon className="w-7 h-7" />}
        </button>
      </div>
    </div>
  );
};
