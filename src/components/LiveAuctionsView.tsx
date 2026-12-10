import React from 'react';
import { Clock, Gavel, ShieldCheck, ArrowUpRight } from 'lucide-react';
import type { PublicAuction } from '../api';
import { AUCTION_STATUS_LABEL, formatCountdown, formatDateTime, formatIdr } from '../assets';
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
  const artworkMap = new Map(artworks.map((a) => [a.id, a]));
  const liveAndScheduled = auctions.filter(
    (a) => a.status === 'active' || a.status === 'scheduled' || a.status === 'paused'
  );
  const completedAuctions = auctions.filter(
    (a) => a.status === 'settled' || a.status === 'ended'
  );

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-10 space-y-12">
      <div className="border-b border-stone-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-stone-500">
            Server-Synchronized Real-Time Auction Room
          </p>
          <h1 className="font-serif-display uppercase text-3xl font-semibold text-stone-900 mt-1">
            Live Sessions & Upcoming Schedule
          </h1>
        </div>
        <p className="text-xs text-stone-600">
          Equipped with anti-sniping protection & automated Proxy Auto-Bid
        </p>
      </div>

      {liveAndScheduled.length === 0 ? (
        <div className="bg-white border border-stone-200 p-12 text-center space-y-2">
          <p className="font-serif-display uppercase text-xl text-stone-800">
            No Active Auction Sessions Right Now
          </p>
          <p className="text-sm text-stone-500">
            Check back soon for upcoming lots or explore artworks available for direct purchase.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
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
                className="bg-white border border-stone-200 grid grid-cols-1 sm:grid-cols-12 cursor-pointer group hover:border-[#1E3A8A] transition-colors"
              >
                <div className="sm:col-span-5 bg-[#EFECE5] min-h-[240px] overflow-hidden">
                  <ArtworkImage
                    src={art.images[0]}
                    alt={art.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                  />
                </div>
                <div className="sm:col-span-7 p-6 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#9A3412] flex items-center gap-1.5">
                        <Gavel className="w-3.5 h-3.5" />
                        {AUCTION_STATUS_LABEL[auc.status] || auc.status}
                      </span>
                      <span className="font-sans tabular-nums text-stone-900 font-semibold flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-stone-500" />
                        {formatCountdown(remainingMs)}
                      </span>
                    </div>

                    <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 mt-2">
                      {art.title}
                    </h2>
                    <p className="text-xs text-stone-600 mt-1">
                      {art.medium} · <span className="tabular-nums">{art.dimensions.label}</span>
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 py-3 border-y border-stone-200 text-xs">
                    <div>
                      <span className="text-stone-500 block">
                        {auc.bidCount > 0 ? 'Highest Bid' : 'Opening Bid'}
                      </span>
                      <span className="font-sans tabular-nums text-lg font-semibold text-stone-900">
                        {formatIdr(auc.bidCount > 0 ? auc.currentBid : auc.openingBid)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-stone-500 block">Bid Increment</span>
                      <span className="font-sans tabular-nums font-medium text-stone-900">
                        {formatIdr(auc.bidIncrement)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-stone-600 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-stone-500" />
                      {auc.requireDeposit
                        ? `Deposit Required ${formatIdr(auc.depositAmount)}`
                        : 'No Deposit Required'}
                    </span>
                    <span className="font-semibold text-[#1E3A8A] inline-flex items-center gap-1">
                      {isScheduled ? 'View Schedule' : 'Enter Bid Room'}
                      <ArrowUpRight className="w-3.5 h-3.5" />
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
                      {formatIdr(auc.currentBid)}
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

      <section className="bg-white border border-stone-200 p-6 md:p-8 space-y-3">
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
