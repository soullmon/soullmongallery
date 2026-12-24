import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Landmark,
  Mail,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { SystemSettings } from '../../shared/types';

const PAYMENT_EXPIRY_HOURS = 24;

interface RefundPolicyViewProps {
  settings?: SystemSettings;
  onOpenTerms: () => void;
  onOpenPrivacy: () => void;
  onOpenWhatsApp: () => void;
}

export const RefundPolicyView: React.FC<RefundPolicyViewProps> = ({
  settings,
  onOpenTerms,
  onOpenPrivacy,
  onOpenWhatsApp,
}) => {
  const orderEmail = settings?.orderEmail || 'order@soullmongallery.com';
  const defaultDp = settings?.defaultRentalDpPercent ?? 50;

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      {/* Header */}
      <header className="border-b border-stone-200 pb-8 space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-stone-500">
          Policies · soullmongallery
        </p>
        <h1 className="font-serif-display text-3xl sm:text-4xl text-stone-900 tracking-wide">
          Refund &amp; Deposit Policy
        </h1>
        <p className="text-sm text-stone-600 max-w-2xl leading-relaxed">
          Clear guidelines covering direct acquisition cancellations, auction bid bond deposits,
          rental security deposits, down payments, and manual bank transfer verification.
        </p>
      </header>

      {/* Summary Highlights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-stone-200 p-5 space-y-2">
          <Clock className="w-5 h-5 text-stone-900" strokeWidth={1.6} />
          <h2 className="font-serif-display text-sm tracking-wider text-stone-900">
            {PAYMENT_EXPIRY_HOURS}-Hour Payment Window
          </h2>
          <p className="text-xs text-stone-600 leading-relaxed">
            Unpaid orders and rental bookings with no uploaded transfer proof are automatically
            cancelled after {PAYMENT_EXPIRY_HOURS} hours so reserved artworks return to the catalog.
          </p>
        </div>
        <div className="bg-white border border-stone-200 p-5 space-y-2">
          <Landmark className="w-5 h-5 text-stone-900" strokeWidth={1.6} />
          <h2 className="font-serif-display text-sm tracking-wider text-stone-900">
            Manual Bank Verification
          </h2>
          <p className="text-xs text-stone-600 leading-relaxed">
            All refunds and deposit releases are processed directly back to the original sender
            bank account after gallery mutation verification.
          </p>
        </div>
        <div className="bg-white border border-stone-200 p-5 space-y-2">
          <ShieldCheck className="w-5 h-5 text-stone-900" strokeWidth={1.6} />
          <h2 className="font-serif-display text-sm tracking-wider text-stone-900">
            Documented Condition Checks
          </h2>
          <p className="text-xs text-stone-600 leading-relaxed">
            Pre-shipment and return inspection photos protect both collectors and the gallery in
            the rare event of transit damage.
          </p>
        </div>
      </div>

      {/* Policy Sections */}
      <div className="space-y-8 text-sm text-stone-700 leading-relaxed">
        <section className="bg-white border border-stone-200 p-6 sm:p-8 space-y-4">
          <h2 className="font-serif-display text-lg text-stone-900 tracking-wide">
            1. Direct Purchases &amp; Cart Checkouts
          </h2>
          <ul className="space-y-2.5 text-xs sm:text-sm text-stone-600">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                <strong>Before Shipping / Crating:</strong> Cancellation requests submitted prior to
                wooden crating or courier dispatch are eligible for a full refund minus any
                non-recoverable bank transfer or international wire fees.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                <strong>After Dispatch:</strong> Original artworks are unique works and final sale
                once shipped. Exceptions apply only if the artwork arrives materially damaged in
                transit or does not match its issued Certificate of Authenticity (COA).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <RotateCcw className="w-4 h-4 text-stone-700 shrink-0 mt-0.5" />
              <span>
                <strong>Transit Damage Claims:</strong> Notify us within <strong>48 hours</strong>{' '}
                of delivery with clear unboxing photos and videos of both the crate/packaging and
                the artwork so we can initiate insurance or gallery replacement review.
              </span>
            </li>
          </ul>
        </section>

        <section className="bg-white border border-stone-200 p-6 sm:p-8 space-y-4">
          <h2 className="font-serif-display text-lg text-stone-900 tracking-wide">
            2. Auction Bid Bond Deposits
          </h2>
          <p className="text-xs sm:text-sm text-stone-600">
            Certain curated auction lots require a refundable bid bond deposit to confirm serious
            bidding participation:
          </p>
          <div className="overflow-x-auto border border-stone-200">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-stone-50 text-stone-700 uppercase tracking-wider">
                <tr>
                  <th className="p-3 border-b border-stone-200">Outcome</th>
                  <th className="p-3 border-b border-stone-200">Deposit Treatment</th>
                  <th className="p-3 border-b border-stone-200">Timeline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-stone-600">
                <tr>
                  <td className="p-3 font-medium text-stone-900">Outbid / Did Not Win</td>
                  <td className="p-3">Refunded in full to the original bank account</td>
                  <td className="p-3">3–5 business days after auction closes</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-stone-900">Winning Bidder (Settled)</td>
                  <td className="p-3">Applied directly toward the final purchase invoice</td>
                  <td className="p-3">Immediate upon settlement</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-stone-900">Winning Bidder (Unpaid Default)</td>
                  <td className="p-3">May be forfeited per auction rules after expiry notice</td>
                  <td className="p-3">After payment deadline lapses</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-stone-200 p-6 sm:p-8 space-y-4">
          <h2 className="font-serif-display text-lg text-stone-900 tracking-wide">
            3. Rental Down Payments &amp; Security Deposits
          </h2>
          <ul className="space-y-2.5 text-xs sm:text-sm text-stone-600">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                <strong>Down Payment (Default {defaultDp}%):</strong> Secures your requested dates
                on the gallery calendar. The remaining balance is due before dispatch or handover.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                <strong>Security Deposit Refund:</strong> Held during the rental period and
                refunded within <strong>3–7 business days</strong> after the artwork is returned and
                passes return condition inspection.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                <strong>Deductions:</strong> Restoration or replacement fees may be deducted from
                the security deposit only for documented damage, missing accessories/frames, or
                unapproved late returns beyond the booked period.
              </span>
            </li>
          </ul>
        </section>

        <section className="bg-white border border-stone-200 p-6 sm:p-8 space-y-4">
          <h2 className="font-serif-display text-lg text-stone-900 tracking-wide">
            4. Requesting a Refund
          </h2>
          <p className="text-xs sm:text-sm text-stone-600">
            To request a cancellation or deposit refund, please include your order or rental code
            (e.g. <span className="font-semibold text-stone-900">SG-CRT-...</span> or{' '}
            <span className="font-semibold text-stone-900">RNT-SG-...</span>), transfer receipt, and
            destination bank account name &amp; number matching the original sender.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href={`mailto:${orderEmail}?subject=${encodeURIComponent('Refund / Deposit Inquiry — soullmongallery')}`}
              className="btn-soullmon-gradient px-5 py-2.5 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2"
            >
              <Mail className="w-3.5 h-3.5" />
              Email {orderEmail}
            </a>
            <button
              type="button"
              onClick={onOpenWhatsApp}
              className="border border-stone-300 bg-white hover:bg-stone-50 text-stone-900 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              Chat via WhatsApp
            </button>
          </div>
        </section>
      </div>

      {/* Cross-links */}
      <div className="border-t border-stone-200 pt-6 flex flex-wrap items-center gap-6 text-xs text-stone-600">
        <span>Related policies:</span>
        <button
          type="button"
          onClick={onOpenTerms}
          className="text-stone-900 font-semibold hover:opacity-70 transition-opacity cursor-pointer"
        >
          General Terms &amp; Conditions
        </button>
        <button
          type="button"
          onClick={onOpenPrivacy}
          className="text-stone-900 font-semibold hover:opacity-70 transition-opacity cursor-pointer"
        >
          Data Protection &amp; Privacy
        </button>
      </div>
    </div>
  );
};
