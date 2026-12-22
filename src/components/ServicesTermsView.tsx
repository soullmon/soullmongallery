import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarCheck2,
  CalendarRange,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Cookie,
  Database,
  FileText,
  Gavel,
  Handshake,
  Landmark,
  Lock,
  Mail,
  MapPin,
  Package,
  PackageCheck,
  QrCode,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  Store,
  Truck,
  UserCheck,
} from 'lucide-react';
import type { SystemSettings } from '../../shared/types';

export type PolicyTab = 'terms' | 'privacy';

interface ServicesTermsViewProps {
  settings?: SystemSettings;
  initialTab?: PolicyTab;
  onTabChange?: (tab: PolicyTab) => void;
}

type FlowFilter = 'all' | 'direct' | 'auction' | 'rent';

const ENTRY_TRACKS: {
  key: Exclude<FlowFilter, 'all'>;
  title: string;
  desc: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
  accent: string;
}[] = [
  {
    key: 'auction',
    title: 'Auction',
    desc: 'Bid & win the artwork',
    icon: Gavel,
    accent: 'text-[#1C1917]',
  },
  {
    key: 'direct',
    title: 'Direct Buy',
    desc: 'Buy Now or Cart checkout',
    icon: ShoppingCart,
    accent: 'text-[#1E3A8A]',
  },
  {
    key: 'rent',
    title: 'Rent',
    desc: 'Pick rental dates',
    icon: CalendarRange,
    accent: 'text-[#9A3412]',
  },
];

const SHARED_STEPS = [
  {
    num: '1',
    title: 'Pending Payment',
    desc: 'Choose Full or DP, then upload transfer proof.',
    icon: Landmark,
  },
  {
    num: '2',
    title: 'Payment Verified',
    desc: 'Gallery confirms funds on bank statement.',
    icon: ReceiptText,
  },
  {
    num: '3',
    title: 'Inspected & Packed',
    desc: 'Condition photos taken & artwork crated.',
    icon: Package,
  },
  {
    num: '4',
    title: 'Shipped / Pickup',
    desc: 'Sent via courier, cargo, or studio pickup.',
    icon: Truck,
  },
];

const PURCHASE_STEPS = [
  {
    num: '5A',
    title: 'Delivered',
    desc: 'Artwork & COA handed over safely.',
    icon: PackageCheck,
  },
  {
    num: '6A',
    title: 'Completed',
    desc: 'Full ownership transferred to collector.',
    icon: Handshake,
  },
];

const RENTAL_STEPS = [
  {
    num: '5B',
    title: 'Active Rental',
    desc: 'Enjoy the piece during booked dates.',
    icon: CalendarCheck2,
  },
  {
    num: '6B',
    title: 'Return Check',
    desc: 'Returned & checked against photos.',
    icon: ClipboardCheck,
  },
  {
    num: '7B',
    title: 'Deposit Refund',
    desc: 'Security deposit returned if intact.',
    icon: RotateCcw,
  },
  {
    num: '8B',
    title: 'Completed',
    desc: 'Artwork back in gallery archive.',
    icon: BadgeCheck,
  },
];

