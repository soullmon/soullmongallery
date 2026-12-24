import React from 'react';
import {
  Box,
  Camera,
  Globe2,
  MapPin,
  Package,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import type { SystemSettings } from '../../shared/types';
import { useCurrency } from '../currency';

interface ShippingGuideViewProps {
  settings?: SystemSettings;
  onOpenCatalog: () => void;
  onOpenRefund: () => void;
  onOpenWhatsApp: () => void;
}

export const ShippingGuideView: React.FC<ShippingGuideViewProps> = ({
  settings,
  onOpenCatalog,
  onOpenRefund,
  onOpenWhatsApp,
}) => {
  const { formatPrice } = useCurrency();
  const divisor = settings?.volumetricDivisor ?? 5000;
  const ratePerKg = settings?.ratePerKgIdr ?? 45000;
  const crateBase = settings?.woodenCrateBaseIdr ?? 350000;
  const cratePerM2 = settings?.woodenCratePerM2Idr ?? 250000;
  const insurancePct = settings?.insuranceRatePercent ?? 0.75;
  const pickupAddress =
    settings?.pickupAddress || 'soullmongallery Studio — Jakarta (by appointment)';

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      {/* Header */}
      <header className="border-b border-stone-200 pb-8 space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-stone-500">
          Policies · soullmongallery
        </p>
        <h1 className="font-serif-display text-3xl sm:text-4xl text-stone-900 tracking-wide">
          Shipping &amp; Crating Guide
        </h1>
        <p className="text-sm text-stone-600 max-w-2xl leading-relaxed">
          Every artwork leaves our studio wrapped in archival protection, inspected on camera, and
          dispatched through dedicated art transport, fragile cargo, or scheduled studio pickup.
        </p>
      </header>

      {/* Shipping Modes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-stone-200 p-6 space-y-3">
          <Truck className="w-5 h-5 text-stone-900" strokeWidth={1.6} />
          <h2 className="font-serif-display text-sm tracking-wider text-stone-900">
            Gallery Courier / Van
          </h2>
          <p className="text-xs text-stone-600 leading-relaxed">
            Recommended for Jabodetabek and nearby regions. Handled directly by our gallery driver
            with flexible handover scheduling and optional installation guidance.
          </p>
        </div>

        <div className="bg-white border border-stone-200 p-6 space-y-3">
          <Globe2 className="w-5 h-5 text-stone-900" strokeWidth={1.6} />
          <h2 className="font-serif-display text-sm tracking-wider text-stone-900">
            Cargo &amp; International Freight
          </h2>
          <p className="text-xs text-stone-600 leading-relaxed">
            Nationwide trucking cargo and international express art freight (DHL / FedEx / customs
            brokers). Tracking codes (resi) are shared directly inside your Orders portal.
          </p>
        </div>

        <div className="bg-white border border-stone-200 p-6 space-y-3">
          <Store className="w-5 h-5 text-stone-900" strokeWidth={1.6} />
          <h2 className="font-serif-display text-sm tracking-wider text-stone-900">
            Studio Self Pickup
          </h2>
          <p className="text-xs text-stone-600 leading-relaxed">
            Collect your artwork in person at zero shipping cost after payment verification and
            appointment confirmation.
          </p>
          <p className="text-[11px] text-stone-500 flex items-start gap-1.5 pt-1 border-t border-stone-100">
            <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-stone-400" />
            <span>{pickupAddress}</span>
          </p>
        </div>
      </div>

      {/* Live Rate Formula */}
      <section className="bg-white border border-stone-200 p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2.5">
          <Package className="w-5 h-5 text-stone-900" strokeWidth={1.6} />
          <h2 className="font-serif-display text-lg text-stone-900 tracking-wide">
            Volumetric Weight &amp; Crating Rates
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
          Shipping fees are calculated automatically at checkout using the higher value between the
          actual weight and the volumetric weight of the packed artwork:
        </p>

        <div className="bg-stone-50 border border-stone-200 p-4 text-xs sm:text-sm text-stone-800">
          <p className="font-semibold">
            Volumetric Weight (kg) = (Packed Length × Packed Width × Packed Height in cm) ÷{' '}
            <span className="tabular-nums">{divisor.toLocaleString()}</span>
          </p>
          <p className="text-xs text-stone-500 mt-1">
            Chargeable weight = max(Actual Weight, Volumetric Weight)
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
          <div className="border border-stone-200 p-4">
            <p className="text-[11px] uppercase tracking-wider text-stone-500">Base Cargo Rate</p>
            <p className="text-lg font-semibold text-stone-900 mt-1 tabular-nums">
              {formatPrice(ratePerKg)} <span className="text-xs font-normal text-stone-500">/ kg</span>
            </p>
          </div>
          <div className="border border-stone-200 p-4">
            <p className="text-[11px] uppercase tracking-wider text-stone-500">Wooden Crate</p>
            <p className="text-lg font-semibold text-stone-900 mt-1 tabular-nums">
              {formatPrice(crateBase)}{' '}
              <span className="text-xs font-normal text-stone-500">
                + {formatPrice(cratePerM2)}/m²
              </span>
            </p>
          </div>
          <div className="border border-stone-200 p-4">
            <p className="text-[11px] uppercase tracking-wider text-stone-500">Transit Insurance</p>
            <p className="text-lg font-semibold text-stone-900 mt-1 tabular-nums">
              {insurancePct}%{' '}
              <span className="text-xs font-normal text-stone-500">of artwork value</span>
            </p>
          </div>
        </div>
      </section>

      {/* Packing & Inspection Steps */}
      <section className="bg-white border border-stone-200 p-6 sm:p-8 space-y-5">
        <h2 className="font-serif-display text-lg text-stone-900 tracking-wide">
          Archival Packing &amp; Pre-Ship Inspection
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs sm:text-sm text-stone-600">
          <div className="flex items-start gap-3">
            <Camera className="w-5 h-5 text-stone-900 shrink-0 mt-0.5" strokeWidth={1.6} />
            <div>
              <h3 className="font-semibold text-stone-900 text-xs uppercase tracking-wider">
                Condition Photos Before Packing
              </h3>
              <p className="mt-1 leading-relaxed">
                We upload front, back, frame, and corner photographs to your order portal before
                sealing the package so you can review exact condition prior to dispatch.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Box className="w-5 h-5 text-stone-900 shrink-0 mt-0.5" strokeWidth={1.6} />
            <div>
              <h3 className="font-semibold text-stone-900 text-xs uppercase tracking-wider">
                Multi-Layer Protection &amp; Crating
              </h3>
              <p className="mt-1 leading-relaxed">
                Each piece is wrapped in acid-free glassine, corner guards, foam board, and thick
                bubble wrap. Custom wooden crates are strongly recommended for framed, fragile, or
                international shipments.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 sm:col-span-2">
            <ShieldCheck className="w-5 h-5 text-stone-900 shrink-0 mt-0.5" strokeWidth={1.6} />
            <div>
              <h3 className="font-semibold text-stone-900 text-xs uppercase tracking-wider">
                Certificate of Authenticity &amp; Duties
              </h3>
              <p className="mt-1 leading-relaxed">
                Signed Certificates of Authenticity travel securely with the artwork (or via
                tracked envelope on request). For international destinations, import duties, taxes,
                and customs clearance charges are borne by the recipient unless quoted otherwise.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 pt-6">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenCatalog}
            className="btn-soullmon-gradient px-5 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            Browse Artworks
          </button>
          <button
            type="button"
            onClick={onOpenWhatsApp}
            className="border border-stone-300 bg-white hover:bg-stone-50 text-stone-900 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            Request Custom Crate Quote
          </button>
        </div>
        <button
          type="button"
          onClick={onOpenRefund}
          className="text-xs font-semibold text-stone-700 hover:text-stone-900 transition-colors cursor-pointer"
        >
          View Refund &amp; Deposit Policy →
        </button>
      </div>
    </div>
  );
};
