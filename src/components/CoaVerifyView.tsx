import React, { useState } from 'react';
import { BadgeCheck, Loader2, Search, ShieldAlert } from 'lucide-react';
import { api } from '../api';

type VerifyResult = Awaited<ReturnType<typeof api.verifyCoa>>;

interface CoaVerifyViewProps {
  onOpenPortal: () => void;
}

export const CoaVerifyView: React.FC<CoaVerifyViewProps> = ({ onOpenPortal }) => {
  const [certQuery, setCertQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<VerifyResult | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = certQuery.trim();
    if (!cleaned) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await api.verifyCoa(cleaned);
      setResult(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No matching Certificate of Authenticity found for that number.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-10 sm:py-16 space-y-10">
      <header className="text-center space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-stone-500">
          Explore · soullmongallery Registry
        </p>
        <h1 className="font-serif-display text-3xl sm:text-4xl text-stone-900 tracking-wide">
          Verify Certificate of Authenticity
        </h1>
        <p className="text-sm text-stone-600 max-w-xl mx-auto leading-relaxed">
          Enter the certificate number printed on your artwork&apos;s COA document (for example{' '}
          <span className="font-semibold text-stone-800">COA-SG-2023-001</span>) to confirm
          provenance and authenticity in the official soullmongallery archive.
        </p>
      </header>

      <form
        onSubmit={handleVerify}
        className="bg-white border border-stone-200 p-4 sm:p-5 flex flex-col sm:flex-row gap-3 shadow-sm"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={certQuery}
            onChange={(e) => setCertQuery(e.target.value)}
            placeholder="Enter COA number (e.g. COA-SG-2023-001)"
            aria-label="Certificate of Authenticity number"
            className="w-full border border-stone-300 pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-stone-900"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !certQuery.trim()}
          className="btn-soullmon-gradient disabled:opacity-60 px-6 py-2.5 text-xs font-semibold uppercase tracking-wider inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Checking...
            </>
          ) : (
            'Verify COA'
          )}
        </button>
      </form>

      {error && (
        <div className="bg-rose-50 border border-rose-200 p-5 flex items-start gap-3 text-rose-800">
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs sm:text-sm">
            <p className="font-semibold">Certificate Not Verified</p>
            <p>{error}</p>
          </div>
        </div>
      )}

      {result && (
        <div className="bg-white border border-emerald-300 p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3 border-b border-stone-200 pb-5">
            <BadgeCheck className="w-7 h-7 text-emerald-700 shrink-0" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-700">
                Official Record Verified
              </p>
              <h2 className="font-serif-display text-2xl text-stone-900 mt-1">{result.title}</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                {result.artist} · {result.year} · Accession {result.accessionNumber}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="bg-stone-50 border border-stone-200 p-3.5">
              <p className="text-stone-500 uppercase tracking-wider text-[10px]">Certificate No.</p>
              <p className="text-stone-900 font-semibold mt-1">{result.coa.certificateNo}</p>
            </div>
            <div className="bg-stone-50 border border-stone-200 p-3.5">
              <p className="text-stone-500 uppercase tracking-wider text-[10px]">Issued &amp; Signed</p>
              <p className="text-stone-900 font-semibold mt-1">
                {result.coa.issuedDate} · {result.coa.signedBy}
              </p>
            </div>
            <div className="bg-stone-50 border border-stone-200 p-3.5">
              <p className="text-stone-500 uppercase tracking-wider text-[10px]">Medium</p>
              <p className="text-stone-900 font-medium mt-1">{result.medium}</p>
            </div>
            <div className="bg-stone-50 border border-stone-200 p-3.5">
              <p className="text-stone-500 uppercase tracking-wider text-[10px]">Dimensions</p>
              <p className="text-stone-900 font-medium mt-1">{result.dimensions}</p>
            </div>
            <div className="bg-stone-50 border border-stone-200 p-3.5 sm:col-span-2">
              <p className="text-stone-500 uppercase tracking-wider text-[10px]">Verification Hash</p>
              <p className="text-stone-900 font-medium mt-1 break-all">
                {result.coa.verificationHash}
              </p>
            </div>
          </div>

          {result.provenance?.length > 0 && (
            <div className="space-y-3 pt-2">
              <h3 className="font-serif-display text-sm tracking-wider text-stone-900">
                Provenance History
              </h3>
              <ul className="divide-y divide-stone-100 border border-stone-200 text-xs">
                {result.provenance.map((entry, idx) => (
                  <li key={`${entry.year}-${idx}`} className="p-3 flex items-start gap-4">
                    <span className="font-semibold text-stone-900 tabular-nums shrink-0 w-12">
                      {entry.year}
                    </span>
                    <div className="min-w-0">
                      <p className="text-stone-800 font-medium">{entry.event}</p>
                      <p className="text-stone-500">{entry.holder}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="text-center text-xs text-stone-500 pt-2">
        Looking for your purchased artworks and orders?{' '}
        <button
          type="button"
          onClick={onOpenPortal}
          className="text-stone-900 font-semibold hover:opacity-70 transition-opacity cursor-pointer"
        >
          Open Collector Portal
        </button>
      </div>
    </div>
  );
};
