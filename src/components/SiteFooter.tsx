import React, { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { api } from '../api';
import type { SystemSettings } from '../../shared/types';
import { WhatsAppIcon } from './WhatsAppWidget';

export type FooterRoute =
  | 'catalog'
  | 'auctions'
  | 'events'
  | 'archive'
  | 'coa'
  | 'collectors'
  | 'portal'
  | 'profile'
  | 'services'
  | 'refund'
  | 'privacy'
  | 'shipping';

interface SiteFooterProps {
  settings?: SystemSettings;
  currentRoute: string;
  onNavigate: (route: FooterRoute) => void;
  onOpenWhatsApp: () => void;
}

const InstagramIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
    <circle cx="12" cy="12" r="4.2" />
    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
  </svg>
);

const FacebookIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M13.5 21v-8.1h2.7l.4-3.1h-3.1V7.8c0-.9.25-1.5 1.55-1.5H16.7V3.5c-.3-.04-1.3-.13-2.5-.13-2.47 0-4.16 1.5-4.16 4.27v2.16H7.3v3.1h2.74V21h3.46Z" />
  </svg>
);

const TikTokIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.7a8.18 8.18 0 0 0 4.76 1.52V6.78a4.82 4.82 0 0 1-1-.09Z" />
  </svg>
);

const YouTubeIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M21.58 7.19a2.51 2.51 0 0 0-1.76-1.77C18.26 5 12 5 12 5s-6.26 0-7.82.42a2.51 2.51 0 0 0-1.76 1.77A26.2 26.2 0 0 0 2 12a26.2 26.2 0 0 0 .42 4.81 2.51 2.51 0 0 0 1.76 1.77C5.74 19 12 19 12 19s6.26 0 7.82-.42a2.51 2.51 0 0 0 1.76-1.77A26.2 26.2 0 0 0 22 12a26.2 26.2 0 0 0-.42-4.81ZM10 15V9l5.2 3-5.2 3Z" />
  </svg>
);

const XIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.67l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23Zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64Z" />
  </svg>
);

