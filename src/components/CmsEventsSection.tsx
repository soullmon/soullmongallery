import React, { useState } from 'react';
import {
  Calendar,
  Edit3,
  ExternalLink,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Artwork, GalleryEvent, GalleryEventStatus } from '../../shared/types';
import { api } from '../api';

interface CmsEventsSectionProps {
  events: GalleryEvent[];
  artworks: Artwork[];
  onUpdated: (message: string) => void;
  onError: (message: string) => void;
}

interface EventDraft {
  title: string;
  status: GalleryEventStatus;
  startDate: string;
  endDate: string;
  location: string;
  description: string;
  imageUrl: string;
  externalUrl: string;
  linkedArtworkIds: string[];
  featured: boolean;
}

const EMPTY_DRAFT = (): EventDraft => ({
  title: '',
  status: 'upcoming',
  startDate: new Date().toISOString().slice(0, 10),
  endDate: '',
  location: '',
  description: '',
  imageUrl: '',
  externalUrl: '',
  linkedArtworkIds: [],
  featured: false,
});

const STATUS_BADGE: Record<GalleryEventStatus, string> = {
  upcoming: 'bg-blue-50 text-blue-800 border-blue-200',
  ongoing: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  past: 'bg-stone-100 text-stone-600 border-stone-200',
};

const fileToBase64 = (file: File): Promise<{ fileName: string; mimeType: string; base64Data: string }> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      const base64Data = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      resolve({
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
        base64Data,
      });
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

