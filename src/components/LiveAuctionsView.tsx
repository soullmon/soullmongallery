import React from 'react';
import { Clock, Gavel, ShieldCheck, ArrowUpRight } from 'lucide-react';
import type { PublicAuction } from '../api';
import { AUCTION_STATUS_LABEL, formatCountdown, formatDateTime } from '../assets';
import { useCurrency } from '../currency';
import type { Artwork, EditorialContent } from '../../shared/types';
import { ArtworkImage } from './ArtworkImage';

interface LiveAuctionsViewProps {
  artworks: Artwork[];
  auctions: PublicAuction[];
  editorial: EditorialContent;
  serverOffsetMs: number;
  nowTickMs: number;
  onSelectArtwork: (artwork: Artwork) => void;
}

export const LiveAuctionsView: React.FC<LiveAuctionsViewProps> = ({
  artworks,
  auctions,
  editorial,
  serverOffsetMs,
  nowTickMs,
  onSelectArtwork,
}) => {
  const { formatPrice } = useCurrency();
  const artworkMap = new Map(artworks.map((a) => [a.id, a]));
  const liveAndScheduled = auctions.filter(
    (a) => a.status === 'active' || a.status === 'scheduled' || a.status === 'paused'
  );
  const completedAuctions = auctions.filter(
    (a) => a.status === 'settled' || a.status === 'ended'
  );

  return (
    <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-6 sm:py-10 space-y-8 sm:space-y-12">
      <div className="border-b border-stone-200 pb-4 sm:pb-6 flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] sm:text-xs uppercase tracking-widest text-stone-500">
            Server-Synchronized Real-Time Auction Room
          </p>
          <h1 className="font-serif-display uppercase text-2xl sm:text-3xl font-semibold text-stone-900 mt-1">
            Live Sessions & Upcoming Schedule
          </h1>
        </div>
        <p className="text-xs text-stone-600">
          Equipped with anti-sniping protection & automated Proxy Auto-Bid
        </p>
      </div>

      {liveAndScheduled.length === 0 ? (
        <div className="bg-white border border-stone-200 p-10 text-center space-y-2 rounded-lg sm:rounded-none">
          <p className="font-serif-display uppercase text-lg sm:text-xl text-stone-800">
            No Active Auction Sessions Right Now
          </p>
          <p className="text-xs sm:text-sm text-stone-500">
            Check back soon for upcoming lots or explore artworks available for direct purchase.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6">
          {liveAndScheduled.map((auc) => {
            const art = artworkMap.get(auc.artworkId);
            if (!art) return null;

            const isScheduled = auc.status === 'scheduled';
            const targetMs = isScheduled
              ? Date.parse(auc.startTime)
              : Date.parse(auc.endTime);
            const remainingMs = Math.max(0, targetMs - (nowTickMs + serverOffsetMs));

            return (
              <div
                key={auc.id}
                onClick={() => onSelectArtwork(art)}
                className="bg-white border border-stone-200 rounded-lg sm:rounded-none overflow-hidden flex flex-row items-stretch cursor-pointer group hover:border-[#1E3A8A] transition-colors"
              >
                <div className="w-28 sm:w-40 md:w-44 min-h-[124px] bg-[#EFECE5] shrink-0 overflow-hidden">
                  <ArtworkImage
                    src={art.images[0]}
                    alt={art.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                  />
                </div>
                <div className="flex-1 min-w-0 p-3 sm:p-5 flex flex-col justify-between space-y-2 sm:space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs">
                      <span className="font-semibold text-[#9A3412] flex items-center gap-1 truncate">
                        <Gavel className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                        {AUCTION_STATUS_LABEL[auc.status] || auc.status}
                      </span>
                      <span className="font-sans tabular-nums text-stone-900 font-semibold flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-stone-500" />
                        {formatCountdown(remainingMs)}
                      </span>
                    </div>

                    <h2 className="font-serif-display uppercase text-sm sm:text-xl font-semibold text-stone-900 mt-1 line-clamp-1">
                      {art.title}
                    </h2>
                    <p className="text-[11px] sm:text-xs text-stone-600 mt-0.5 truncate">
                      {art.medium} · <span className="tabular-nums">{art.dimensions.label}</span>
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:gap-4 py-1.5 sm:py-3 border-y border-stone-200 text-[11px] sm:text-xs">
                    <div className="min-w-0">
                      <span className="text-stone-500 block truncate">
                        {auc.bidCount > 0 ? 'Highest Bid' : 'Opening Bid'}
                      </span>
                      <span className="font-sans tabular-nums text-sm sm:text-lg font-bold text-stone-900 block truncate">
                        {formatPrice(auc.bidCount > 0 ? auc.currentBid : auc.openingBid)}
                      </span>
                    </div>
                    <div className="text-right min-w-0">
                      <span className="text-stone-500 block truncate">Bid Increment</span>
                      <span className="font-sans tabular-nums font-medium text-stone-900 block truncate">
                        {formatPrice(auc.bidIncrement)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs">
                    <span className="text-stone-600 flex items-center gap-1 truncate">
                      <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-stone-500 shrink-0" />
                      <span className="truncate">
                        {auc.requireDeposit
                          ? `Deposit ${formatPrice(auc.depositAmount)}`
                          : 'No Deposit Required'}
                      </span>
                    </span>
                    <span className="font-semibold text-[#1E3A8A] inline-flex items-center gap-1 shrink-0">
                      {isScheduled ? 'Schedule' : 'Enter Bid'}
                      <ArrowUpRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {completedAuctions.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900">
            Completed Auction History
          </h2>
          <div className="bg-white border border-stone-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-[#FBF9F5] text-stone-500 uppercase">
                <tr>
                  <th className="py-3 px-4 font-medium">Session / Artwork</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Winner</th>
                  <th className="py-3 px-4 font-medium text-right">Final Price</th>
                  <th className="py-3 px-4 font-medium text-right">Closed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {completedAuctions.map((auc) => (
                  <tr key={auc.id} className="hover:bg-stone-50">
                    <td className="py-3 px-4 font-medium text-stone-900">{auc.title}</td>
                    <td className="py-3 px-4 text-stone-600">
                      {AUCTION_STATUS_LABEL[auc.status] || auc.status}
                    </td>
                    <td className="py-3 px-4 text-stone-700">
                      {auc.highestBidderAlias || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-sans tabular-nums font-semibold text-stone-900">
                      {formatPrice(auc.currentBid)}
                    </td>
                    <td className="py-3 px-4 text-right text-stone-500">
                      {formatDateTime(auc.endTime)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="bg-white border border-stone-200 p-4 sm:p-6 md:p-8 space-y-3">
        <h3 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
          Official Gallery Auction Rules
        </h3>
        <ul className="space-y-2 text-xs text-stone-700 list-disc pl-5 leading-relaxed">
          {editorial.auctionRules.map((rule, i) => (
            <li key={i}>{rule}</li>
          ))}
        </ul>
      </section>
    </div>
  );
};