export const SiteFooter: React.FC<SiteFooterProps> = ({
  settings,
  currentRoute,
  onNavigate,
  onOpenWhatsApp,
}) => {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const domain = settings?.galleryDomain || 'soullmongallery.com';
  const orderEmail = settings?.orderEmail || 'order@soullmongallery.com';
  const studioEmail = settings?.studioEmail || 'studio@soullmongallery.com';
  const socialLinks = settings?.socialLinks;

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.subscribeNewsletter(trimmed);
      setFeedback({
        type: 'ok',
        text: res.alreadySubscribed
          ? 'You are already subscribed to collector updates.'
          : 'Welcome! You are now subscribed to new collections and private previews.',
      });
      if (!res.alreadySubscribed) {
        setEmail('');
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to subscribe right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const socialItems: {
    key: string;
    label: string;
    href?: string;
    icon: React.ReactNode;
    onClick?: () => void;
  }[] = [
    { key: 'instagram', label: 'Instagram', href: socialLinks?.instagram, icon: <InstagramIcon /> },
    { key: 'facebook', label: 'Facebook', href: socialLinks?.facebook, icon: <FacebookIcon /> },
    { key: 'tiktok', label: 'TikTok', href: socialLinks?.tiktok, icon: <TikTokIcon /> },
    { key: 'youtube', label: 'YouTube', href: socialLinks?.youtube, icon: <YouTubeIcon /> },
    { key: 'x', label: 'X', href: socialLinks?.x, icon: <XIcon /> },
    {
      key: 'whatsapp',
      label: 'WhatsApp Group',
      href: 'https://chat.whatsapp.com/Byx3fdzhIFLJthO4OhLJjK',
      icon: <WhatsAppIcon className="w-4 h-4" />,
    },
  ];

  const linkClass = (active = false) =>
    `text-left text-[13.5px] leading-snug transition-colors cursor-pointer ${
      active ? 'text-white font-semibold' : 'text-stone-300 hover:text-white'
    }`;

  return (
    <footer className="no-print border-t border-white/10 bg-black text-stone-300 mt-auto">
      <div className="max-w-[1380px] mx-auto px-5 sm:px-8 pt-12 pb-10 sm:pt-16 sm:pb-12">
        {/* Top Row: Brand + Navigation Columns */}
        <div className="grid grid-cols-2 md:grid-cols-12 gap-y-10 gap-x-8">
          {/* Brand */}
          <div className="col-span-2 md:col-span-4 space-y-4">
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              className="text-left group cursor-pointer"
            >
              <span className="block font-serif-display text-xl sm:text-2xl leading-tight tracking-tight text-white uppercase whitespace-nowrap">
                soullmongallery
              </span>
            </button>

            <div className="text-xs text-stone-400 space-y-1.5 leading-relaxed">
              <p>
                © 2026{' '}
                <a
                  href={`https://${domain}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-stone-200 hover:text-white transition-colors"
                >
                  {domain}
                </a>
              </p>
              <p>
                Orders:{' '}
                <a
                  href={`mailto:${orderEmail}`}
                  className="text-stone-300 hover:text-white transition-colors"
                >
                  {orderEmail}
                </a>
              </p>
              <p>
                Services &amp; Partnerships:{' '}
                <a
                  href={`mailto:${studioEmail}`}
                  className="text-stone-300 hover:text-white transition-colors"
                >
                  {studioEmail}
                </a>
              </p>
            </div>
          </div>

          {/* Policies */}
          <div className="col-span-1 md:col-span-3 space-y-3">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-white">
              Policies
            </h4>
            <ul className="space-y-2.5">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className={linkClass(currentRoute === 'services')}
                >
                  General Terms &amp; Conditions
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('refund')}
                  className={linkClass(currentRoute === 'refund')}
                >
                  Refund &amp; Deposit Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('privacy')}
                  className={linkClass(currentRoute === 'privacy')}
                >
                  Data Protection &amp; Privacy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('shipping')}
                  className={linkClass(currentRoute === 'shipping')}
                >
                  Shipping &amp; Crating Guide
                </button>
              </li>
            </ul>
          </div>

          {/* Explore */}
          <div className="col-span-1 md:col-span-2 space-y-3">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-white">
              Explore
            </h4>
            <ul className="space-y-2.5">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('catalog')}
                  className={linkClass(currentRoute === 'catalog')}
                >
                  Artworks Catalog
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('events')}
                  className={linkClass(currentRoute === 'events')}
                >
                  Event &amp; Exhibition
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('archive')}
                  className={linkClass(currentRoute === 'archive')}
                >
                  Archive
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('coa')}
                  className={linkClass(currentRoute === 'coa')}
                >
                  Verify COA
                </button>
              </li>
            </ul>
          </div>

          {/* Voice & Vision */}
          <div className="col-span-2 md:col-span-3 space-y-3">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-white">
              Voice &amp; Vision
            </h4>
            <ul className="space-y-2.5">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('collectors')}
                  className={linkClass(currentRoute === 'collectors')}
                >
                  Collectors &amp; Testimonials
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className={linkClass(currentRoute === 'profile')}
                >
                  Collector Account
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenWhatsApp}
                  className={linkClass(false)}
                >
                  Chat with Curator
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Row: Newsletter Signup + Social Icons */}
        <div className="mt-12 pt-10 border-t border-white/10 flex flex-col lg:flex-row lg:items-end justify-between gap-10">
          {/* Newsletter */}
          <div className="w-full max-w-md space-y-4">
            <h3 className="font-serif-display text-xl sm:text-[24px] leading-[1.2] text-white tracking-[0.04em] uppercase">
              Join the Community of Art Collectors
            </h3>

            <form
              onSubmit={handleSubscribe}
              className="flex items-center bg-white rounded-sm p-1.5 pl-4 gap-2 shadow-sm"
            >
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-mail"
                aria-label="Email address for collector newsletter"
                className="flex-1 min-w-0 bg-transparent text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none py-1.5"
              />
              <button
                type="submit"
                disabled={submitting}
                className="shrink-0 btn-soullmon-gradient disabled:opacity-60 disabled:cursor-not-allowed text-xs font-semibold uppercase tracking-wider px-5 py-2.5 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Subscribe'
                )}
              </button>
            </form>

            {feedback && (
              <p
                className={`text-xs flex items-center gap-1.5 ${
                  feedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {feedback.type === 'ok' && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span>{feedback.text}</span>
              </p>
            )}

            <p className="text-[11.5px] text-stone-400 leading-relaxed">
              Be among the first to discover our new collections, with exclusive previews and
              collector privileges. We value your privacy, and you may unsubscribe anytime.
            </p>
          </div>

          {/* Social Media Icons */}
          <div className="space-y-3 lg:text-right">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone-400">
              Follow Us
            </p>
            <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
              {socialItems.map((item) => {
                if (item.onClick) {
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={item.onClick}
                      aria-label={item.label}
                      title={item.label}
                      className="w-9 h-9 rounded-full border border-white/20 bg-white/5 hover:bg-[#25B946] hover:border-[#25B946] text-stone-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      {item.icon}
                    </button>
                  );
                }
                if (item.href) {
                  return (
                    <a
                      key={item.key}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={item.label}
                      title={item.label}
                      className="w-9 h-9 rounded-full border border-white/20 bg-white/5 hover:bg-white hover:border-white text-stone-200 hover:text-black flex items-center justify-center transition-colors"
                    >
                      {item.icon}
                    </a>
                  );
                }
                return (
                  <span
                    key={item.key}
                    aria-label={`${item.label} (link not set yet)`}
                    title={`${item.label} — add URL in CMS Settings`}
                    className="w-9 h-9 rounded-full border border-white/15 bg-white/[0.03] text-stone-500 flex items-center justify-center select-none"
                  >
                    {item.icon}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