export const CmsEventsSection: React.FC<CmsEventsSectionProps> = ({
  events,
  artworks,
  onUpdated,
  onError,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EventDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const openCreate = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT());
    setFormOpen(true);
  };

  const openEdit = (evt: GalleryEvent) => {
    setEditingId(evt.id);
    setDraft({
      title: evt.title,
      status: evt.status,
      startDate: evt.startDate,
      endDate: evt.endDate || '',
      location: evt.location || '',
      description: evt.description || '',
      imageUrl: evt.imageUrl || '',
      externalUrl: evt.externalUrl || '',
      linkedArtworkIds: evt.linkedArtworkIds || [],
      featured: Boolean(evt.featured),
    });
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      onError('Image must be 8 MB or smaller.');
      return;
    }
    setUploading(true);
    try {
      const payload = await fileToBase64(file);
      const res = await api.adminUploadEditorialImage(payload);
      setDraft((prev) => ({ ...prev, imageUrl: res.imageUrl }));
      onUpdated('Event poster uploaded.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setUploading(false);
    }
  };

  const toggleLinkedArtwork = (artId: string) => {
    setDraft((prev) => ({
      ...prev,
      linkedArtworkIds: prev.linkedArtworkIds.includes(artId)
        ? prev.linkedArtworkIds.filter((id) => id !== artId)
        : [...prev.linkedArtworkIds, artId],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) {
      onError('Event title is required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: draft.title.trim(),
        status: draft.status,
        startDate: draft.startDate.trim(),
        endDate: draft.endDate.trim() || undefined,
        location: draft.location.trim(),
        description: draft.description.trim(),
        imageUrl: draft.imageUrl.trim() || undefined,
        externalUrl: draft.externalUrl.trim() || undefined,
        linkedArtworkIds: draft.linkedArtworkIds,
        featured: draft.featured,
      };
      if (editingId) {
        await api.adminUpdateEvent(editingId, payload);
        onUpdated(`Event "${payload.title}" updated.`);
      } else {
        await api.adminCreateEvent(payload);
        onUpdated(`Event "${payload.title}" created.`);
      }
      closeForm();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save event.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (evt: GalleryEvent) => {
    setDeletingId(evt.id);
    try {
      await api.adminDeleteEvent(evt.id);
      onUpdated(`Event "${evt.title}" deleted.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete event.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-stone-200 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900">
            Events &amp; Exhibitions
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Publish upcoming exhibitions, private previews, art fairs, and past gallery shows.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="btn-soullmon-gradient px-4 py-2.5 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Event
        </button>
      </div>

      {/* Create / Edit Form */}
      {formOpen && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-stone-900 p-6 space-y-5 text-xs"
        >
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <h3 className="font-serif-display text-lg text-stone-900 uppercase">
              {editingId ? 'Edit Event / Exhibition' : 'New Event / Exhibition'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              className="text-stone-500 hover:text-stone-900 cursor-pointer"
              aria-label="Close form"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-stone-600 mb-1">Title *</label>
              <input
                type="text"
                required
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="e.g. Solo Exhibition: Layers of Light"
                className="w-full border border-stone-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-stone-600 mb-1">Status</label>
              <select
                value={draft.status}
                onChange={(e) =>
                  setDraft({ ...draft, status: e.target.value as GalleryEventStatus })
                }
                className="w-full border border-stone-300 bg-white px-3 py-2"
              >
                <option value="upcoming">Upcoming</option>
                <option value="ongoing">Ongoing</option>
                <option value="past">Past</option>
              </select>
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700 font-medium">
                <input
                  type="checkbox"
                  checked={draft.featured}
                  onChange={(e) => setDraft({ ...draft, featured: e.target.checked })}
                  className="h-4 w-4 accent-stone-900"
                />
                Featured highlight
              </label>
            </div>

            <div>
              <label className="block text-stone-600 mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={draft.startDate}
                onChange={(e) => setDraft({ ...draft, startDate: e.target.value })}
                className="w-full border border-stone-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-stone-600 mb-1">End Date (Optional)</label>
              <input
                type="date"
                value={draft.endDate}
                onChange={(e) => setDraft({ ...draft, endDate: e.target.value })}
                className="w-full border border-stone-300 px-3 py-2"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-stone-600 mb-1">Location / Venue</label>
              <input
                type="text"
                value={draft.location}
                onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                placeholder="e.g. Kemang Art Space, South Jakarta"
                className="w-full border border-stone-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-stone-600 mb-1">Description</label>
            <textarea
              rows={4}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="Curatorial statement, opening hours, RSVP instructions, or highlights..."
              className="w-full border border-stone-300 px-3 py-2 leading-relaxed resize-y"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-stone-600">Poster / Cover Image</label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 border border-stone-300 bg-stone-50 hover:bg-stone-100 px-3 py-2 cursor-pointer font-medium text-stone-800">
                  {uploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {uploading ? 'Uploading...' : 'Upload Image'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>
                {draft.imageUrl && (
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, imageUrl: '' })}
                    className="text-rose-600 hover:underline cursor-pointer"
                  >
                    Remove image
                  </button>
                )}
              </div>
              {draft.imageUrl && (
                <img
                  src={draft.imageUrl}
                  alt="Event preview"
                  className="h-32 w-auto object-cover border border-stone-200 mt-2"
                />
              )}
            </div>

            <div>
              <label className="block text-stone-600 mb-1">RSVP / External Link (Optional)</label>
              <input
                type="url"
                value={draft.externalUrl}
                onChange={(e) => setDraft({ ...draft, externalUrl: e.target.value })}
                placeholder="https://..."
                className="w-full border border-stone-300 px-3 py-2"
              />
            </div>
          </div>

          {artworks.length > 0 && (
            <div className="space-y-2">
              <label className="block text-stone-600">
                Linked Artworks ({draft.linkedArtworkIds.length} selected)
              </label>
              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto border border-stone-200 p-2.5 bg-stone-50">
                {artworks.map((art) => {
                  const selected = draft.linkedArtworkIds.includes(art.id);
                  return (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => toggleLinkedArtwork(art.id)}
                      className={`inline-flex items-center gap-1.5 border px-2 py-1 text-[11px] transition-colors cursor-pointer ${
                        selected
                          ? 'bg-stone-900 text-white border-stone-900'
                          : 'bg-white text-stone-700 border-stone-300 hover:border-stone-600'
                      }`}
                    >
                      {art.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-200">
            <button
              type="button"
              onClick={closeForm}
              className="border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="bg-stone-900 hover:bg-stone-700 disabled:bg-stone-400 text-white px-5 py-2 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {editingId ? 'Save Changes' : 'Publish Event'}
            </button>
          </div>
        </form>
      )}

      {/* List */}
      {events.length === 0 ? (
        <div className="bg-white border border-stone-200 p-10 text-center space-y-2">
          <Calendar className="w-6 h-6 text-stone-400 mx-auto" />
          <p className="text-sm font-medium text-stone-800">No events added yet</p>
          <p className="text-xs text-stone-500">
            Click &ldquo;Add Event&rdquo; above to publish your first exhibition or preview.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-stone-200 divide-y divide-stone-200">
          {events.map((evt) => (
            <div
              key={evt.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-4 min-w-0">
                {evt.imageUrl ? (
                  <img
                    src={evt.imageUrl}
                    alt={evt.title}
                    className="w-20 h-16 object-cover border border-stone-200 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-16 bg-stone-100 border border-stone-200 flex items-center justify-center shrink-0">
                    <Calendar className="w-5 h-5 text-stone-400" />
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-stone-900">{evt.title}</h3>
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 border ${STATUS_BADGE[evt.status]}`}
                    >
                      {evt.status}
                    </span>
                    {evt.featured && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200">
                        Featured
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="tabular-nums">
                      {evt.startDate}
                      {evt.endDate ? ` — ${evt.endDate}` : ''}
                    </span>
                    {evt.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {evt.location}
                      </span>
                    )}
                  </p>
                  {evt.description && (
                    <p className="text-xs text-stone-600 line-clamp-2 max-w-2xl">
                      {evt.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {evt.externalUrl && (
                  <a
                    href={evt.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open RSVP / external link"
                    className="border border-stone-300 p-2 text-stone-600 hover:text-stone-900 hover:bg-stone-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(evt)}
                  className="border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  disabled={deletingId === evt.id}
                  onClick={() => handleDelete(evt)}
                  className="border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {deletingId === evt.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