export const ServicesTermsView: React.FC<ServicesTermsViewProps> = ({
  settings,
  initialTab = 'terms',
  onTabChange,
}) => {
  const [activeTab, setActiveTab] = useState<PolicyTab>(initialTab);
  const [flowFilter, setFlowFilter] = useState<FlowFilter>('all');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const handleSelectTab = (tab: PolicyTab) => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  const dpPercent = settings?.defaultRentalDpPercent ?? 50;
  const orderEmail = settings?.orderEmail || 'order@soullmongallery.com';
  const studioEmail = settings?.studioEmail || 'studio@soullmongallery.com';
  const galleryDomain = settings?.galleryDomain || 'soullmongallery.com';
  const pickupAddress =
    settings?.pickupAddress || 'South Jakarta Studio (By Appointment Only)';
  const bank = settings?.bankTransfer?.accountNumber ? settings.bankTransfer : null;
  const primaryBankLabel = bank?.bankName || 'BCA';

  const purchaseActive =
    flowFilter === 'all' || flowFilter === 'direct' || flowFilter === 'auction';
  const rentalActive = flowFilter === 'all' || flowFilter === 'rent';

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10 sm:space-y-12">
      {/* Header + Policy Tabs */}
      <div className="border-b border-stone-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="max-w-2xl">
          <p className="text-[11px] sm:text-xs uppercase tracking-widest text-stone-500">
            Services &amp; Policies
          </p>
          <h1 className="font-serif-display uppercase text-3xl sm:text-4xl font-semibold text-stone-900 mt-1">
            {activeTab === 'terms' ? 'Terms & Service' : 'Privacy Policy'}
          </h1>
          <p className="text-sm text-stone-600 mt-2 leading-relaxed">
            {activeTab === 'terms'
              ? 'How Direct Buy, Live Auctions, and Artwork & Decor Rentals work at soullmongallery — from checkout and manual bank verification to pre-shipment inspection, delivery, and ownership or return.'
              : `How ${galleryDomain} collects, stores, protects, and uses your personal information when you create an account, place an order, bid in an auction, or rent an artwork.`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0" role="tablist" aria-label="Policy sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'terms'}
            onClick={() => handleSelectTab('terms')}
            className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider border transition-colors ${
              activeTab === 'terms'
                ? 'bg-[#1C1917] text-white border-[#1C1917]'
                : 'bg-white text-stone-700 border-stone-300 hover:border-stone-500'
            }`}
          >
            Terms &amp; Service
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'privacy'}
            onClick={() => handleSelectTab('privacy')}
            className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider border transition-colors ${
              activeTab === 'privacy'
                ? 'bg-[#1C1917] text-white border-[#1C1917]'
                : 'bg-white text-stone-700 border-stone-300 hover:border-stone-500'
            }`}
          >
            Privacy Policy
          </button>
        </div>
      </div>

      {activeTab === 'privacy' ? (
        <div className="space-y-8">
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <article className="bg-white border border-stone-200 p-6 space-y-3">
              <div className="flex items-center gap-2.5 border-b border-stone-200 pb-3">
                <Database className="w-5 h-5 text-[#1E3A8A]" strokeWidth={1.7} />
                <h2 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
                  1. Information We Collect
                </h2>
              </div>
              <ul className="space-y-2 text-xs text-stone-700 leading-relaxed list-disc pl-4">
                <li>
                  <strong>Account details:</strong> your name, email address, phone/WhatsApp number,
                  and optional collector bio or profile photo.
                </li>
                <li>
                  <strong>Order, auction &amp; rental records:</strong> selected artworks, delivery
                  addresses, rental dates, event/usage notes, bid history, and deposit status.
                </li>
                <li>
                  <strong>Verification uploads:</strong> bank transfer proof images you voluntarily
                  submit during checkout or via the Collector Portal.
                </li>
              </ul>
            </article>

            <article className="bg-white border border-stone-200 p-6 space-y-3">
              <div className="flex items-center gap-2.5 border-b border-stone-200 pb-3">
                <FileText className="w-5 h-5 text-[#1E3A8A]" strokeWidth={1.7} />
                <h2 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
                  2. How We Use Your Data
                </h2>
              </div>
              <ul className="space-y-2 text-xs text-stone-700 leading-relaxed list-disc pl-4">
                <li>Verify manual bank transfers against our official bank statements.</li>
                <li>Coordinate fragile packing, courier shipping, or studio self-pickup.</li>
                <li>Issue serialized Certificates of Authenticity (COA) and ownership records.</li>
                <li>
                  Send auction outbid notices, order updates, and process bid bond or rental
                  deposit refunds.
                </li>
              </ul>
            </article>

            <article className="bg-white border border-stone-200 p-6 space-y-3">
              <div className="flex items-center gap-2.5 border-b border-stone-200 pb-3">
                <Camera className="w-5 h-5 text-[#1E3A8A]" strokeWidth={1.7} />
                <h2 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
                  3. Proofs &amp; Inspection Photos
                </h2>
              </div>
              <p className="text-xs text-stone-700 leading-relaxed">
                Transfer proof images are used strictly to verify payment accuracy and maintain
                internal accounting records. Pre-shipment and return inspection photos (front,
                back, frame, and corners) are attached to the corresponding order or rental solely
                to document artwork condition and resolve any transit or handling disputes fairly.
              </p>
            </article>

            <article className="bg-white border border-stone-200 p-6 space-y-3">
              <div className="flex items-center gap-2.5 border-b border-stone-200 pb-3">
                <Truck className="w-5 h-5 text-[#1E3A8A]" strokeWidth={1.7} />
                <h2 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
                  4. Sharing With Trusted Partners
                </h2>
              </div>
              <p className="text-xs text-stone-700 leading-relaxed">
                We never sell or rent your personal information. We share only the minimum details
                required to fulfill your transaction — such as recipient name, phone, and address
                with shipping couriers (DHL, FedEx, JNE, GoSend, Paxel, Lalamove), payment details
                with enabled gateways (Stripe or Midtrans), or transactional emails for order and
                auction notifications.
              </p>
            </article>

            <article className="bg-white border border-stone-200 p-6 space-y-3">
              <div className="flex items-center gap-2.5 border-b border-stone-200 pb-3">
                <Lock className="w-5 h-5 text-[#1E3A8A]" strokeWidth={1.7} />
                <h2 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
                  5. Security &amp; Access Control
                </h2>
              </div>
              <p className="text-xs text-stone-700 leading-relaxed">
                Collector passwords are stored using salted cryptographic hashing. Protected API
                routes enforce authentication and ownership verification so only you and authorized
                gallery administrators can view your orders, rental bookings, deposit history, and
                uploaded payment proofs.
              </p>
            </article>

            <article className="bg-white border border-stone-200 p-6 space-y-3">
              <div className="flex items-center gap-2.5 border-b border-stone-200 pb-3">
                <Cookie className="w-5 h-5 text-[#1E3A8A]" strokeWidth={1.7} />
                <h2 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
                  6. Storage &amp; Browser Preferences
                </h2>
              </div>
              <p className="text-xs text-stone-700 leading-relaxed">
                This site uses browser storage only for essential functionality: keeping you signed
                in, remembering your selected display currency, and preserving items in your
                acquisition cart. We do not embed third-party advertising trackers.
              </p>
            </article>
          </section>

          <section className="bg-[#FBF9F5] border border-stone-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <UserCheck className="w-5 h-5 text-[#1E3A8A] shrink-0 mt-0.5" strokeWidth={1.7} />
              <div className="text-xs text-stone-700 leading-relaxed">
                <p className="font-semibold text-stone-900 uppercase tracking-wide">
                  Your Privacy Rights &amp; Data Requests
                </p>
                <p className="mt-1">
                  You may review or update your collector profile anytime. To request access,
                  correction, or deletion of your personal data, please email{' '}
                  <a href={`mailto:${studioEmail}`} className="underline text-stone-900">
                    {studioEmail}
                  </a>{' '}
                  or{' '}
                  <a href={`mailto:${orderEmail}`} className="underline text-stone-900">
                    {orderEmail}
                  </a>
                  . Last updated: December 2026.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleSelectTab('terms')}
              className="border border-stone-300 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider text-stone-800 hover:bg-stone-100 shrink-0"
            >
              View Terms &amp; Service
            </button>
          </section>
        </div>
      ) : (
        <>

      {/* Interactive Workflow Flowchart */}
      <section className="bg-white border border-stone-200 p-5 sm:p-8 space-y-6">
        <div className="border-b border-stone-200 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-stone-500">
              How It Works
            </p>
            <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 mt-0.5">
              Order, Auction &amp; Rental Workflow
            </h2>
          </div>

          {/* Interactive Path Highlighter */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter workflow path">
            {(
              [
                { id: 'all', label: 'All Flows' },
                { id: 'direct', label: 'Direct Buy' },
                { id: 'auction', label: 'Auction' },
                { id: 'rent', label: 'Rent' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFlowFilter(tab.id)}
                className={`px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider border transition-colors ${
                  flowFilter === tab.id
                    ? 'bg-[#1C1917] text-white border-[#1C1917]'
                    : 'bg-white text-stone-600 border-stone-300 hover:border-stone-500'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Desktop Flowchart with Real Merging & Branching Lines */}
        <div className="hidden lg:block space-y-0">
          {/* Top Row: 3 Entry Tracks -> Merge Bracket -> Shared Steps 1–4 */}
          <div className="flex items-stretch">
            {/* Left: Entry Tracks */}
            <div className="w-[186px] shrink-0 flex flex-col justify-between gap-3">
              {ENTRY_TRACKS.map((track) => {
                const Icon = track.icon;
                const isActive = flowFilter === 'all' || flowFilter === track.key;
                const isSelected = flowFilter === track.key;
                return (
                  <button
                    key={track.key}
                    type="button"
                    onClick={() => setFlowFilter(isSelected ? 'all' : track.key)}
                    className={`w-full text-left border-2 p-3 flex items-center gap-3 transition-all ${
                      isSelected
                        ? 'border-[#1E3A8A] bg-blue-50/40 shadow-sm'
                        : isActive
                          ? 'border-[#1C1917] bg-[#FBF9F5] hover:border-[#1E3A8A]'
                          : 'border-stone-200 bg-stone-50 opacity-35 hover:opacity-75'
                    }`}
                  >
                    <div className="w-9 h-9 border border-stone-300 bg-white flex items-center justify-center shrink-0">
                      <Icon className={`w-4.5 h-4.5 ${track.accent}`} strokeWidth={1.7} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wide text-stone-900">
                        {track.title}
                      </p>
                      <p className="text-[11px] text-stone-600 leading-tight mt-0.5">
                        {track.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Real Merge Bracket Connector (SVG) */}
            <div className="w-12 shrink-0 flex items-center">
              <svg
                viewBox="0 0 48 220"
                className="w-full h-full min-h-[210px]"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {/* Top (Auction) line */}
                <path
                  d="M0 32 H24 V110"
                  stroke={flowFilter === 'all' || flowFilter === 'auction' ? '#1C1917' : '#D6D3D1'}
                  strokeWidth="2"
                />
                {/* Middle (Direct Buy) line */}
                <path
                  d="M0 110 H24"
                  stroke={flowFilter === 'all' || flowFilter === 'direct' ? '#1E3A8A' : '#D6D3D1'}
                  strokeWidth="2"
                />
                {/* Bottom (Rent) line */}
                <path
                  d="M0 188 H24 V110"
                  stroke={flowFilter === 'all' || flowFilter === 'rent' ? '#9A3412' : '#D6D3D1'}
                  strokeWidth="2"
                />
                {/* Trunk arrow into Step 1 */}
                <path d="M24 110 H44" stroke="#1C1917" strokeWidth="2" />
                <path d="M38 104 L45 110 L38 116" stroke="#1C1917" strokeWidth="2" />
              </svg>
            </div>

            {/* Right: Shared Steps 1–4 */}
            <div className="flex-1 flex items-center">
              <div className="grid grid-cols-4 gap-0 w-full items-stretch">
                {SHARED_STEPS.map((step, idx) => {
                  const Icon = step.icon;
                  return (
                    <div key={step.num} className="flex items-stretch">
                      <div className="flex-1 border-2 border-[#1C1917] bg-white p-4 pt-5 text-center flex flex-col items-center justify-center gap-2 relative min-h-[144px]">
                        <span className="absolute -top-3 left-3 bg-[#1C1917] text-white text-[10px] font-bold px-2 py-0.5 tabular-nums tracking-wide">
                          STEP {step.num}
                        </span>
                        <Icon className="w-6 h-6 text-[#1E3A8A]" strokeWidth={1.6} />
                        <p className="text-[11px] font-bold uppercase tracking-wide text-stone-900 leading-tight">
                          {step.title}
                        </p>
                        <p className="text-[11px] text-stone-600 leading-snug">{step.desc}</p>
                      </div>
                      {idx < SHARED_STEPS.length - 1 && (
                        <div className="w-5 shrink-0 flex items-center justify-center">
                          <ArrowRight className="w-4 h-4 text-[#1C1917]" strokeWidth={1.8} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Real Branching Connector down from Step 4 into Path A & Path B */}
          <div className="flex">
            {/* Spacer matching entry + bracket width */}
            <div className="w-[234px] shrink-0" />
            <div className="flex-1 relative h-12">
              <svg
                viewBox="0 0 800 48"
                className="w-full h-full"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {/* Single shared branching rail from Step 4 (center x=708) */}
                {flowFilter === 'all' ? (
                  <>
                    {/* Shared trunk from Step 4 down and across to split point (568, 18) */}
                    <path d="M708 0 V18 H568" stroke="#1C1917" strokeWidth="2" />
                    <circle cx="568" cy="18" r="3" fill="#1C1917" />
                    {/* Left branch: Auction & Direct Buy */}
                    <path d="M568 18 H164 V44" stroke="#1E3A8A" strokeWidth="2" />
                    <path d="M158 38 L164 45 L170 38" stroke="#1E3A8A" strokeWidth="2" />
                    {/* Down branch: Artwork & Decor Rent */}
                    <path d="M568 18 V44" stroke="#9A3412" strokeWidth="2" />
                    <path d="M562 38 L568 45 L574 38" stroke="#9A3412" strokeWidth="2" />
                  </>
                ) : purchaseActive ? (
                  <>
                    {/* Inactive Rent stub drawn underneath */}
                    <path d="M568 18 V44" stroke="#D6D3D1" strokeWidth="2" />
                    <path d="M562 38 L568 45 L574 38" stroke="#D6D3D1" strokeWidth="2" />
                    {/* Active unbroken Auction & Direct Buy line on top */}
                    <path d="M708 0 V18 H164 V44" stroke="#1E3A8A" strokeWidth="2" />
                    <path d="M158 38 L164 45 L170 38" stroke="#1E3A8A" strokeWidth="2" />
                  </>
                ) : (
                  <>
                    {/* Inactive Purchase segment drawn underneath */}
                    <path d="M568 18 H164 V44" stroke="#D6D3D1" strokeWidth="2" />
                    <path d="M158 38 L164 45 L170 38" stroke="#D6D3D1" strokeWidth="2" />
                    {/* Active unbroken Rent line on top */}
                    <path d="M708 0 V18 H568 V44" stroke="#9A3412" strokeWidth="2" />
                    <path d="M562 38 L568 45 L574 38" stroke="#9A3412" strokeWidth="2" />
                  </>
                )}
              </svg>
            </div>
          </div>

          {/* Bottom Row: Branch A (Purchase/Auction) & Branch B (Rent) */}
          <div className="flex gap-6">
            {/* Spacer matching Entry + Bracket width? No, let Branch A & B share the right area aligned with the arrows! */}
            <div className="w-[210px] shrink-0 flex flex-col justify-center pr-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                After Dispatch
              </p>
              <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                Purchases end with ownership transfer &amp; COA. Rentals continue through return
                inspection and deposit refund.
              </p>
            </div>

            <div className="flex-1 grid grid-cols-12 gap-5 items-stretch">
              {/* Branch A: Auction & Direct Buy */}
              <div
                className={`col-span-5 flex flex-col justify-between transition-opacity ${
                  purchaseActive ? 'opacity-100' : 'opacity-30'
                }`}
              >
                <div className="flex items-center gap-2 mb-3">
                  <span className="inline-block w-2.5 h-2.5 bg-[#1E3A8A]" />
                  <p className="text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                    Auction &amp; Direct Buy
                  </p>
                </div>
                <div className="flex items-stretch flex-1">
                  {PURCHASE_STEPS.map((step, idx) => {
                    const Icon = step.icon;
                    return (
                      <div key={step.num} className="flex-1 flex items-stretch">
                        <div className="flex-1 border-2 border-[#1E3A8A] bg-blue-50/25 p-4 pt-5 text-center flex flex-col items-center justify-center gap-2 relative min-h-[132px]">
                          <span className="absolute -top-3 left-3 bg-[#1E3A8A] text-white text-[10px] font-bold px-2 py-0.5 tabular-nums">
                            {step.num}
                          </span>
                          <Icon className="w-6 h-6 text-[#1E3A8A]" strokeWidth={1.6} />
                          <p className="text-[11px] font-bold uppercase tracking-wide text-stone-900 leading-tight">
                            {step.title}
                          </p>
                          <p className="text-[11px] text-stone-600 leading-snug">{step.desc}</p>
                        </div>
                        {idx < PURCHASE_STEPS.length - 1 && (
                          <div className="w-5 shrink-0 flex items-center justify-center">
                            <ArrowRight className="w-4 h-4 text-[#1E3A8A]" strokeWidth={1.8} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Branch B: Rent */}
              <div
                className={`col-span-7 flex flex-col justify-between transition-opacity ${
                  rentalActive ? 'opacity-100' : 'opacity-30'
                }`}
              >
                <div className="flex items-center gap-2 mb-3">
                  <span className="inline-block w-2.5 h-2.5 bg-[#9A3412]" />
                  <p className="text-xs font-bold uppercase tracking-wider text-[#9A3412]">
                    Artwork &amp; Decor Rent
                  </p>
                </div>
                <div className="flex items-stretch flex-1">
                  {RENTAL_STEPS.map((step, idx) => {
                    const Icon = step.icon;
                    return (
                      <div key={step.num} className="flex-1 flex items-stretch">
                        <div className="flex-1 border-2 border-[#9A3412] bg-orange-50/25 p-3 pt-5 text-center flex flex-col items-center justify-center gap-1.5 relative min-h-[132px]">
                          <span className="absolute -top-3 left-2.5 bg-[#9A3412] text-white text-[10px] font-bold px-1.5 py-0.5 tabular-nums">
                            {step.num}
                          </span>
                          <Icon className="w-5 h-5 text-[#9A3412]" strokeWidth={1.6} />
                          <p className="text-[10px] font-bold uppercase tracking-wide text-stone-900 leading-tight">
                            {step.title}
                          </p>
                          <p className="text-[10px] text-stone-600 leading-snug">{step.desc}</p>
                        </div>
                        {idx < RENTAL_STEPS.length - 1 && (
                          <div className="w-4 shrink-0 flex items-center justify-center">
                            <ArrowRight className="w-3.5 h-3.5 text-[#9A3412]" strokeWidth={1.8} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile & Tablet Clean Stacked Flow */}
        <div className="lg:hidden space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {ENTRY_TRACKS.map((track) => {
              const Icon = track.icon;
              const isActive = flowFilter === 'all' || flowFilter === track.key;
              return (
                <button
                  key={track.key}
                  type="button"
                  onClick={() => setFlowFilter(flowFilter === track.key ? 'all' : track.key)}
                  className={`border p-3 flex items-center gap-3 text-left transition-opacity ${
                    isActive
                      ? 'border-[#1C1917] bg-[#FBF9F5] opacity-100'
                      : 'border-stone-200 bg-stone-50 opacity-40'
                  }`}
                >
                  <Icon className={`w-5 h-5 shrink-0 ${track.accent}`} strokeWidth={1.7} />
                  <div>
                    <p className="text-xs font-bold uppercase text-stone-900">{track.title}</p>
                    <p className="text-[11px] text-stone-600">{track.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex justify-center">
            <ArrowDown className="w-4 h-4 text-stone-500" />
          </div>

          <div className="space-y-2.5">
            {SHARED_STEPS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <React.Fragment key={step.num}>
                  <div className="flex items-start gap-3 border-2 border-[#1C1917] bg-white p-3.5">
                    <span className="bg-[#1C1917] text-white text-[10px] font-bold px-2 py-1 tabular-nums shrink-0">
                      {step.num}
                    </span>
                    <Icon className="w-5 h-5 text-[#1E3A8A] shrink-0 mt-0.5" strokeWidth={1.6} />
                    <div>
                      <p className="text-xs font-bold uppercase text-stone-900">{step.title}</p>
                      <p className="text-xs text-stone-600 mt-0.5">{step.desc}</p>
                    </div>
                  </div>
                  {idx < SHARED_STEPS.length - 1 && (
                    <div className="flex justify-center">
                      <ArrowDown className="w-3.5 h-3.5 text-stone-400" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3 border-t border-dashed border-stone-300">
            <div className={`space-y-2 transition-opacity ${purchaseActive ? 'opacity-100' : 'opacity-30'}`}>
              <p className="text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                Auction &amp; Direct Buy
              </p>
              {PURCHASE_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.num}
                    className="flex items-start gap-3 border border-[#1E3A8A] bg-blue-50/20 p-3"
                  >
                    <span className="bg-[#1E3A8A] text-white text-[10px] font-bold px-1.5 py-0.5 tabular-nums shrink-0">
                      {step.num}
                    </span>
                    <Icon className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" strokeWidth={1.6} />
                    <div>
                      <p className="text-xs font-bold uppercase text-stone-900">{step.title}</p>
                      <p className="text-[11px] text-stone-600">{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className={`space-y-2 transition-opacity ${rentalActive ? 'opacity-100' : 'opacity-30'}`}>
              <p className="text-xs font-bold uppercase tracking-wider text-[#9A3412]">
                Artwork &amp; Decor Rent
              </p>
              {RENTAL_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.num}
                    className="flex items-start gap-3 border border-[#9A3412] bg-orange-50/20 p-3"
                  >
                    <span className="bg-[#9A3412] text-white text-[10px] font-bold px-1.5 py-0.5 tabular-nums shrink-0">
                      {step.num}
                    </span>
                    <Icon className="w-4 h-4 text-[#9A3412] shrink-0 mt-0.5" strokeWidth={1.6} />
                    <div>
                      <p className="text-xs font-bold uppercase text-stone-900">{step.title}</p>
                      <p className="text-[11px] text-stone-600">{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Helpful tip bar */}
        <div className="bg-[#FBF9F5] border border-stone-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-stone-700">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#1E3A8A]" />
            <strong>Flexible DP:</strong> Pay {dpPercent}% upfront or 100% full on manual bank
            transfer.
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-[#1E3A8A]" />
            <strong>Photo Proof:</strong> Pre-shipment condition photos appear in your Orders
            portal before delivery.
          </span>
        </div>
      </section>

      {/* Separate Shipping & Payment Partners */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Our Shipping — Each logo in its own separate tile (Gallery Van removed) */}
        <div className="bg-white border border-stone-200 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-5">
            <div className="border-b border-stone-200 pb-3">
              <p className="text-[11px] uppercase tracking-widest text-stone-500">
                Delivery &amp; Fragile Handling
              </p>
              <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 mt-0.5">
                Our Shipping
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                {
                  name: 'DHL',
                  src: '/assets/aistudio/dhl_398855cf.png',
                  label: 'International',
                  imgClass: 'h-7 max-w-[96px]',
                },
                {
                  name: 'FedEx',
                  src: '/assets/aistudio/fedex_3141691e.png',
                  label: 'Air freight',
                  imgClass: 'h-7 max-w-[96px]',
                },
                {
                  name: 'JNE',
                  src: '/assets/aistudio/jne_ea67714a.png',
                  label: 'Domestic cargo',
                  imgClass: 'h-7 max-w-[84px]',
                },
                {
                  name: 'GoSend',
                  src: '/assets/aistudio/gosend_ddb9f184.png',
                  label: 'Same-day city',
                  imgClass: 'h-8 max-w-[104px]',
                },
                {
                  name: 'Paxel',
                  src: '/assets/aistudio/paxel_d4061f85.png',
                  label: 'Same / next-day',
                  imgClass: 'h-7 max-w-[96px]',
                },
                {
                  name: 'Lalamove',
                  src: '/assets/aistudio/Lalamove_4dee7108.png',
                  label: 'MPV / Van',
                  imgClass: 'h-8 max-w-[108px]',
                },
              ].map((courier) => (
                <div
                  key={courier.name}
                  className="border border-stone-200 bg-white px-3 py-4 flex flex-col items-center justify-center text-center min-h-[96px] gap-2"
                >
                  <div className="h-9 flex items-center justify-center">
                    <img
                      src={courier.src}
                      alt={courier.name}
                      className={`${courier.imgClass} w-auto object-contain`}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-stone-500">{courier.label}</span>
                </div>
              ))}
            </div>

            <div className="border border-stone-200 bg-[#FBF9F5] px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Store className="w-4 h-4 text-[#1E3A8A] shrink-0" strokeWidth={1.7} />
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-stone-900">
                    Studio Self-Pickup
                  </p>
                  <p className="text-[11px] text-stone-500 truncate">{pickupAddress}</p>
                </div>
              </div>
              <span className="text-[10px] uppercase tracking-wider font-semibold text-stone-600 shrink-0">
                By Appt
              </span>
            </div>
          </div>

          <p className="text-[11px] text-stone-500 leading-relaxed">
            Couriers are selected based on artwork size, framing fragility, and destination.
            Custom wooden crating is available for inter-city and international shipments.
          </p>
        </div>

        {/* Our Payment — Uploaded logos in separate symmetrical tiles */}
        <div className="bg-white border border-stone-200 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-5">
            <div className="border-b border-stone-200 pb-3">
              <p className="text-[11px] uppercase tracking-widest text-stone-500">
                Verified Local &amp; Global Options
              </p>
              <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 mt-0.5">
                Our Payment
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="border-2 border-[#1E3A8A] bg-blue-50/15 px-3 py-4 flex flex-col items-center justify-center text-center min-h-[96px] gap-2">
                <div className="h-9 flex items-center justify-center">
                  <img
                    src="/assets/aistudio/bca_749a3156.png"
                    alt="BCA"
                    className="h-7 max-w-[96px] w-auto object-contain"
                  />
                </div>
                <span className="text-[10px] font-semibold text-[#1E3A8A]">
                  Full or DP ({dpPercent}%)
                </span>
              </div>

              <div className="border border-stone-200 bg-white px-3 py-4 flex flex-col items-center justify-center text-center min-h-[96px] gap-2">
                <div className="h-9 flex items-center justify-center">
                  <img
                    src="/assets/aistudio/visa_0cfe0039.png"
                    alt="Visa"
                    className="h-6 max-w-[84px] w-auto object-contain"
                  />
                </div>
                <span className="text-[10px] font-medium text-stone-500">Card via Stripe</span>
              </div>

              <div className="border border-stone-200 bg-white px-3 py-4 flex flex-col items-center justify-center text-center min-h-[96px] gap-2">
                <div className="h-9 flex items-center justify-center">
                  <img
                    src="/assets/aistudio/mastercard_20b17654.png"
                    alt="Mastercard"
                    className="h-9 max-w-[68px] w-auto object-contain"
                  />
                </div>
                <span className="text-[10px] font-medium text-stone-500">Card via Stripe</span>
              </div>

              <div className="border border-stone-200 bg-white px-3 py-4 flex flex-col items-center justify-center text-center min-h-[96px] gap-2">
                <div className="h-9 flex items-center justify-center">
                  <img
                    src="/assets/aistudio/applepay_17d2b885.png"
                    alt="Apple Pay"
                    className="h-7 max-w-[80px] w-auto object-contain"
                  />
                </div>
                <span className="text-[10px] font-medium text-stone-500">Via Stripe</span>
              </div>

              <div className="border border-stone-200 bg-white px-3 py-4 flex flex-col items-center justify-center text-center min-h-[96px] gap-2">
                <div className="h-9 flex items-center justify-center">
                  <img
                    src="/assets/aistudio/Paypal_6dd09d2f.png"
                    alt="PayPal"
                    className="h-6 max-w-[96px] w-auto object-contain"
                  />
                </div>
                <span className="text-[10px] font-medium text-stone-500">On request</span>
              </div>

              <div className="border border-stone-200 bg-white px-3 py-4 flex flex-col items-center justify-center text-center min-h-[96px] gap-2">
                <div className="h-9 flex items-center justify-center gap-1.5">
                  <QrCode className="w-5 h-5 text-[#C8102E]" strokeWidth={2} />
                  <span className="font-sans font-black text-stone-900 text-sm tracking-widest">
                    QRIS
                  </span>
                </div>
                <span className="text-[10px] font-medium text-stone-500">E-wallets / m-bank</span>
              </div>
            </div>

            <div className="border border-stone-200 bg-[#FBF9F5] px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Landmark className="w-4 h-4 text-[#1C1917] shrink-0" strokeWidth={1.7} />
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-stone-900">
                    Bank Virtual Account
                  </p>
                  <p className="text-[11px] text-stone-500 truncate">
                    Automated check via Midtrans gateway
                  </p>
                </div>
              </div>
              <span className="text-[10px] uppercase tracking-wider font-semibold text-stone-600 shrink-0">
                Gateway
              </span>
            </div>
          </div>

          <p className="text-[11px] text-stone-500 leading-relaxed">
            <strong>Manual Bank Transfer ({primaryBankLabel})</strong> is active for all orders,
            auction wins, and rentals (Full or DP). Card, Virtual Account, and QRIS run through
            the enabled gateway; PayPal invoicing is available on request.
          </p>
        </div>
      </section>

      {/* Service Details: Direct Buy / Auction / Rent */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <article className="bg-white border border-stone-200 p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-stone-200 pb-3">
            <ShoppingCart className="w-5 h-5 text-[#1E3A8A]" strokeWidth={1.7} />
            <h2 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
              Direct Purchase
            </h2>
          </div>
          <ul className="space-y-2.5 text-xs text-stone-600 leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0 mt-0.5" />
              <span>Checkout individual works or combine multiple pieces in your cart.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0 mt-0.5" />
              <span>
                Choose Full Payment (100%) or Down Payment (DP {dpPercent}%) via manual transfer;
                settle the balance before dispatch.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0 mt-0.5" />
              <span>Optional wooden crating and declared-value fine art transit insurance.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0 mt-0.5" />
              <span>Includes serialized Certificate of Authenticity (COA) &amp; full ownership.</span>
            </li>
          </ul>
        </article>

        <article className="bg-white border border-stone-200 p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-stone-200 pb-3">
            <Gavel className="w-5 h-5 text-[#1C1917]" strokeWidth={1.7} />
            <h2 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
              Live Auctions
            </h2>
          </div>
          <ul className="space-y-2.5 text-xs text-stone-600 leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1C1917] shrink-0 mt-0.5" />
              <span>
                Place a refundable bid bond deposit where required to activate bidding access.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1C1917] shrink-0 mt-0.5" />
              <span>
                Bid incrementally in real time, or claim instantly when Buy It Now is enabled.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1C1917] shrink-0 mt-0.5" />
              <span>
                Winning bids automatically credit your paid bid bond deposit toward settlement.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1C1917] shrink-0 mt-0.5" />
              <span>
                Settle via bank transfer (DP or Full) with inspection photos and COA handover.
              </span>
            </li>
          </ul>
        </article>

        <article className="bg-white border border-stone-200 p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-stone-200 pb-3">
            <CalendarRange className="w-5 h-5 text-[#9A3412]" strokeWidth={1.7} />
            <h2 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
              Artwork &amp; Decor Rent
            </h2>
          </div>
          <ul className="space-y-2.5 text-xs text-stone-600 leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#9A3412] shrink-0 mt-0.5" />
              <span>
                Select start and end dates on eligible works; conflicting dates are auto-blocked.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#9A3412] shrink-0 mt-0.5" />
              <span>
                Breakdown clearly lists rental fee, refundable security deposit, and delivery.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#9A3412] shrink-0 mt-0.5" />
              <span>
                Pre-shipment &amp; return photos (front, back, frame, corners) document condition.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#9A3412] shrink-0 mt-0.5" />
              <span>
                Security deposit is refunded via bank transfer after passing return inspection.
              </span>
            </li>
          </ul>
        </article>
      </section>

      {/* Verification Policies & Studio Contact */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-stone-200 p-6 space-y-5">
          <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 border-b border-stone-200 pb-3">
            Payment, Inspection &amp; Delivery Policy
          </h2>

          <div className="space-y-4 text-xs text-stone-700 leading-relaxed">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#1E3A8A] shrink-0 mt-0.5" strokeWidth={1.7} />
              <div>
                <p className="font-semibold text-stone-900 uppercase tracking-wide">
                  Manual Transfer Verification
                </p>
                <p className="mt-1">
                  All manual transfers are verified directly against official gallery bank
                  statements, not screenshots alone. Include your Order or Rental Code in the
                  transfer note and upload a clear receipt image in Checkout or your Orders portal.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Camera className="w-5 h-5 text-[#1E3A8A] shrink-0 mt-0.5" strokeWidth={1.7} />
              <div>
                <p className="font-semibold text-stone-900 uppercase tracking-wide">
                  Pre-Shipment Condition Photos
                </p>
                <p className="mt-1">
                  Before packing and dispatch, we photograph each work&apos;s front, back, frame,
                  and corners. These photos are saved inside your order or rental record to protect
                  both collector and gallery.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Truck className="w-5 h-5 text-[#1E3A8A] shrink-0 mt-0.5" strokeWidth={1.7} />
              <div>
                <p className="font-semibold text-stone-900 uppercase tracking-wide">
                  Delivery &amp; Remaining Balance
                </p>
                <p className="mt-1">
                  Choose Gallery Van (in-city fragile handling), External Cargo (tracking code &amp;
                  ETA provided), or Studio Self-Pickup by appointment. For DP orders, remaining
                  balance must be confirmed prior to dispatch.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#FBF9F5] border border-stone-200 p-6 space-y-5">
          <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 border-b border-stone-200 pb-3">
            Studio &amp; Payment Info
          </h2>

          {bank && (
            <div className="bg-white border border-stone-200 p-4 space-y-1 text-xs">
              <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-stone-700">
                <Building2 className="w-4 h-4 text-[#1E3A8A]" />
                Primary Bank Account
              </p>
              <p className="text-sm font-bold text-stone-900 pt-1">{bank.bankName}</p>
              <p className="text-base font-bold text-[#1E3A8A] tabular-nums tracking-wide">
                {bank.accountNumber}
              </p>
              <p className="text-stone-600">Account Holder: {bank.accountHolder}</p>
            </div>
          )}

          <div className="space-y-3 text-xs text-stone-700">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-stone-900">Studio Self-Pickup Address</p>
                <p className="mt-0.5">{pickupAddress}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Mail className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-stone-900">Orders &amp; Confirmations</p>
                <a href={`mailto:${orderEmail}`} className="underline hover:text-stone-900">
                  {orderEmail}
                </a>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Mail className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-stone-900">Services &amp; Partnerships</p>
                <a href={`mailto:${studioEmail}`} className="underline hover:text-stone-900">
                  {studioEmail}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
        </>
      )}
    </div>
  );
};
