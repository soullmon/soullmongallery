import React, { useMemo } from 'react';
import { Calendar, ExternalLink, Mail, MapPin, Sparkles } from 'lucide-react';
import type {
  Artwork,
  EditorialContent,
  GalleryEvent,
  GalleryEventStatus,
  SystemSettings,
} from '../../shared/types';

interface EventsExhibitionsViewProps {
  events: GalleryEvent[];
  artworks: Artwork[];
  editorial?: EditorialContent;
  settings?: SystemSettings;
  onSelectArtwork: (artworkId: string) => void;
  onOpenWhatsApp: () => void;
  onOpenCatalog: () => void;
}

interface ExhibitionItem {
  key: string;
  year: string;
  event: string;
  holder: string;
  artworks: { id: string; title: string; image?: string }[];
}

const STATUS_BADGE: Record<GalleryEventStatus, string> = {
  upcoming: 'bg-blue-50 text-blue-800 border-blue-200',
  ongoing: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  past: 'bg-stone-100 text-stone-600 border-stone-200',
};

const STATUS_ORDER: Record<GalleryEventStatus, number> = {
  ongoing: 0,
  upcoming: 1,
  past: 2,
};

export const EventsExhibitionsView: React.FC<EventsExhibitionsViewProps> = ({
  events,
  artworks,
  editorial,
  settings,
  onSelectArtwork,
  onOpenWhatsApp,
  onOpenCatalog,
}) => {
  const studioEmail = settings?.studioEmail || 'studio@soullmongallery.com';
  const pickupAddress = settings?.pickupAddress || 'Jakarta Studio — By Appointment';

  const sortedEvents = useMemo(() => {
    return [...events].sort((a, b) => {
      const orderDiff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
      if (orderDiff !== 0) return orderDiff;
      return (b.startDate || '').localeCompare(a.startDate || '');
    });
  }, [events]);

  const artworksById = useMemo(() => {
    const map = new Map<string, Artwork>();
    for (const a of artworks) map.set(a.id, a);
    return map;
  }, [artworks]);

  const exhibitions = useMemo<ExhibitionItem[]>(() => {
    const grouped = new Map<string, ExhibitionItem>();
    for (const art of artworks) {
      for (const p of art.provenance || []) {
        const lower = (p.event || '').toLowerCase();
        if (
          !lower.includes('exhibit') &&
          !lower.includes('show') &&
          !lower.includes('fair') &&
          !lower.includes('season') &&
          !lower.includes('released') &&
          !lower.includes('pameran') &&
          !lower.includes('biennale')
        ) {
          continue;
        }
        const key = `${p.year}::${p.event}`.toLowerCase();
        const existing = grouped.get(key);
        if (existing) {
          if (!existing.artworks.some((x) => x.id === art.id)) {
            existing.artworks.push({ id: art.id, title: art.title, image: art.images?.[0] });
          }
        } else {
          grouped.set(key, {
            key,
            year: p.year || '—',
            event: p.event,
            holder: p.holder || 'soullmongallery',
            artworks: [{ id: art.id, title: art.title, image: art.images?.[0] }],
          });
        }
      }
    }
    return Array.from(grouped.values()).sort((a, b) => b.year.localeCompare(a.year));
  }, [artworks]);

  const featuredArtworks = useMemo(
    () => artworks.filter((a) => a.featured || a.status === 'upcoming').slice(0, 3),
    [artworks]
  );

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
      {/* Header */}
      <header className="border-b border-stone-200 pb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-stone-500">
            Explore · soullmongallery
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl text-stone-900 tracking-wide">
            Event &amp; Exhibition
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            {editorial?.curatorialNote ||
              'Explore selected exhibitions, seasonal releases, and private viewing opportunities presented by soullmongallery.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenWhatsApp}
            className="btn-soullmon-gradient px-5 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            Book Private Viewing
          </button>
          <a
            href={`mailto:${studioEmail}?subject=${encodeURIComponent('Exhibition & Event Inquiry')}`}
            className="border border-stone-300 bg-white hover:bg-stone-50 text-stone-900 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
          >
            <Mail className="w-3.5 h-3.5" />
            Inquire
          </a>
        </div>
      </header>

      {/* CMS-Managed Events & Exhibitions */}
      {sortedEvents.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-serif-display text-xl text-stone-900 tracking-wide">
              Scheduled Exhibitions &amp; Events
            </h2>
            <span className="text-xs text-stone-500 tabular-nums">
              {sortedEvents.length} event{sortedEvents.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {sortedEvents.map((evt) => {
              const linked = (evt.linkedArtworkIds || [])
                .map((id) => artworksById.get(id))
                .filter((x): x is Artwork => Boolean(x));

              return (
                <article
                  key={evt.id}
                  className="bg-white border border-stone-200 flex flex-col overflow-hidden"
                >
                  {evt.imageUrl && (
                    <div className="aspect-[16/9] bg-stone-100 overflow-hidden">
                      <img
                        src={evt.imageUrl}
                        alt={evt.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-6 flex-1 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 border ${STATUS_BADGE[evt.status]}`}
                      >
                        {evt.status}
                      </span>
                      <span className="text-xs text-stone-500 tabular-nums inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {evt.startDate}
                        {evt.endDate ? ` — ${evt.endDate}` : ''}
                      </span>
                    </div>

                    <h3 className="font-serif-display text-xl text-stone-900 leading-snug">
                      {evt.title}
                    </h3>

                    {evt.location && (
                      <p className="text-xs text-stone-600 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        <span>{evt.location}</span>
                      </p>
                    )}

                    {evt.description && (
                      <p className="text-xs sm:text-sm text-stone-600 leading-relaxed whitespace-pre-line">
                        {evt.description}
                      </p>
                    )}

                    {linked.length > 0 && (
                      <div className="pt-2 flex flex-wrap gap-2">
                        {linked.slice(0, 4).map((art) => (
                          <button
                            key={art.id}
                            type="button"
                            onClick={() => onSelectArtwork(art.id)}
                            className="inline-flex items-center gap-2 border border-stone-200 bg-stone-50 hover:border-stone-900 pr-2.5 transition-colors cursor-pointer"
                          >
                            {art.images?.[0] && (
                              <img
                                src={art.images[0]}
                                alt={art.title}
                                className="w-8 h-8 object-cover"
                              />
                            )}
                            <span className="text-[11px] font-medium text-stone-800 max-w-[120px] truncate">
                              {art.title}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-auto pt-3 flex flex-wrap items-center gap-3">
                      {evt.externalUrl && (
                        <a
                          href={evt.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-soullmon-gradient px-4 py-2 text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
                        >
                          RSVP / Details
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={onOpenWhatsApp}
                        className="border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
                      >
                        Inquire on WhatsApp
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Exhibition History & Seasonal Releases from Artwork Provenance */}
      <section className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-serif-display text-xl text-stone-900 tracking-wide">
            Exhibition &amp; Release Archive
          </h2>
          <span className="text-xs text-stone-500 tabular-nums">
            {exhibitions.length} record{exhibitions.length === 1 ? '' : 's'}
          </span>
        </div>

        {exhibitions.length === 0 && sortedEvents.length === 0 ? (
          <div className="bg-white border border-stone-200 p-8 text-center space-y-3">
            <Calendar className="w-6 h-6 text-stone-400 mx-auto" />
            <p className="text-sm text-stone-600">
              No exhibitions are currently listed. Check back soon or contact the studio for
              upcoming private previews.
            </p>
          </div>
        ) : exhibitions.length === 0 ? (
          <p className="text-xs text-stone-500">
            No archived provenance exhibitions yet.
          </p>
        ) : (
          <div className="divide-y divide-stone-200 border border-stone-200 bg-white">
            {exhibitions.map((item) => (
              <div
                key={item.key}
                className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5"
              >
                <div className="flex items-start gap-5 min-w-0">
                  <span className="font-serif-display text-2xl text-stone-900 tabular-nums shrink-0 w-16">
                    {item.year}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm sm:text-base font-semibold text-stone-900">
                      {item.event}
                    </h3>
                    <p className="text-xs text-stone-500 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{item.holder}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {item.artworks.slice(0, 4).map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => onSelectArtwork(art.id)}
                      title={`View ${art.title}`}
                      className="flex items-center gap-2 border border-stone-200 bg-stone-50 hover:border-stone-900 pr-2.5 transition-colors cursor-pointer"
                    >
                      {art.image ? (
                        <img
                          src={art.image}
                          alt={art.title}
                          className="w-10 h-10 object-cover"
                        />
                      ) : (
                        <div className="w-10 h-10 bg-stone-200" />
                      )}
                      <span className="text-[11px] font-medium text-stone-800 max-w-[120px] truncate">
                        {art.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Featured Works on View */}
      {featuredArtworks.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-serif-display text-xl text-stone-900 tracking-wide inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-stone-500" />
              Featured Highlights
            </h2>
            <button
              type="button"
              onClick={onOpenCatalog}
              className="text-xs font-semibold text-stone-700 hover:text-stone-900 transition-colors cursor-pointer"
            >
              View Full Catalog →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredArtworks.map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => onSelectArtwork(art.id)}
                className="group text-left bg-white border border-stone-200 hover:border-stone-900 transition-colors cursor-pointer overflow-hidden"
              >
                <div className="aspect-[4/3] bg-stone-100 overflow-hidden">
                  {art.images?.[0] && (
                    <img
                      src={art.images[0]}
                      alt={art.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  )}
                </div>
                <div className="p-4 space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-stone-500">
                    {art.year} · {art.category}
                  </p>
                  <h3 className="font-serif-display text-base text-stone-900">{art.title}</h3>
                  <p className="text-xs text-stone-600 truncate">{art.medium}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Private Viewing Info */}
      <section className="bg-black text-stone-200 p-7 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-stone-400">
            Studio Visits &amp; Collaborations
          </p>
          <h2 className="font-serif-display text-2xl text-white tracking-wide">
            Plan a Private Exhibition Preview
          </h2>
          <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
            Gallery Location: {pickupAddress}. Reach our curatorial team for collector previews,
            corporate rentals, or exhibition partnerships.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenWhatsApp}
          className="btn-soullmon-gradient px-6 py-3 text-xs font-semibold uppercase tracking-wider shrink-0 cursor-pointer"
        >
          Schedule Visit
        </button>
      </section>
    </div>
  );
};
