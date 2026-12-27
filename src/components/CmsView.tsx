import React, { useEffect, useState } from 'react';
import {
  LayoutGrid,
  Gavel,
  FileText,
  Package,
  Settings,
  Plus,
  LogOut,
  Printer,
  Trash2,
  Shield,
  Upload,
  Star,
  RotateCcw,
  Tag,
  X,
  Frame,
  Pencil,
  FileText as FileDocIcon,
  CheckCircle2,
  AlertTriangle,
  Mail,
  Send,
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  CalendarDays,
  Sparkles,
} from 'lucide-react';
import { api, setAdminToken, type AdminOverviewResponse } from '../api';
import {
  ARTWORK_STATUS_LABEL,
  AUCTION_STATUS_LABEL,
  DEFAULT_CURRENCY_RATES,
  formatDateTime,
  getCategoryLabel,
  getFrameOptions,
  getGalleryCategories,
  getRoomWalls,
  resolveArtworkPreviewMode,
  resolveWallImageUrl,
  SUPPORTED_CURRENCIES,
} from '../assets';
import { useCurrency } from '../currency';
import type {
  AdminPermission,
  Artwork,
  ArtworkCategory,
  ArtworkPreviewMode,
  ArtworkPreviewSettings,
  ArtworkRentalConfig,
  ArtworkStatus,
  AuthSessionUser,
  EditorialContent,
  FrameOption,
  Order,
  ProvenanceEntry,
  ResolvedPreviewMode,
  RoomWallPreset,
  SupportedCurrency,
  SystemSettings,
} from '../../shared/types';
import { ArtworkImage } from './ArtworkImage';
import { CmsOrdersSection } from './CmsOrdersSection';
import { CmsRentalsSection } from './CmsRentalsSection';
import { CmsEventsSection } from './CmsEventsSection';

interface CmsViewProps {
  onDataMutated: () => void;
}

type CmsTab = 'catalog' | 'auctions' | 'editorial' | 'events' | 'orders' | 'rentals' | 'settings';

export const CmsView: React.FC<CmsViewProps> = ({ onDataMutated }) => {
  const { formatPrice } = useCurrency();
  const [adminUser, setAdminUser] = useState<AuthSessionUser | null>(null);
  const [ownerConfigured, setOwnerConfigured] = useState<boolean>(true);
  const [envPasscodeActive, setEnvPasscodeActive] = useState<boolean>(false);
  const [checkingAuth, setCheckingAuth] = useState<boolean>(true);

  // Auth forms
  const [authName, setAuthName] = useState('Soullmon Owner');
  const [authEmail, setAuthEmail] = useState('we@soullmongallery.com');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // CMS Data
  const [activeTab, setActiveTab] = useState<CmsTab>('catalog');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [cmsFeedback, setCmsFeedback] = useState<string>('');
  const [cmsError, setCmsError] = useState<string>('');

  // Artwork form state
  const createEmptyArtForm = (defaultCat = 'Paintings') => ({
    accessionNumber: '',
    title: '',
    artist: 'Soullmon',
    category: defaultCat as ArtworkCategory,
    medium: '',
    year: String(new Date().getFullYear()),
    widthCm: 100,
    heightCm: 120,
    depthCm: 4,
    weightKg: 6,
    condition: 'Mint — Studio Original',
    edition: 'Unique Work (1/1)',
    priceIdr: 20000000,
    saleMode: 'both' as 'direct' | 'auction' | 'both' | 'rent',
    status: 'available' as ArtworkStatus,
    stockQuantity: 1,
    images: [] as string[],
    story: '',
    provenance: [
      {
        year: String(new Date().getFullYear()),
        event: 'Completed at Soullmon Studio',
        holder: 'Soullmon Studio',
      },
    ] as ProvenanceEntry[],
    certificateNo: '',
    signedBy: 'Soullmon',
    coaNotes: 'Hand-signed on the reverse with studio embossed seal.',
    coaDocumentUrl: '',
    coaDocumentMimeType: '',
    previewMode: 'auto' as ArtworkPreviewMode,
    previewImageUrl: '',
    previewSettings: {
      defaultWallPreset: 'museum',
      defaultPedestalPreset: 'pedestal',
      defaultWallWidthCm: 340,
      defaultSurfaceWidthCm: 140,
      defaultFrameTone: 'walnut',
      allowCustomUpload: true,
      allowDimensionControls: true,
      allowFrameSelection: true,
    } as ArtworkPreviewSettings,
    featured: false,
    signatureStyle: false,
    rental: {
      enabled: false,
      dailyRateIdr: 350000,
      weeklyRateIdr: 1800000,
      monthlyRateIdr: 3500000,
      securityDepositIdr: 2500000,
      minDays: 3,
      maxDays: 180,
      notes: '',
    } as ArtworkRentalConfig,
  });

  const [showArtForm, setShowArtForm] = useState(false);
  const [editingArtId, setEditingArtId] = useState<string | null>(null);
  const [artForm, setArtForm] = useState(() => createEmptyArtForm('Paintings'));
  const [coaUploading, setCoaUploading] = useState(false);
  const [previewImgUploading, setPreviewImgUploading] = useState(false);
  const [artworkImgsUploading, setArtworkImgsUploading] = useState(false);
  const [artworkUploadProgress, setArtworkUploadProgress] = useState('');

  // Category, Room Wall & Featured filters
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryMode, setNewCategoryMode] = useState<ResolvedPreviewMode>('room');
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(null);
  const [confirmDeleteArtworkId, setConfirmDeleteArtworkId] = useState<string | null>(null);
  const [catalogFilter, setCatalogFilter] = useState<'all' | 'featured'>('all');

  // Room Wall preset manager state
  const [newWallForm, setNewWallForm] = useState({
    label: '',
    imageUrl: '',
    defaultWidthCm: 340,
    defaultX: 50,
    defaultY: 36,
  });
  const [wallUploading, setWallUploading] = useState(false);
  const [editingWallId, setEditingWallId] = useState<string | null>(null);
  const [editWallDraft, setEditWallDraft] = useState<RoomWallPreset | null>(null);
  const [editWallUploading, setEditWallUploading] = useState(false);
  const [confirmDeleteWallId, setConfirmDeleteWallId] = useState<string | null>(null);

  // New Auction form state
  const [auctionForm, setAuctionForm] = useState({
    artworkId: '',
    title: '',
    openingBid: 12000000,
    bidIncrement: 500000,
    reservePrice: 15000000,
    buyItNowEnabled: true,
    buyItNowPrice: 25000000,
    requireDeposit: true,
    depositAmount: 1500000,
    antiSnipeWindowSec: 120,
    antiSnipeExtendSec: 120,
    durationMinutes: 60,
    startNow: true,
    startTime: '',
  });

  // Editorial & Settings local drafts
  const [editorialDraft, setEditorialDraft] = useState<EditorialContent | null>(null);
  const [rulesText, setRulesText] = useState('');
  const [settingsDraft, setSettingsDraft] = useState<SystemSettings | null>(null);
  const [heroBannerUploading, setHeroBannerUploading] = useState(false);

  // Staff creation form
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    password: '',
    cmsRole: 'manager' as 'manager' | 'curator',
    permissions: ['catalog', 'orders'] as AdminPermission[],
  });
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffEditDraft, setStaffEditDraft] = useState<{
    name: string;
    email: string;
    password: string;
    cmsRole: 'manager' | 'curator';
  } | null>(null);
  const [editingBuyerId, setEditingBuyerId] = useState<string | null>(null);
  const [buyerEditDraft, setBuyerEditDraft] = useState<{
    name: string;
    alias: string;
    password: string;
    emailVerified: boolean;
  } | null>(null);
  const [notifyingBuyerId, setNotifyingBuyerId] = useState<string | null>(null);
  const [buyerNotificationDraft, setBuyerNotificationDraft] = useState({
    subject: '',
    message: '',
  });

  // Tracking number input map per order
  const [trackingInputs, setTrackingInputs] = useState<Record<string, string>>({});
  const [paymentInstructionDrafts, setPaymentInstructionDrafts] = useState<
    Record<string, { subject: string; message: string; open: boolean }>
  >({});

  // Production readiness test email form
  const [testEmailTo, setTestEmailTo] = useState('we@soullmongallery.com');
  const [testEmailSending, setTestEmailSending] = useState(false);
  const [testEmailStatus, setTestEmailStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const loadAdminOverview = async () => {
    try {
      const data = await api.adminOverview();
      setOverview(data);
      setEditorialDraft(data.editorial);
      setRulesText(data.editorial.auctionRules.join('\n'));
      setSettingsDraft(data.settings);
      if (!auctionForm.artworkId && data.artworks.length > 0) {
        const firstEligible =
          data.artworks.find((a) => a.status === 'available' || a.status === 'draft') ||
          data.artworks[0];
        setAuctionForm((prev) => ({
          ...prev,
          artworkId: firstEligible.id,
          title: `Auction — ${firstEligible.title}`,
          openingBid: Math.round(firstEligible.priceIdr * 0.6),
          buyItNowPrice: firstEligible.priceIdr,
        }));
      }
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to load CMS data.');
    }
  };

  useEffect(() => {
    api
      .getAuthStatus(true)
      .then((res) => {
        setOwnerConfigured(res.ownerConfigured);
        setEnvPasscodeActive(res.envPasscodeActive);
        if (res.user && (res.user.role === 'owner' || res.user.role === 'staff')) {
          setAdminUser(res.user);
          loadAdminOverview();
        } else {
          setAdminToken(null);
          setAdminUser(null);
        }
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  const notifyAction = (msg: string) => {
    setCmsError('');
    setCmsFeedback(msg);
    onDataMutated();
    loadAdminOverview();
  };

  const handleSetupOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await api.setupOwner({
        name: authName,
        email: authEmail,
        password: authPassword,
      });
      setAdminToken(res.token);
      setAdminUser(res.user);
      setOwnerConfigured(true);
      await loadAdminOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to activate owner account.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await api.adminLogin({
        email: authEmail,
        password: authPassword,
      });
      setAdminToken(res.token);
      setAdminUser(res.user);
      await loadAdminOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'CMS sign in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setAdminToken(null);
    setAdminUser(null);
    setOverview(null);
  };

  const openEditArtwork = (art: Artwork) => {
    setEditingArtId(art.id);
    const ps = art.previewSettings;
    setArtForm({
      accessionNumber: art.accessionNumber || '',
      title: art.title,
      artist: art.artist,
      category: getCategoryLabel(art.category),
      medium: art.medium,
      year: art.year,
      widthCm: art.dimensions.widthCm,
      heightCm: art.dimensions.heightCm,
      depthCm: art.dimensions.depthCm,
      weightKg: art.weightKg,
      condition: art.condition,
      edition: art.edition,
      priceIdr: art.priceIdr,
      saleMode: art.saleMode,
      status: art.status,
      stockQuantity:
        typeof art.stockQuantity === 'number'
          ? art.stockQuantity
          : art.status === 'sold'
            ? 0
            : 1,
      images: art.images.length > 0 ? [...art.images] : [],
      story: art.story,
      provenance: Array.isArray(art.provenance)
        ? art.provenance.map((p) => ({ ...p }))
        : [],
      certificateNo: art.coa.certificateNo,
      signedBy: art.coa.signedBy || 'Soullmon',
      coaNotes: art.coa.notes,
      coaDocumentUrl: art.coa.documentUrl || '',
      coaDocumentMimeType: art.coa.documentMimeType || '',
      previewMode: art.previewMode || 'auto',
      previewImageUrl: art.previewImageUrl || '',
      previewSettings: {
        defaultWallPreset:
          ps?.defaultWallPreset ||
          getRoomWalls(overview?.settings)[0]?.id ||
          'museum',
        defaultPedestalPreset: ps?.defaultPedestalPreset || 'pedestal',
        defaultWallWidthCm: ps?.defaultWallWidthCm ?? 340,
        defaultSurfaceWidthCm:
          ps?.defaultSurfaceWidthCm ?? Math.max(120, Math.round(art.dimensions.widthCm * 3.5)),
        defaultFrameTone: ps?.defaultFrameTone || 'walnut',
        allowCustomUpload: ps?.allowCustomUpload ?? true,
        allowDimensionControls: ps?.allowDimensionControls ?? true,
        allowFrameSelection: ps?.allowFrameSelection ?? true,
      },
      featured: art.featured,
      signatureStyle: Boolean(art.signatureStyle),
      rental: {
        enabled: Boolean(art.rental?.enabled),
        dailyRateIdr: art.rental?.dailyRateIdr ?? 350000,
        weeklyRateIdr: art.rental?.weeklyRateIdr ?? 1800000,
        monthlyRateIdr: art.rental?.monthlyRateIdr ?? 3500000,
        securityDepositIdr: art.rental?.securityDepositIdr ?? 2500000,
        minDays: art.rental?.minDays ?? 3,
        maxDays: art.rental?.maxDays ?? 180,
        notes: art.rental?.notes || '',
      },
    });
    setShowArtForm(true);
  };

  const handleCoaFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCmsError('');
    setCoaUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Failed to read certificate file.'));
        };
        reader.onerror = () => reject(new Error('Failed to read certificate file.'));
        reader.readAsDataURL(file);
      });
      const res = await api.adminUploadCoa({
        fileName: file.name,
        mimeType: file.type,
        base64Data: dataUrl,
      });
      setArtForm((prev) => ({
        ...prev,
        coaDocumentUrl: res.documentUrl,
        coaDocumentMimeType: res.documentMimeType,
      }));
      setCmsFeedback('COA document uploaded. Click Save Artwork to apply changes.');
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to upload certificate file.');
    } finally {
      setCoaUploading(false);
      e.target.value = '';
    }
  };

  const handlePreviewImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCmsError('');
    setPreviewImgUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Failed to read preview image file.'));
        };
        reader.onerror = () => reject(new Error('Failed to read preview image file.'));
        reader.readAsDataURL(file);
      });
      const res = await api.adminUploadPreviewImage({
        fileName: file.name,
        mimeType: file.type,
        base64Data: dataUrl,
      });
      setArtForm((prev) => ({
        ...prev,
        previewImageUrl: res.imageUrl,
      }));
      setCmsFeedback('Custom preview image uploaded. Click Save Artwork to apply changes.');
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to upload preview image.');
    } finally {
      setPreviewImgUploading(false);
      e.target.value = '';
    }
  };

  const handleArtworkImagesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setCmsError('');
    setArtworkImgsUploading(true);
    const uploadedUrls: string[] = [];
    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setArtworkUploadProgress(`Uploading ${i + 1} / ${files.length}...`);
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') resolve(reader.result);
            else reject(new Error(`Failed to read image file "${file.name}".`));
          };
          reader.onerror = () => reject(new Error(`Failed to read image file "${file.name}".`));
          reader.readAsDataURL(file);
        });
        const res = await api.adminUploadArtworkImage({
          fileName: file.name,
          mimeType: file.type,
          base64Data: dataUrl,
        });
        uploadedUrls.push(res.imageUrl);
      }
      setArtForm((prev) => ({
        ...prev,
        images: [...prev.images.filter((u) => u.trim() !== ''), ...uploadedUrls],
      }));
      setCmsFeedback(
        `${uploadedUrls.length} product ${uploadedUrls.length === 1 ? 'photo' : 'photos'} uploaded. Click Save Artwork to publish.`
      );
    } catch (err) {
      if (uploadedUrls.length > 0) {
        setArtForm((prev) => ({
          ...prev,
          images: [...prev.images.filter((u) => u.trim() !== ''), ...uploadedUrls],
        }));
      }
      setCmsError(err instanceof Error ? err.message : 'Failed to upload product photos.');
    } finally {
      setArtworkImgsUploading(false);
      setArtworkUploadProgress('');
      e.target.value = '';
    }
  };

  const handleSaveArtwork = async (e: React.FormEvent) => {
    e.preventDefault();
    setCmsError('');
    try {
      const cleanedImages = artForm.images.map((u) => u.trim()).filter(Boolean);
      const fallbackPreview = artForm.previewImageUrl.trim();
      const finalImages =
        cleanedImages.length > 0
          ? cleanedImages
          : fallbackPreview
            ? [fallbackPreview]
            : [];

      if (finalImages.length === 0) {
        setCmsError('Please upload at least one product photo in Gallery Photos before saving.');
        return;
      }

      const payload = {
        accessionNumber: artForm.accessionNumber.trim(),
        title: artForm.title,
        artist: artForm.artist,
        category: artForm.category,
        medium: artForm.medium,
        year: artForm.year,
        widthCm: artForm.widthCm,
        heightCm: artForm.heightCm,
        depthCm: artForm.depthCm,
        weightKg: artForm.weightKg,
        condition: artForm.condition,
        edition: artForm.edition,
        priceIdr: artForm.priceIdr,
        saleMode: artForm.saleMode,
        status: artForm.status,
        stockQuantity: Math.max(0, Math.floor(Number(artForm.stockQuantity) || 0)),
        images: finalImages,
        story: artForm.story,
        provenance: artForm.provenance.filter(
          (p) => p.year.trim() || p.event.trim() || p.holder.trim()
        ),
        certificateNo: artForm.certificateNo,
        signedBy: artForm.signedBy,
        coaNotes: artForm.coaNotes,
        coaDocumentUrl: artForm.coaDocumentUrl,
        coaDocumentMimeType: artForm.coaDocumentMimeType,
        previewMode: artForm.previewMode,
        previewImageUrl: artForm.previewImageUrl,
        previewSettings: artForm.previewSettings,
        featured: artForm.featured,
        signatureStyle: artForm.signatureStyle,
        rental: artForm.rental,
      };
      if (editingArtId) {
        await api.adminUpdateArtwork(editingArtId, payload);
        notifyAction(`Artwork "${artForm.title}" updated.`);
      } else {
        await api.adminCreateArtwork(payload);
        notifyAction(`New artwork "${artForm.title}" added to catalog.`);
      }
      setShowArtForm(false);
      setEditingArtId(null);
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to save artwork.');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setCmsError('');
    try {
      await api.adminCreateCategory({
        name: newCategoryName.trim(),
        defaultPreviewMode: newCategoryMode,
      });
      setNewCategoryName('');
      setNewCategoryMode('room');
      notifyAction(`Category "${newCategoryName.trim()}" added.`);
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to add category.');
    }
  };

  const handleDeleteCategory = async (catId: string, catName: string) => {
    setCmsError('');
    try {
      await api.adminDeleteCategory(catId);
      setConfirmDeleteCategoryId(null);
      notifyAction(`Category "${catName}" deleted.`);
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to delete category.');
    }
  };

  const uploadWallImageFile = async (file: File): Promise<string> => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Failed to read wall image file.'));
      };
      reader.onerror = () => reject(new Error('Failed to read wall image file.'));
      reader.readAsDataURL(file);
    });
    const res = await api.adminUploadPreviewImage({
      fileName: file.name,
      mimeType: file.type,
      base64Data: dataUrl,
    });
    return res.imageUrl;
  };

  const handleNewWallImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCmsError('');
    setWallUploading(true);
    try {
      const imageUrl = await uploadWallImageFile(file);
      setNewWallForm((prev) => ({ ...prev, imageUrl }));
      setCmsFeedback('Wall photo uploaded. Enter a name and click Add Wall to publish it.');
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to upload wall photo.');
    } finally {
      setWallUploading(false);
      e.target.value = '';
    }
  };

  const handleEditWallImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCmsError('');
    setEditWallUploading(true);
    try {
      const imageUrl = await uploadWallImageFile(file);
      setEditWallDraft((prev) => (prev ? { ...prev, imageUrl } : prev));
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to upload wall photo.');
    } finally {
      setEditWallUploading(false);
      e.target.value = '';
    }
  };

  const handleCreateWall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWallForm.label.trim() || !newWallForm.imageUrl.trim()) {
      setCmsError('Wall label and image (uploaded or URL) are required.');
      return;
    }
    setCmsError('');
    try {
      await api.adminCreateWall({
        label: newWallForm.label.trim(),
        imageUrl: newWallForm.imageUrl.trim(),
        defaultWidthCm: newWallForm.defaultWidthCm,
        defaultX: newWallForm.defaultX,
        defaultY: newWallForm.defaultY,
      });
      const addedLabel = newWallForm.label.trim();
      setNewWallForm({
        label: '',
        imageUrl: '',
        defaultWidthCm: 340,
        defaultX: 50,
        defaultY: 36,
      });
      notifyAction(`Room wall "${addedLabel}" added.`);
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to add room wall.');
    }
  };

  const handleSaveEditWall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editWallDraft) return;
    setCmsError('');
    try {
      await api.adminUpdateWall(editWallDraft.id, {
        label: editWallDraft.label.trim(),
        imageUrl: editWallDraft.imageUrl.trim(),
        defaultWidthCm: editWallDraft.defaultWidthCm,
        defaultX: editWallDraft.defaultX,
        defaultY: editWallDraft.defaultY,
      });
      setEditingWallId(null);
      setEditWallDraft(null);
      notifyAction(`Room wall "${editWallDraft.label.trim()}" updated.`);
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to update room wall.');
    }
  };

  const handleDeleteWall = async (wallId: string, wallLabel: string) => {
    setCmsError('');
    try {
      await api.adminDeleteWall(wallId);
      setConfirmDeleteWallId(null);
      if (editingWallId === wallId) {
        setEditingWallId(null);
        setEditWallDraft(null);
      }
      notifyAction(`Room wall "${wallLabel}" deleted.`);
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to delete room wall.');
    }
  };

  const handleDeleteArtwork = async (art: Artwork) => {
    setCmsError('');
    try {
      await api.adminDeleteArtwork(art.id);
      setConfirmDeleteArtworkId(null);
      if (editingArtId === art.id) {
        setShowArtForm(false);
        setEditingArtId(null);
      }
      notifyAction(`Artwork "${art.title}" deleted.`);
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to delete artwork.');
    }
  };

  const handleCreateAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    setCmsError('');
    try {
      await api.adminCreateAuction({
        ...auctionForm,
        startTime: auctionForm.startNow
          ? new Date().toISOString()
          : auctionForm.startTime || new Date(Date.now() + 3600000).toISOString(),
      });
      notifyAction(`Auction session "${auctionForm.title}" created.`);
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to create auction session.');
    }
  };

  const handleEditorialImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !editorialDraft) return;
    setCmsError('');
    setHeroBannerUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Failed to read image file.'));
        };
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await api.adminUploadEditorialImage({
        fileName: file.name,
        mimeType: file.type,
        base64Data: dataUrl,
      });
      setEditorialDraft((prev) =>
        prev ? { ...prev, heroBannerImage: res.imageUrl } : prev
      );
      setCmsFeedback('Hero background image uploaded. Click Save Hero Changes to apply.');
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setHeroBannerUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveEditorial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editorialDraft) return;
    setCmsError('');
    try {
      await api.adminUpdateEditorial({
        ...editorialDraft,
        auctionRules: rulesText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      notifyAction('Editorial content, hero/featured images, auction rules, and SEO updated.');
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to save editorial content.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    setCmsError('');
    try {
      await api.adminUpdateSettings(settingsDraft);
      notifyAction('Shipping rates, insurance, preview modes, and payment settings updated.');
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  if (checkingAuth) {
    return (
      <div className="max-w-[1280px] mx-auto px-6 py-16 text-center text-sm text-stone-500">
        Checking CMS administrator session...
      </div>
    );
  }

  if (!adminUser) {
    return (
      <div className="max-w-md mx-auto px-6 py-16">
        <div className="bg-white border border-stone-200 p-8 shadow-sm space-y-6">
          <div>
            <p className="text-xs uppercase tracking-widest text-stone-500">
              Private Gallery Management
            </p>
            <h1 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 mt-1">
              {!ownerConfigured
                ? 'Activate Gallery Owner Account'
                : 'soullmongallery CMS Sign In'}
            </h1>
            <p className="text-xs text-stone-600 mt-2 leading-relaxed">
              {!ownerConfigured
                ? 'No owner account is configured yet. Set initial owner credentials to secure the CMS console.'
                : envPasscodeActive
                  ? 'Enter the configured admin passcode or staff credentials.'
                  : 'Enter owner or curator email and password to manage inventory, auctions, and orders.'}
            </p>
          </div>

          <form
            onSubmit={!ownerConfigured ? handleSetupOwner : handleAdminLogin}
            className="space-y-4"
          >
            {!ownerConfigured && (
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Gallery Owner Name
                </label>
                <input
                  type="text"
                  required
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  className="w-full border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required={!envPasscodeActive}
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="w-full border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Password {!ownerConfigured ? '(Min. 6 characters)' : ''}
              </label>
              <input
                type="password"
                required
                minLength={!ownerConfigured ? 6 : 1}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                className="w-full border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            {authError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full bg-[#1C1917] text-white py-3 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] transition-colors"
            >
              {authLoading
                ? 'Processing...'
                : !ownerConfigured
                  ? 'Activate & Enter CMS'
                  : 'Sign In to CMS'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const can = (perm: AdminPermission) =>
    adminUser.role === 'owner' || adminUser.permissions.includes(perm);

  return (
    <div className="max-w-[1380px] mx-auto px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* CMS Sidebar (240-260px on desktop) */}
        <aside className="lg:col-span-3 bg-white border border-stone-200 p-5 space-y-6">
          <div className="border-b border-stone-200 pb-4">
            <p className="text-[11px] uppercase tracking-widest text-stone-500">
              Collection Owner CMS
            </p>
            <p className="font-semibold text-sm text-stone-900 mt-1">{adminUser.name}</p>
            <p className="text-xs text-stone-500">{adminUser.email}</p>
          </div>

          <nav className="space-y-1">
            {[
              { id: 'catalog' as const, label: 'Catalog & COA', icon: LayoutGrid, perm: 'catalog' as const },
              { id: 'auctions' as const, label: 'Auctions & Rules', icon: Gavel, perm: 'auctions' as const },
              { id: 'editorial' as const, label: 'Editorial & SEO', icon: FileText, perm: 'editorial' as const },
              {
                id: 'events' as const,
                label: `Events & Exhibitions${(overview?.events?.length || 0) > 0 ? ` (${overview?.events?.length})` : ''}`,
                icon: Sparkles,
                perm: 'editorial' as const,
              },
              {
                id: 'orders' as const,
                label: `Orders & Deposits${(overview?.orders.length || 0) > 0 ? ` (${overview?.orders.length})` : ''}`,
                icon: Package,
                perm: 'orders' as const,
              },
              {
                id: 'rentals' as const,
                label: `Rentals${(overview?.rentals?.length || 0) > 0 ? ` (${overview?.rentals?.length})` : ''}`,
                icon: CalendarDays,
                perm: 'orders' as const,
              },
              { id: 'settings' as const, label: 'Settings & Audit Log', icon: Settings, perm: 'settings' as const },
            ].map((item) => {
              const Icon = item.icon;
              const allowed = can(item.perm);
              return (
                <button
                  type="button"
                  key={item.id}
                  disabled={!allowed}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium text-left transition-colors ${
                    activeTab === item.id
                      ? 'bg-[#1C1917] text-white'
                      : allowed
                        ? 'text-stone-700 hover:bg-stone-100'
                        : 'text-stone-300 cursor-not-allowed'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            <LogOut className="w-4 h-4" />
            Sign Out CMS
          </button>
        </aside>

        {/* Main CMS Content */}
        <main className="lg:col-span-9 space-y-6">
          {cmsFeedback && (
            <div className="bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-900">
              {cmsFeedback}
            </div>
          )}
          {cmsError && (
            <div className="bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800">
              {cmsError}
            </div>
          )}

          {/* TAB 1: CATALOG & COA */}
          {activeTab === 'catalog' && overview && (() => {
            const galleryCategories = getGalleryCategories(overview.settings);
            const featuredCount = overview.artworks.filter((a) => a.featured).length;
            const visibleArtworks =
              catalogFilter === 'featured'
                ? overview.artworks.filter((a) => a.featured)
                : overview.artworks;

            return (
              <div className="space-y-6">
                {/* Category Manager Card */}
                <section className="bg-white border border-stone-200 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
                    <div>
                      <h2 className="font-serif-display uppercase text-xl font-semibold text-stone-900 flex items-center gap-2">
                        <Tag className="w-4 h-4 text-[#1E3A8A]" />
                        Categories & Default Preview Modes
                      </h2>
                      <p className="text-xs text-stone-500 mt-0.5">
                        Create or remove storefront categories and choose whether each category defaults to Room Wall, Pedestal Display, or Photos Only.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {galleryCategories.map((cat) => (
                      <div
                        key={cat.id}
                        className="inline-flex items-center gap-2 border border-stone-200 bg-[#FBF9F5] px-3 py-1.5 text-xs"
                      >
                        <span className="font-medium text-stone-900">{cat.name}</span>
                        <span className="text-[11px] text-stone-500">
                          (
                          {cat.defaultPreviewMode === 'pedestal'
                            ? 'Pedestal'
                            : cat.defaultPreviewMode === 'none'
                              ? 'Photos Only'
                              : 'Room Wall'}
                          )
                        </span>
                        {galleryCategories.length > 1 && (
                          confirmDeleteCategoryId === cat.id ? (
                            <span className="inline-flex items-center gap-1 ml-1 pl-2 border-l border-stone-300">
                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(cat.id, cat.name)}
                                className="text-red-700 font-semibold hover:underline"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCategoryId(null)}
                                className="text-stone-500 hover:text-stone-800 ml-1"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCategoryId(cat.id)}
                              aria-label={`Delete category ${cat.name}`}
                              className="text-stone-400 hover:text-red-700 ml-1"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleCreateCategory}
                    className="flex flex-wrap items-end gap-3 pt-2 border-t border-stone-100 text-xs"
                  >
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-stone-600 mb-1">New Category Name</label>
                      <input
                        type="text"
                        required
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="e.g. Ceramics & Vessels"
                        className="w-full border border-stone-300 bg-white px-3 py-2"
                      />
                    </div>
                    <div className="w-56">
                      <label className="block text-stone-600 mb-1">Default Preview Layout</label>
                      <select
                        value={newCategoryMode}
                        onChange={(e) => setNewCategoryMode(e.target.value as ResolvedPreviewMode)}
                        className="w-full border border-stone-300 bg-white px-3 py-2"
                      >
                        <option value="room">Wall Room Preview</option>
                        <option value="pedestal">Display / Pedestal Preview</option>
                        <option value="none">Photos & COA Only</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="bg-[#1C1917] text-white px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] transition-colors inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Category
                    </button>
                  </form>
                </section>

                {/* Room Preview Wall Options Manager Card */}
                {(() => {
                  const roomWalls = getRoomWalls(overview.settings);
                  return (
                    <section className="bg-white border border-stone-200 p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
                        <div>
                          <h2 className="font-serif-display uppercase text-xl font-semibold text-stone-900 flex items-center gap-2">
                            <Frame className="w-4 h-4 text-[#1E3A8A]" />
                            Room Preview Wall Options
                          </h2>
                          <p className="text-xs text-stone-500 mt-0.5">
                            Add, rename, replace photos, or remove the wall backdrops shown in the Room Preview modal.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {roomWalls.map((wall) => {
                          const isEditing = editingWallId === wall.id && editWallDraft;
                          return (
                            <div
                              key={wall.id}
                              className="border border-stone-200 bg-[#FBF9F5] overflow-hidden flex flex-col"
                            >
                              <div className="aspect-video bg-[#EFECE5] relative overflow-hidden border-b border-stone-200">
                                <img
                                  src={resolveWallImageUrl(
                                    isEditing ? editWallDraft.imageUrl : wall.imageUrl
                                  )}
                                  alt={wall.label}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                                <span
                                  style={{
                                    left: `${isEditing ? (editWallDraft.defaultX ?? 50) : (wall.defaultX ?? 50)}%`,
                                    top: `${isEditing ? (editWallDraft.defaultY ?? 36) : (wall.defaultY ?? 36)}%`,
                                  }}
                                  className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 border-2 border-white bg-[#1E3A8A]/75 shadow-sm pointer-events-none"
                                  title="Default artwork anchor"
                                />
                              </div>

                              {isEditing ? (
                                <form onSubmit={handleSaveEditWall} className="p-3 space-y-2.5 text-xs">
                                  <div>
                                    <label className="block text-[11px] text-stone-600 mb-0.5">
                                      Wall Label
                                    </label>
                                    <input
                                      type="text"
                                      required
                                      value={editWallDraft.label}
                                      onChange={(e) =>
                                        setEditWallDraft({ ...editWallDraft, label: e.target.value })
                                      }
                                      className="w-full border border-stone-300 bg-white px-2.5 py-1.5"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="block text-[11px] text-stone-600">
                                      Wall Photo
                                    </label>
                                    <div className="flex gap-1.5">
                                      <input
                                        type="text"
                                        required
                                        value={editWallDraft.imageUrl}
                                        onChange={(e) =>
                                          setEditWallDraft({
                                            ...editWallDraft,
                                            imageUrl: e.target.value,
                                          })
                                        }
                                        className="flex-1 min-w-0 border border-stone-300 bg-white px-2 py-1 text-[11px]"
                                      />
                                      <label className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 bg-white hover:bg-stone-50 cursor-pointer shrink-0 text-[11px]">
                                        <Upload className="w-3 h-3" />
                                        {editWallUploading ? '...' : 'Upload'}
                                        <input
                                          type="file"
                                          accept="image/png,image/jpeg,image/webp"
                                          disabled={editWallUploading}
                                          onChange={handleEditWallImageUpload}
                                          className="hidden"
                                        />
                                      </label>
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-3 gap-1.5">
                                    <div>
                                      <label className="block text-[10px] text-stone-500">
                                        Width (cm)
                                      </label>
                                      <input
                                        type="number"
                                        min={120}
                                        max={900}
                                        value={editWallDraft.defaultWidthCm ?? 340}
                                        onChange={(e) =>
                                          setEditWallDraft({
                                            ...editWallDraft,
                                            defaultWidthCm: Number(e.target.value),
                                          })
                                        }
                                        className="w-full border border-stone-300 bg-white px-2 py-1 tabular-nums"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[10px] text-stone-500">
                                        Anchor X%
                                      </label>
                                      <input
                                        type="number"
                                        min={14}
                                        max={86}
                                        value={editWallDraft.defaultX ?? 50}
                                        onChange={(e) =>
                                          setEditWallDraft({
                                            ...editWallDraft,
                                            defaultX: Number(e.target.value),
                                          })
                                        }
                                        className="w-full border border-stone-300 bg-white px-2 py-1 tabular-nums"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[10px] text-stone-500">
                                        Anchor Y%
                                      </label>
                                      <input
                                        type="number"
                                        min={18}
                                        max={78}
                                        value={editWallDraft.defaultY ?? 36}
                                        onChange={(e) =>
                                          setEditWallDraft({
                                            ...editWallDraft,
                                            defaultY: Number(e.target.value),
                                          })
                                        }
                                        className="w-full border border-stone-300 bg-white px-2 py-1 tabular-nums"
                                      />
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-end gap-2 pt-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingWallId(null);
                                        setEditWallDraft(null);
                                      }}
                                      className="px-2.5 py-1 border border-stone-300 text-stone-600 hover:bg-stone-100"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="submit"
                                      className="px-3 py-1 bg-[#1C1917] text-white font-semibold hover:bg-[#1E3A8A]"
                                    >
                                      Save Wall
                                    </button>
                                  </div>
                                </form>
                              ) : (
                                <div className="p-3 flex-1 flex flex-col justify-between gap-2 text-xs">
                                  <div>
                                    <p className="font-semibold text-stone-900">{wall.label}</p>
                                    <p className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                                      Wall {wall.defaultWidthCm ?? 340} cm · Anchor ({wall.defaultX ?? 50}%,{' '}
                                      {wall.defaultY ?? 36}%)
                                    </p>
                                  </div>
                                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-200">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingWallId(wall.id);
                                        setEditWallDraft({ ...wall });
                                        setConfirmDeleteWallId(null);
                                      }}
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-700 hover:text-[#1E3A8A]"
                                    >
                                      <Pencil className="w-3 h-3" />
                                      Edit
                                    </button>
                                    {roomWalls.length > 1 && (
                                      confirmDeleteWallId === wall.id ? (
                                        <span className="inline-flex items-center gap-1.5 text-[11px]">
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteWall(wall.id, wall.label)}
                                            className="text-red-700 font-semibold hover:underline"
                                          >
                                            Confirm
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteWallId(null)}
                                            className="text-stone-500 hover:text-stone-800"
                                          >
                                            Cancel
                                          </button>
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteWallId(wall.id)}
                                          className="inline-flex items-center gap-1 text-[11px] text-stone-400 hover:text-red-700"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                          Delete
                                        </button>
                                      )
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <form
                        onSubmit={handleCreateWall}
                        className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-stone-100 text-xs items-end"
                      >
                        <div className="md:col-span-3">
                          <label className="block text-stone-600 mb-1">New Wall Name</label>
                          <input
                            type="text"
                            required
                            value={newWallForm.label}
                            onChange={(e) =>
                              setNewWallForm({ ...newWallForm, label: e.target.value })
                            }
                            placeholder="e.g. Gallery Concrete"
                            className="w-full border border-stone-300 bg-white px-3 py-2"
                          />
                        </div>
                        <div className="md:col-span-4">
                          <label className="block text-stone-600 mb-1">Wall Photo (Upload or URL)</label>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              required
                              value={newWallForm.imageUrl}
                              onChange={(e) =>
                                setNewWallForm({ ...newWallForm, imageUrl: e.target.value })
                              }
                              placeholder="Upload or paste https://..."
                              className="flex-1 min-w-0 border border-stone-300 bg-white px-2.5 py-2"
                            />
                            <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-stone-300 bg-white text-stone-800 font-medium cursor-pointer hover:bg-stone-50 shrink-0">
                              <Upload className="w-3.5 h-3.5" />
                              {wallUploading ? 'Uploading...' : 'Upload'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                disabled={wallUploading}
                                onChange={handleNewWallImageUpload}
                                className="hidden"
                              />
                            </label>
                          </div>
                        </div>
                        <div className="md:col-span-1">
                          <label className="block text-stone-600 mb-1">Width (cm)</label>
                          <input
                            type="number"
                            min={120}
                            max={900}
                            value={newWallForm.defaultWidthCm}
                            onChange={(e) =>
                              setNewWallForm({
                                ...newWallForm,
                                defaultWidthCm: Number(e.target.value),
                              })
                            }
                            className="w-full border border-stone-300 bg-white px-2 py-2 tabular-nums"
                          />
                        </div>
                        <div className="md:col-span-1">
                          <label className="block text-stone-600 mb-1">X %</label>
                          <input
                            type="number"
                            min={14}
                            max={86}
                            value={newWallForm.defaultX}
                            onChange={(e) =>
                              setNewWallForm({ ...newWallForm, defaultX: Number(e.target.value) })
                            }
                            className="w-full border border-stone-300 bg-white px-2 py-2 tabular-nums"
                          />
                        </div>
                        <div className="md:col-span-1">
                          <label className="block text-stone-600 mb-1">Y %</label>
                          <input
                            type="number"
                            min={18}
                            max={78}
                            value={newWallForm.defaultY}
                            onChange={(e) =>
                              setNewWallForm({ ...newWallForm, defaultY: Number(e.target.value) })
                            }
                            className="w-full border border-stone-300 bg-white px-2 py-2 tabular-nums"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <button
                            type="submit"
                            className="w-full bg-[#1C1917] text-white px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] transition-colors inline-flex items-center justify-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Wall
                          </button>
                        </div>
                      </form>
                    </section>
                  );
                })()}

                {/* Catalog & Artwork Manager */}
                <div className="bg-white border border-stone-200 p-6 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
                    <div>
                      <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900">
                        Catalog, Provenance & Preview Settings
                      </h2>
                      <p className="text-xs text-stone-500 mt-0.5">
                        Click the star on any artwork to feature it on the Homepage Hero. Star multiple works to display them as Hero slide cards.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex border border-stone-200 bg-[#FBF9F5] p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setCatalogFilter('all')}
                          className={`px-3 py-1.5 font-medium ${
                            catalogFilter === 'all'
                              ? 'bg-white text-stone-900 shadow-sm'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          All ({overview.artworks.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setCatalogFilter('featured')}
                          className={`px-3 py-1.5 font-medium inline-flex items-center gap-1 ${
                            catalogFilter === 'featured'
                              ? 'bg-white text-stone-900 shadow-sm'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                          Featured Slides ({featuredCount})
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveTab('editorial')}
                        className="border border-stone-300 bg-white text-stone-700 hover:border-stone-900 px-3 py-2 text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        Hero Background
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!showArtForm) {
                            const defaultCat = galleryCategories[0]?.name || 'Paintings';
                            setArtForm(createEmptyArtForm(defaultCat));
                          }
                          setEditingArtId(null);
                          setShowArtForm((s) => !s);
                        }}
                        className="bg-[#1E3A8A] text-white px-4 py-2 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        {showArtForm ? 'Close Form' : 'Add New Artwork'}
                      </button>
                    </div>
                  </div>

                  {showArtForm && (
                    <form
                      onSubmit={handleSaveArtwork}
                      className="bg-[#FBF9F5] border border-stone-200 p-5 space-y-6 text-xs"
                    >
                      <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                        <h3 className="font-semibold text-sm uppercase text-stone-900">
                          {editingArtId ? 'Edit Artwork Specifications & Preview' : 'Add New Painting / Collectible'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setShowArtForm(false);
                            setEditingArtId(null);
                          }}
                          className="text-stone-500 hover:text-stone-900"
                        >
                          Cancel
                        </button>
                      </div>

                      {/* Section 1: Core Product Information (Matches Right Panel) */}
                      <div className="space-y-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                          Artwork Specifications & Edition Details
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div>
                            <label className="block text-stone-600 mb-1">Accession Number</label>
                            <input
                              type="text"
                              value={artForm.accessionNumber}
                              onChange={(e) =>
                                setArtForm({ ...artForm, accessionNumber: e.target.value })
                              }
                              placeholder="Auto-generated if blank (e.g. SG-2026-001)"
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">Artwork Title</label>
                            <input
                              type="text"
                              required
                              value={artForm.title}
                              onChange={(e) => setArtForm({ ...artForm, title: e.target.value })}
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">Artist</label>
                            <input
                              type="text"
                              required
                              value={artForm.artist}
                              onChange={(e) => setArtForm({ ...artForm, artist: e.target.value })}
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">Category</label>
                            <select
                              value={artForm.category}
                              onChange={(e) =>
                                setArtForm({ ...artForm, category: e.target.value })
                              }
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            >
                              {galleryCategories.map((cat) => (
                                <option key={cat.id} value={cat.name}>
                                  {cat.name}
                                </option>
                              ))}
                              {!galleryCategories.some(
                                (c) => c.name.toLowerCase() === artForm.category.toLowerCase()
                              ) && <option value={artForm.category}>{artForm.category}</option>}
                            </select>
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">Year</label>
                            <input
                              type="text"
                              required
                              value={artForm.year}
                              onChange={(e) => setArtForm({ ...artForm, year: e.target.value })}
                              className="w-full border border-stone-300 bg-white px-3 py-2 tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">Edition</label>
                            <input
                              type="text"
                              required
                              value={artForm.edition}
                              onChange={(e) => setArtForm({ ...artForm, edition: e.target.value })}
                              placeholder="e.g. Unique Work (1/1)"
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">Medium / Material</label>
                            <input
                              type="text"
                              required
                              value={artForm.medium}
                              onChange={(e) => setArtForm({ ...artForm, medium: e.target.value })}
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">Condition</label>
                            <input
                              type="text"
                              required
                              value={artForm.condition}
                              onChange={(e) =>
                                setArtForm({ ...artForm, condition: e.target.value })
                              }
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">
                              Base Price in IDR (Display preview: {formatPrice(artForm.priceIdr)})
                            </label>
                            <input
                              type="number"
                              required
                              value={artForm.priceIdr}
                              onChange={(e) =>
                                setArtForm({ ...artForm, priceIdr: Number(e.target.value) })
                              }
                              className="w-full border border-stone-300 bg-white px-3 py-2 tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">Sale Mode</label>
                            <select
                              value={artForm.saleMode}
                              onChange={(e) =>
                                setArtForm({
                                  ...artForm,
                                  saleMode: e.target.value as 'direct' | 'auction' | 'both' | 'rent',
                                })
                              }
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            >
                              <option value="direct">Direct Purchase Only</option>
                              <option value="auction">Auction Only</option>
                              <option value="both">Both (Direct Buy & Auction)</option>
                              <option value="rent">Rent Only</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">Status</label>
                            <select
                              value={artForm.status}
                              onChange={(e) =>
                                setArtForm({ ...artForm, status: e.target.value as ArtworkStatus })
                              }
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            >
                              <option value="draft">Draft</option>
                              <option value="available">Available</option>
                              <option value="rented">On Rental</option>
                              <option value="upcoming">Upcoming</option>
                              <option value="in_auction">In Auction</option>
                              <option value="sold">Sold</option>
                              <option value="archived">Archived</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">
                              Stock (pcs)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={artForm.stockQuantity}
                              onChange={(e) => {
                                const nextStock = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                setArtForm({
                                  ...artForm,
                                  stockQuantity: nextStock,
                                  status:
                                    nextStock === 0 && artForm.status === 'available'
                                      ? 'sold'
                                      : nextStock > 0 && artForm.status === 'sold'
                                        ? 'available'
                                        : artForm.status,
                                });
                              }}
                              className="w-full border border-stone-300 bg-white px-3 py-2 tabular-nums"
                            />
                            <p className="text-[10px] text-stone-500 mt-0.5">
                              Use 1 for unique works, or &gt;1 for multi-pcs products. Hits 0 → Sold.
                            </p>
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">Width × Height × Depth (cm)</label>
                            <div className="grid grid-cols-3 gap-1.5">
                              <input
                                type="number"
                                value={artForm.widthCm}
                                onChange={(e) =>
                                  setArtForm({ ...artForm, widthCm: Number(e.target.value) })
                                }
                                className="border border-stone-300 bg-white px-2 py-2 tabular-nums"
                                placeholder="W"
                              />
                              <input
                                type="number"
                                value={artForm.heightCm}
                                onChange={(e) =>
                                  setArtForm({ ...artForm, heightCm: Number(e.target.value) })
                                }
                                className="border border-stone-300 bg-white px-2 py-2 tabular-nums"
                                placeholder="H"
                              />
                              <input
                                type="number"
                                value={artForm.depthCm}
                                onChange={(e) =>
                                  setArtForm({ ...artForm, depthCm: Number(e.target.value) })
                                }
                                className="border border-stone-300 bg-white px-2 py-2 tabular-nums"
                                placeholder="D"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">Actual Weight (kg)</label>
                            <input
                              type="number"
                              step="0.1"
                              value={artForm.weightKg}
                              onChange={(e) =>
                                setArtForm({ ...artForm, weightKg: Number(e.target.value) })
                              }
                              className="w-full border border-stone-300 bg-white px-3 py-2 tabular-nums"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Section 2: Gallery Photos */}
                      <div className="space-y-3 border-t border-stone-200 pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <label className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                              Product Gallery Photos (Primary & Detail Angles)
                            </label>
                            <p className="text-[11px] text-stone-500 mt-0.5">
                              Upload one or multiple photos (JPG, PNG, WEBP). Photo #1 is used as the catalog cover.
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 bg-[#1E3A8A] text-white px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-blue-900">
                              <ImagePlus className="w-3.5 h-3.5" />
                              {artworkImgsUploading
                                ? artworkUploadProgress || 'Uploading...'
                                : 'Upload Product Photos (Multiple)'}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                multiple
                                disabled={artworkImgsUploading}
                                onChange={handleArtworkImagesUpload}
                                className="hidden"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setArtForm({ ...artForm, images: [...artForm.images, ''] })
                              }
                              className="border border-stone-300 bg-white text-stone-700 hover:border-stone-900 px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add URL
                            </button>
                          </div>
                        </div>

                        {artForm.images.length === 0 ? (
                          <label className="flex flex-col items-center justify-center border border-dashed border-stone-300 bg-white px-4 py-7 text-center cursor-pointer hover:border-[#1E3A8A] transition-colors">
                            <Upload className="w-5 h-5 text-stone-400 mb-2" />
                            <span className="text-xs font-medium text-stone-800">
                              {artworkImgsUploading
                                ? artworkUploadProgress || 'Uploading photos...'
                                : 'Click to select and upload one or multiple product photos'}
                            </span>
                            <span className="text-[11px] text-stone-500 mt-1">
                              Supports JPG, PNG, or WEBP up to 10 MB per photo
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              multiple
                              disabled={artworkImgsUploading}
                              onChange={handleArtworkImagesUpload}
                              className="hidden"
                            />
                          </label>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {artForm.images.map((url, idx) => (
                              <div
                                key={`${idx}-${url.slice(0, 32)}`}
                                className={`bg-white border p-2.5 space-y-2 ${
                                  idx === 0 ? 'border-[#1E3A8A]' : 'border-stone-200'
                                }`}
                              >
                                <div className="relative aspect-[4/3] bg-stone-100 overflow-hidden border border-stone-200 flex items-center justify-center">
                                  {url.trim() ? (
                                    <img
                                      src={url}
                                      alt={`Product angle ${idx + 1}`}
                                      className="w-full h-full object-contain"
                                    />
                                  ) : (
                                    <span className="text-[11px] text-stone-400">
                                      Enter image URL below
                                    </span>
                                  )}
                                  <span
                                    className={`absolute top-1.5 left-1.5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                                      idx === 0
                                        ? 'bg-[#1E3A8A] text-white'
                                        : 'bg-black/75 text-white'
                                    }`}
                                  >
                                    {idx === 0 ? 'Primary Cover' : `Photo ${idx + 1}`}
                                  </span>
                                </div>

                                <input
                                  type="text"
                                  value={url}
                                  onChange={(e) => {
                                    const next = [...artForm.images];
                                    next[idx] = e.target.value;
                                    setArtForm({ ...artForm, images: next });
                                  }}
                                  placeholder="/api/media/... or https://..."
                                  className="w-full border border-stone-300 bg-white px-2.5 py-1.5 text-[11px]"
                                />

                                <div className="flex items-center justify-between gap-1 text-[11px]">
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      title="Move left"
                                      onClick={() => {
                                        if (idx === 0) return;
                                        const next = [...artForm.images];
                                        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                        setArtForm({ ...artForm, images: next });
                                      }}
                                      className="border border-stone-300 px-1.5 py-1 text-stone-700 disabled:opacity-30 hover:border-stone-900"
                                    >
                                      <ArrowLeft className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === artForm.images.length - 1}
                                      title="Move right"
                                      onClick={() => {
                                        if (idx === artForm.images.length - 1) return;
                                        const next = [...artForm.images];
                                        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                        setArtForm({ ...artForm, images: next });
                                      }}
                                      className="border border-stone-300 px-1.5 py-1 text-stone-700 disabled:opacity-30 hover:border-stone-900"
                                    >
                                      <ArrowRight className="w-3 h-3" />
                                    </button>
                                    {idx > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const picked = artForm.images[idx];
                                          const rest = artForm.images.filter((_, i) => i !== idx);
                                          setArtForm({ ...artForm, images: [picked, ...rest] });
                                        }}
                                        className="border border-stone-300 px-2 py-1 text-[#1E3A8A] font-medium hover:border-[#1E3A8A]"
                                      >
                                        Make Primary
                                      </button>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = artForm.images.filter((_, i) => i !== idx);
                                      setArtForm({ ...artForm, images: next });
                                    }}
                                    className="text-red-700 hover:underline px-1.5 py-1 font-medium"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Section 3: Story & Provenance History */}
                      <div className="space-y-4 border-t border-stone-200 pt-4">
                        <div>
                          <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                            The Story Behind the Work (Leave blank to clear)
                          </label>
                          <textarea
                            rows={3}
                            value={artForm.story}
                            onChange={(e) => setArtForm({ ...artForm, story: e.target.value })}
                            placeholder="Curatorial narrative and inspiration behind the work..."
                            className="w-full border border-stone-300 bg-white px-3 py-2 leading-relaxed"
                          />
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                              Provenance History (Add, Edit, or Remove Entries)
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setArtForm({
                                  ...artForm,
                                  provenance: [
                                    ...artForm.provenance,
                                    { year: String(new Date().getFullYear()), event: '', holder: '' },
                                  ],
                                })
                              }
                              className="text-[#1E3A8A] font-medium hover:underline inline-flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add Provenance Entry
                            </button>
                          </div>
                          {artForm.provenance.length === 0 ? (
                            <p className="text-stone-500 italic bg-white border border-stone-200 px-3 py-2">
                              No provenance entries recorded.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {artForm.provenance.map((entry, idx) => (
                                <div
                                  key={idx}
                                  className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-white border border-stone-200 p-2"
                                >
                                  <input
                                    type="text"
                                    value={entry.year}
                                    onChange={(e) => {
                                      const next = [...artForm.provenance];
                                      next[idx] = { ...entry, year: e.target.value };
                                      setArtForm({ ...artForm, provenance: next });
                                    }}
                                    placeholder="Year"
                                    className="md:col-span-2 border border-stone-300 px-2.5 py-1.5 tabular-nums"
                                  />
                                  <input
                                    type="text"
                                    value={entry.event}
                                    onChange={(e) => {
                                      const next = [...artForm.provenance];
                                      next[idx] = { ...entry, event: e.target.value };
                                      setArtForm({ ...artForm, provenance: next });
                                    }}
                                    placeholder="Exhibition / Origin Event"
                                    className="md:col-span-5 border border-stone-300 px-2.5 py-1.5"
                                  />
                                  <input
                                    type="text"
                                    value={entry.holder}
                                    onChange={(e) => {
                                      const next = [...artForm.provenance];
                                      next[idx] = { ...entry, holder: e.target.value };
                                      setArtForm({ ...artForm, provenance: next });
                                    }}
                                    placeholder="Collection / Holder"
                                    className="md:col-span-4 border border-stone-300 px-2.5 py-1.5"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = artForm.provenance.filter((_, i) => i !== idx);
                                      setArtForm({ ...artForm, provenance: next });
                                    }}
                                    className="md:col-span-1 text-red-700 hover:underline text-center"
                                  >
                                    Delete
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Section 4: Interactive Preview Controls (Matches Bottom-Left Panel) */}
                      <div className="space-y-3 border-t border-stone-200 pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                            Client Preview Controls & Defaults (Room / Pedestal / Frames / Ratios)
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setArtForm({
                                ...artForm,
                                previewMode: 'auto',
                                previewImageUrl: '',
                                previewSettings: {
                                  defaultWallPreset:
                                    getRoomWalls(overview.settings)[0]?.id || 'museum',
                                  defaultPedestalPreset: 'pedestal',
                                  defaultWallWidthCm: 360,
                                  defaultSurfaceWidthCm: 140,
                                  defaultFrameTone: 'walnut',
                                  allowCustomUpload: true,
                                  allowDimensionControls: true,
                                  allowFrameSelection: true,
                                },
                              })
                            }
                            className="inline-flex items-center gap-1 text-stone-600 hover:text-stone-900 border border-stone-300 bg-white px-2.5 py-1"
                          >
                            <RotateCcw className="w-3 h-3" /> Reset Preview Settings
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="md:col-span-2">
                            <label className="block text-stone-600 mb-1">Preview Environment Mode</label>
                            <select
                              value={artForm.previewMode}
                              onChange={(e) =>
                                setArtForm({
                                  ...artForm,
                                  previewMode: e.target.value as ArtworkPreviewMode,
                                })
                              }
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            >
                              <option value="auto">
                                Automatic — Follow Category Default ({getCategoryLabel(artForm.category)})
                              </option>
                              <option value="room">
                                Wall Room Preview
                              </option>
                              <option value="pedestal">
                                Display / Pedestal Preview (Sculptures, Bags, Collectibles)
                              </option>
                              <option value="none">
                                Disabled (Show Gallery Photos & COA Only)
                              </option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-stone-600 mb-1">Default Frame Finish</label>
                            <select
                              value={artForm.previewSettings.defaultFrameTone || 'walnut'}
                              onChange={(e) =>
                                setArtForm({
                                  ...artForm,
                                  previewSettings: {
                                    ...artForm.previewSettings,
                                    defaultFrameTone: e.target.value as 'walnut' | 'oak' | 'none',
                                  },
                                })
                              }
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            >
                              <option value="walnut">Dark Teak (Walnut)</option>
                              <option value="oak">Natural Oak</option>
                              <option value="none">Frameless Canvas</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-stone-600 mb-1">Default Wall Preset</label>
                            <select
                              value={
                                artForm.previewSettings.defaultWallPreset ||
                                getRoomWalls(overview.settings)[0]?.id ||
                                'museum'
                              }
                              onChange={(e) =>
                                setArtForm({
                                  ...artForm,
                                  previewSettings: {
                                    ...artForm.previewSettings,
                                    defaultWallPreset: e.target.value,
                                  },
                                })
                              }
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            >
                              {getRoomWalls(overview.settings).map((wall) => (
                                <option key={wall.id} value={wall.id}>
                                  {wall.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-stone-600 mb-1">Default Wall Width (cm)</label>
                            <input
                              type="number"
                              min={150}
                              max={900}
                              value={artForm.previewSettings.defaultWallWidthCm ?? 340}
                              onChange={(e) =>
                                setArtForm({
                                  ...artForm,
                                  previewSettings: {
                                    ...artForm.previewSettings,
                                    defaultWallWidthCm: Number(e.target.value),
                                  },
                                })
                              }
                              className="w-full border border-stone-300 bg-white px-3 py-2 tabular-nums"
                            />
                          </div>

                          <div>
                            <label className="block text-stone-600 mb-1">Default Pedestal Preset</label>
                            <select
                              value={artForm.previewSettings.defaultPedestalPreset || 'pedestal'}
                              onChange={(e) =>
                                setArtForm({
                                  ...artForm,
                                  previewSettings: {
                                    ...artForm.previewSettings,
                                    defaultPedestalPreset: e.target.value as
                                      | 'pedestal'
                                      | 'table'
                                      | 'vitrine',
                                  },
                                })
                              }
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            >
                              <option value="pedestal">Gallery Pedestal</option>
                              <option value="table">Collector Table</option>
                              <option value="vitrine">Museum Vitrine</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-stone-600 mb-1">Default Surface Area Width (cm)</label>
                            <input
                              type="number"
                              min={60}
                              max={600}
                              value={artForm.previewSettings.defaultSurfaceWidthCm ?? 140}
                              onChange={(e) =>
                                setArtForm({
                                  ...artForm,
                                  previewSettings: {
                                    ...artForm.previewSettings,
                                    defaultSurfaceWidthCm: Number(e.target.value),
                                  },
                                })
                              }
                              className="w-full border border-stone-300 bg-white px-3 py-2 tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-6 bg-white border border-stone-200 px-3 py-2.5">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={artForm.previewSettings.allowCustomUpload !== false}
                              onChange={(e) =>
                                setArtForm({
                                  ...artForm,
                                  previewSettings: {
                                    ...artForm.previewSettings,
                                    allowCustomUpload: e.target.checked,
                                  },
                                })
                              }
                            />
                            <span>Allow client custom room/surface photo upload</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={artForm.previewSettings.allowDimensionControls !== false}
                              onChange={(e) =>
                                setArtForm({
                                  ...artForm,
                                  previewSettings: {
                                    ...artForm.previewSettings,
                                    allowDimensionControls: e.target.checked,
                                  },
                                })
                              }
                            />
                            <span>Show wall/frame dimension controls to clients</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={artForm.previewSettings.allowFrameSelection !== false}
                              onChange={(e) =>
                                setArtForm({
                                  ...artForm,
                                  previewSettings: {
                                    ...artForm.previewSettings,
                                    allowFrameSelection: e.target.checked,
                                  },
                                })
                              }
                            />
                            <span>Allow client frame finish selection</span>
                          </label>
                        </div>

                        <div>
                          <label className="block text-stone-600 mb-1">
                            Optional Room / Pedestal Cutout Photo (For Wall/Pedestal Preview Only — leave blank to use Primary Gallery Photo #1)
                          </label>
                          <div className="flex flex-wrap items-center gap-3 bg-white border border-stone-300 px-3 py-2.5">
                            <label className="inline-flex items-center gap-1.5 bg-[#1E3A8A] text-white px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-blue-900">
                              <Upload className="w-3.5 h-3.5" />
                              {previewImgUploading ? 'Uploading...' : 'Upload Transparent PNG / Cutout'}
                              <input
                                type="file"
                                accept="image/png,image/webp,image/jpeg"
                                disabled={previewImgUploading}
                                onChange={handlePreviewImageUpload}
                                className="hidden"
                              />
                            </label>
                            {artForm.previewImageUrl ? (
                              <div className="flex items-center gap-3 text-xs">
                                <div
                                  className="w-11 h-11 border border-stone-300 shrink-0 flex items-center justify-center overflow-hidden bg-stone-50"
                                  style={{
                                    backgroundImage:
                                      'linear-gradient(45deg, #e7e5e4 25%, transparent 25%, transparent 75%, #e7e5e4 75%, #e7e5e4), linear-gradient(45deg, #e7e5e4 25%, transparent 25%, transparent 75%, #e7e5e4 75%, #e7e5e4)',
                                    backgroundSize: '10px 10px',
                                    backgroundPosition: '0 0, 5px 5px',
                                  }}
                                >
                                  <img
                                    src={artForm.previewImageUrl}
                                    alt="Custom preview"
                                    className="w-full h-full object-contain"
                                  />
                                </div>
                                <span className="text-emerald-800 font-medium">
                                  Custom preview cutout active
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setArtForm({
                                      ...artForm,
                                      previewImageUrl: '',
                                    })
                                  }
                                  className="text-red-700 hover:underline font-medium"
                                >
                                  Remove Preview Photo
                                </button>
                              </div>
                            ) : (
                              <span className="text-stone-500">
                                Left blank — room preview automatically uses Product Gallery Photo #1.
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Section 5: Certificate of Authenticity */}
                      <div className="space-y-3 border-t border-stone-200 pt-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                          Certificate of Authenticity (COA)
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div>
                            <label className="block text-stone-600 mb-1">COA Number</label>
                            <input
                              type="text"
                              value={artForm.certificateNo}
                              onChange={(e) =>
                                setArtForm({ ...artForm, certificateNo: e.target.value })
                              }
                              placeholder="Auto-generated if empty"
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">Signed By</label>
                            <input
                              type="text"
                              value={artForm.signedBy}
                              onChange={(e) => setArtForm({ ...artForm, signedBy: e.target.value })}
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-stone-600 mb-1">COA Notes</label>
                            <input
                              type="text"
                              value={artForm.coaNotes}
                              onChange={(e) => setArtForm({ ...artForm, coaNotes: e.target.value })}
                              className="w-full border border-stone-300 bg-white px-3 py-2"
                            />
                          </div>
                          <div className="md:col-span-3">
                            <label className="block text-stone-600 mb-1">
                              COA Certificate Document (PDF or Image — View-Only, Non-Downloadable)
                            </label>
                            <div className="flex flex-wrap items-center gap-3 bg-white border border-stone-300 px-3 py-2.5">
                              <label className="inline-flex items-center gap-1.5 bg-[#1C1917] text-white px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-stone-800">
                                <Upload className="w-3.5 h-3.5" />
                                {coaUploading ? 'Uploading...' : 'Upload PDF / Image COA'}
                                <input
                                  type="file"
                                  accept="application/pdf,image/jpeg,image/png,image/webp"
                                  disabled={coaUploading}
                                  onChange={handleCoaFileUpload}
                                  className="hidden"
                                />
                              </label>
                              {artForm.coaDocumentUrl ? (
                                <div className="flex items-center gap-3 text-xs">
                                  <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                                    <FileDocIcon className="w-3.5 h-3.5" />
                                    {artForm.coaDocumentMimeType === 'application/pdf' ||
                                    artForm.coaDocumentUrl.toLowerCase().endsWith('.pdf')
                                      ? 'PDF Certificate Attached'
                                      : 'Image Certificate Attached'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setArtForm({
                                        ...artForm,
                                        coaDocumentUrl: '',
                                        coaDocumentMimeType: '',
                                      })
                                    }
                                    className="text-red-700 hover:underline font-medium"
                                  >
                                    Remove File
                                  </button>
                                </div>
                              ) : (
                                <span className="text-stone-500">
                                  No PDF/image uploaded (falls back to digital COA card).
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-stone-200 pt-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-semibold text-xs uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
                            <CalendarDays className="w-3.5 h-3.5 text-[#1E3A8A]" />
                            Rent Settings
                          </h4>
                          <label className="flex items-center gap-2 font-medium text-stone-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={artForm.rental.enabled}
                              onChange={(e) =>
                                setArtForm({
                                  ...artForm,
                                  rental: { ...artForm.rental, enabled: e.target.checked },
                                })
                              }
                            />
                            Available for Rent
                          </label>
                        </div>

                        {artForm.rental.enabled && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-[#FBF9F5] border border-stone-200 p-4">
                            <div>
                              <label className="block text-stone-600 mb-1">Daily Rate (IDR)</label>
                              <input
                                type="number"
                                min={0}
                                value={artForm.rental.dailyRateIdr}
                                onChange={(e) =>
                                  setArtForm({
                                    ...artForm,
                                    rental: {
                                      ...artForm.rental,
                                      dailyRateIdr: Number(e.target.value),
                                    },
                                  })
                                }
                                className="w-full border border-stone-300 bg-white px-3 py-2 tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-stone-600 mb-1">Weekly Rate (IDR)</label>
                              <input
                                type="number"
                                min={0}
                                value={artForm.rental.weeklyRateIdr}
                                onChange={(e) =>
                                  setArtForm({
                                    ...artForm,
                                    rental: {
                                      ...artForm.rental,
                                      weeklyRateIdr: Number(e.target.value),
                                    },
                                  })
                                }
                                className="w-full border border-stone-300 bg-white px-3 py-2 tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-stone-600 mb-1">Monthly Rate (IDR)</label>
                              <input
                                type="number"
                                min={0}
                                value={artForm.rental.monthlyRateIdr}
                                onChange={(e) =>
                                  setArtForm({
                                    ...artForm,
                                    rental: {
                                      ...artForm.rental,
                                      monthlyRateIdr: Number(e.target.value),
                                    },
                                  })
                                }
                                className="w-full border border-stone-300 bg-white px-3 py-2 tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-stone-600 mb-1">
                                Security Deposit (IDR)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={artForm.rental.securityDepositIdr}
                                onChange={(e) =>
                                  setArtForm({
                                    ...artForm,
                                    rental: {
                                      ...artForm.rental,
                                      securityDepositIdr: Number(e.target.value),
                                    },
                                  })
                                }
                                className="w-full border border-stone-300 bg-white px-3 py-2 tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-stone-600 mb-1">Min Rental Days</label>
                              <input
                                type="number"
                                min={1}
                                value={artForm.rental.minDays}
                                onChange={(e) =>
                                  setArtForm({
                                    ...artForm,
                                    rental: {
                                      ...artForm.rental,
                                      minDays: Number(e.target.value),
                                    },
                                  })
                                }
                                className="w-full border border-stone-300 bg-white px-3 py-2 tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-stone-600 mb-1">Max Rental Days</label>
                              <input
                                type="number"
                                min={1}
                                value={artForm.rental.maxDays}
                                onChange={(e) =>
                                  setArtForm({
                                    ...artForm,
                                    rental: {
                                      ...artForm.rental,
                                      maxDays: Number(e.target.value),
                                    },
                                  })
                                }
                                className="w-full border border-stone-300 bg-white px-3 py-2 tabular-nums"
                              />
                            </div>
                            <div className="sm:col-span-2 lg:col-span-3">
                              <label className="block text-stone-600 mb-1">
                                Rental Terms & Handling Notes
                              </label>
                              <textarea
                                rows={4}
                                maxLength={1500}
                                value={artForm.rental.notes || ''}
                                onChange={(e) =>
                                  setArtForm({
                                    ...artForm,
                                    rental: {
                                      ...artForm.rental,
                                      notes: e.target.value,
                                    },
                                  })
                                }
                                placeholder={'e.g.\n- Indoor climate-controlled display only.\n- Hanging hardware included.\n- Deposit refunded after return inspection.'}
                                className="w-full border border-stone-300 bg-white px-3 py-2 leading-relaxed resize-y"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {cmsError && (
                        <div className="bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
                          {cmsError}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-stone-200">
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5">
                          <label className="flex items-center gap-2 font-medium text-stone-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={artForm.featured}
                              onChange={(e) => setArtForm({ ...artForm, featured: e.target.checked })}
                            />
                            Mark as Featured Work (Homepage & Catalog Highlight)
                          </label>
                          <label className="flex items-center gap-2 font-medium text-stone-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={artForm.signatureStyle}
                              onChange={(e) =>
                                setArtForm({ ...artForm, signatureStyle: e.target.checked })
                              }
                            />
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-black/10 soullmon-mode-orb"
                              aria-hidden="true"
                            />
                            VISION Style (shown in VISION toggle)
                          </label>
                        </div>
                        <button
                          type="submit"
                          className="bg-[#1C1917] text-white px-6 py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] transition-colors"
                        >
                          {editingArtId ? 'Save Changes' : 'Save Artwork'}
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="overflow-x-auto border border-stone-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FBF9F5] border-b border-stone-200 text-stone-500 uppercase">
                        <tr>
                          <th className="py-3 px-4 font-medium">Artwork</th>
                          <th className="py-3 px-4 font-medium">Category</th>
                          <th className="py-3 px-4 font-medium">COA No.</th>
                          <th className="py-3 px-4 font-medium text-right">Price</th>
                          <th className="py-3 px-4 font-medium">Lifecycle Status</th>
                          <th className="py-3 px-4 font-medium text-center">Featured</th>
                          <th className="py-3 px-4 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {visibleArtworks.map((art) => (
                          <tr key={art.id} className="hover:bg-stone-50">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-11 h-11 shrink-0 bg-stone-100 overflow-hidden">
                                  <ArtworkImage src={art.images[0]} alt={art.title} />
                                </div>
                                <div>
                                  <div className="font-medium text-stone-900">{art.title}</div>
                                  <div className="text-[11px] text-stone-500 tabular-nums">
                                    {art.accessionNumber} · {art.dimensions.label} ·{' '}
                                    {resolveArtworkPreviewMode(art, overview.settings) === 'pedestal'
                                      ? 'Pedestal Display'
                                      : resolveArtworkPreviewMode(art, overview.settings) === 'none'
                                        ? 'Photos Only'
                                        : 'Room Wall'}
                                    {art.previewImageUrl ? ' · Custom Preview Photo' : ''}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-stone-700">
                              {getCategoryLabel(art.category)}
                            </td>
                            <td className="py-3 px-4 text-stone-700 tabular-nums">
                              <div>{art.coa.certificateNo}</div>
                              {art.coa.documentUrl && (
                                <div className="text-[11px] text-emerald-700 mt-0.5">
                                  {art.coa.documentMimeType === 'application/pdf' ||
                                  art.coa.documentUrl.toLowerCase().endsWith('.pdf')
                                    ? 'COA PDF Attached'
                                    : 'COA Image Attached'}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums font-medium text-stone-900 whitespace-nowrap">
                              {formatPrice(art.priceIdr)}
                            </td>
                            <td className="py-3 px-4">
                              <select
                                aria-label={`Status ${art.title}`}
                                value={art.status}
                                onChange={async (e) => {
                                  await api.adminChangeArtworkStatus(art.id, e.target.value);
                                  notifyAction(
                                    `Status of "${art.title}" changed to ${e.target.value}.`
                                  );
                                }}
                                className="border border-stone-300 bg-white px-2 py-1 text-xs"
                              >
                                {Object.entries(ARTWORK_STATUS_LABEL).map(([k, lbl]) => (
                                  <option key={k} value={k}>
                                    {lbl}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <div className="inline-flex flex-col items-center gap-1.5">
                                <button
                                  type="button"
                                  aria-label={`Toggle featured ${art.title}`}
                                  onClick={async () => {
                                    setCmsError('');
                                    try {
                                      const res = await api.adminToggleArtworkFeatured(art.id);
                                      notifyAction(
                                        res.artwork.featured
                                          ? `"${art.title}" starred — added to Hero Featured slides.`
                                          : `"${art.title}" unstarred — removed from Hero Featured slides.`
                                      );
                                    } catch (err) {
                                      setCmsError(
                                        err instanceof Error
                                          ? err.message
                                          : 'Failed to update featured status.'
                                      );
                                    }
                                  }}
                                  className={`w-[92px] inline-flex items-center justify-center gap-1 px-2.5 py-1 border text-[11px] font-medium transition-colors ${
                                    art.featured
                                      ? 'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100'
                                      : 'border-stone-200 bg-white text-stone-500 hover:border-stone-400 hover:text-stone-900'
                                  }`}
                                >
                                  <Star
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      art.featured ? 'fill-amber-500 text-amber-500' : ''
                                    }`}
                                  />
                                  {art.featured ? 'Featured' : 'Set'}
                                </button>
                                {art.signatureStyle && (
                                  <span
                                    title="VISION Style (shown when VISION toggle is ON)"
                                    className="w-[92px] inline-flex items-center justify-center px-2.5 py-1 border border-[#1E3A8A]/40 bg-blue-50 text-[#1E3A8A] text-[11px] font-medium"
                                  >
                                    VISION
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => openEditArtwork(art)}
                                  className="text-[#1E3A8A] font-medium hover:underline"
                                >
                                  Edit
                                </button>
                                {confirmDeleteArtworkId === art.id ? (
                                  <span className="inline-flex items-center gap-1.5 pl-2 border-l border-stone-300">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteArtwork(art)}
                                      className="text-red-700 font-semibold hover:underline"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteArtworkId(null)}
                                      className="text-stone-500 hover:text-stone-900"
                                    >
                                      Cancel
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteArtworkId(art.id)}
                                    className="text-red-700 hover:underline inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Delete
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 2: AUCTION CONTROL */}
          {activeTab === 'auctions' && overview && (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateAuction}
                className="bg-white border border-stone-200 p-6 space-y-4 text-xs"
              >
                <div className="border-b border-stone-200 pb-3">
                  <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900">
                    Schedule & Open New Auction Session
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-stone-600 mb-1">Select Artwork</label>
                    <select
                      value={auctionForm.artworkId}
                      onChange={(e) => {
                        const chosen = overview.artworks.find((a) => a.id === e.target.value);
                        setAuctionForm({
                          ...auctionForm,
                          artworkId: e.target.value,
                          title: chosen ? `Auction — ${chosen.title}` : auctionForm.title,
                          openingBid: chosen ? Math.round(chosen.priceIdr * 0.6) : auctionForm.openingBid,
                          buyItNowPrice: chosen ? chosen.priceIdr : auctionForm.buyItNowPrice,
                        });
                      }}
                      className="w-full border border-stone-300 bg-white px-3 py-2"
                    >
                      {overview.artworks.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} ({a.accessionNumber})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Auction Session Title</label>
                    <input
                      type="text"
                      required
                      value={auctionForm.title}
                      onChange={(e) => setAuctionForm({ ...auctionForm, title: e.target.value })}
                      className="w-full border border-stone-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Duration (Minutes)</label>
                    <input
                      type="number"
                      min={2}
                      value={auctionForm.durationMinutes}
                      onChange={(e) =>
                        setAuctionForm({ ...auctionForm, durationMinutes: Number(e.target.value) })
                      }
                      className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Opening Bid (IDR)</label>
                    <input
                      type="number"
                      value={auctionForm.openingBid}
                      onChange={(e) =>
                        setAuctionForm({ ...auctionForm, openingBid: Number(e.target.value) })
                      }
                      className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Bid Increment (IDR)</label>
                    <input
                      type="number"
                      value={auctionForm.bidIncrement}
                      onChange={(e) =>
                        setAuctionForm({ ...auctionForm, bidIncrement: Number(e.target.value) })
                      }
                      className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Secret Reserve Price (IDR)</label>
                    <input
                      type="number"
                      value={auctionForm.reservePrice}
                      onChange={(e) =>
                        setAuctionForm({ ...auctionForm, reservePrice: Number(e.target.value) })
                      }
                      className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Anti-Sniping Window (Seconds)</label>
                    <input
                      type="number"
                      value={auctionForm.antiSnipeWindowSec}
                      onChange={(e) =>
                        setAuctionForm({
                          ...auctionForm,
                          antiSnipeWindowSec: Number(e.target.value),
                        })
                      }
                      className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Anti-Sniping Extension (Seconds)</label>
                    <input
                      type="number"
                      value={auctionForm.antiSnipeExtendSec}
                      onChange={(e) =>
                        setAuctionForm({
                          ...auctionForm,
                          antiSnipeExtendSec: Number(e.target.value),
                        })
                      }
                      className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Bid Bond Deposit (IDR)</label>
                    <input
                      type="number"
                      disabled={!auctionForm.requireDeposit}
                      value={auctionForm.depositAmount}
                      onChange={(e) =>
                        setAuctionForm({ ...auctionForm, depositAmount: Number(e.target.value) })
                      }
                      className="w-full border border-stone-300 px-3 py-2 tabular-nums disabled:bg-stone-100"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-2">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={auctionForm.requireDeposit}
                      onChange={(e) =>
                        setAuctionForm({ ...auctionForm, requireDeposit: e.target.checked })
                      }
                    />
                    Require Security Deposit (Bid Bond)
                  </label>

                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={auctionForm.buyItNowEnabled}
                      onChange={(e) =>
                        setAuctionForm({ ...auctionForm, buyItNowEnabled: e.target.checked })
                      }
                    />
                    Enable Buy It Now:
                    <input
                      type="number"
                      disabled={!auctionForm.buyItNowEnabled}
                      value={auctionForm.buyItNowPrice}
                      onChange={(e) =>
                        setAuctionForm({ ...auctionForm, buyItNowPrice: Number(e.target.value) })
                      }
                      className="border border-stone-300 px-2 py-1 tabular-nums w-32"
                    />
                  </label>

                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={auctionForm.startNow}
                      onChange={(e) =>
                        setAuctionForm({ ...auctionForm, startNow: e.target.checked })
                      }
                    />
                    Open Auction Immediately
                  </label>

                  <button
                    type="submit"
                    className="ml-auto bg-[#1E3A8A] text-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wider"
                  >
                    Publish Auction Session
                  </button>
                </div>
              </form>

              <div className="bg-white border border-stone-200 p-6 space-y-4">
                <h3 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
                  Monitor & Moderate Auctions
                </h3>
                <div className="overflow-x-auto border border-stone-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FBF9F5] border-b border-stone-200 text-stone-500 uppercase">
                      <tr>
                        <th className="py-3 px-4 font-medium">Session</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium text-right">Current Bid</th>
                        <th className="py-3 px-4 font-medium text-right">Reserve</th>
                        <th className="py-3 px-4 font-medium">Ends At</th>
                        <th className="py-3 px-4 font-medium text-right">Moderation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {overview.auctions.map((auc) => (
                        <tr key={auc.id} className="hover:bg-stone-50">
                          <td className="py-3 px-4">
                            <div className="font-medium text-stone-900">{auc.title}</div>
                            <div className="text-[11px] text-stone-500">
                              {auc.bidCount} bids · Extensions: {auc.extensionsCount}×
                            </div>
                          </td>
                          <td className="py-3 px-4 font-medium">
                            {AUCTION_STATUS_LABEL[auc.status] || auc.status}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums font-semibold">
                            {formatPrice(auc.bidCount > 0 ? auc.currentBid : auc.openingBid)}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums text-stone-600">
                            {formatPrice(auc.reservePrice)}
                          </td>
                          <td className="py-3 px-4 tabular-nums text-stone-600">
                            {formatDateTime(auc.endTime)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              {auc.status === 'scheduled' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.adminAuctionAction(auc.id, 'start');
                                    notifyAction(`Auction "${auc.title}" started.`);
                                  }}
                                  className="px-2 py-1 border border-stone-300 hover:bg-stone-100"
                                >
                                  Start
                                </button>
                              )}
                              {auc.status === 'active' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await api.adminAuctionAction(auc.id, 'pause');
                                      notifyAction(`Auction "${auc.title}" paused.`);
                                    }}
                                    className="px-2 py-1 border border-stone-300 hover:bg-stone-100"
                                  >
                                    Pause
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await api.adminAuctionAction(auc.id, 'extend_time', 300);
                                      notifyAction(`Added +5 minutes to "${auc.title}".`);
                                    }}
                                    className="px-2 py-1 border border-stone-300 hover:bg-stone-100"
                                  >
                                    +5m
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await api.adminAuctionAction(auc.id, 'close');
                                      notifyAction(`Auction "${auc.title}" closed & settled.`);
                                    }}
                                    className="px-2 py-1 bg-[#1E3A8A] text-white"
                                  >
                                    Close & Settle
                                  </button>
                                </>
                              )}
                              {auc.status === 'paused' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.adminAuctionAction(auc.id, 'resume');
                                    notifyAction(`Auction "${auc.title}" resumed.`);
                                  }}
                                  className="px-2 py-1 bg-emerald-700 text-white"
                                >
                                  Resume
                                </button>
                              )}
                              {(auc.status === 'active' || auc.status === 'scheduled' || auc.status === 'paused') && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.adminAuctionAction(auc.id, 'cancel');
                                    notifyAction(`Auction "${auc.title}" cancelled & deposits refunded.`);
                                  }}
                                  className="px-2 py-1 border border-red-300 text-red-700 hover:bg-red-50"
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: EDITORIAL & SEO */}
          {activeTab === 'editorial' && editorialDraft && (
            <form
              onSubmit={handleSaveEditorial}
              className="bg-white border border-stone-200 p-6 space-y-6 text-xs"
            >
              <div className="border-b border-stone-200 pb-3">
                <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900">
                  Editorial Content, Hero, Featured &amp; SEO Settings
                </h2>
                <p className="text-stone-500 mt-0.5">
                  Replace the homepage Hero background banner, choose the Featured Spotlight work or upload a custom Featured image, and edit gallery copy.
                </p>
              </div>

              {/* Hero Title & Subtitle */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-stone-600 mb-1 font-medium">Homepage Hero Title</label>
                  <input
                    type="text"
                    value={editorialDraft.heroTitle}
                    onChange={(e) =>
                      setEditorialDraft({ ...editorialDraft, heroTitle: e.target.value })
                    }
                    className="w-full border border-stone-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 mb-1 font-medium">Hero Subtitle</label>
                  <input
                    type="text"
                    value={editorialDraft.heroSubtitle}
                    onChange={(e) =>
                      setEditorialDraft({ ...editorialDraft, heroSubtitle: e.target.value })
                    }
                    className="w-full border border-stone-300 px-3 py-2"
                  />
                </div>
              </div>

              {/* Hero Banner Image & Featured Spotlight Visuals */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 bg-[#FBF9F5] border border-stone-200 p-4">
                {/* 1. Hero Background Image */}
                <div className="space-y-3 bg-white border border-stone-200 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-700">
                        1. Homepage Hero Background Image
                      </p>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        Full-width banner background behind the Hero title on the Catalog homepage.
                      </p>
                    </div>
                  </div>

                  <div className="relative h-36 bg-stone-900 overflow-hidden border border-stone-200 flex items-center justify-center">
                    {editorialDraft.heroBannerImage ? (
                      <ArtworkImage
                        src={editorialDraft.heroBannerImage}
                        alt="Hero banner preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-stone-400 text-[11px]">
                        No hero banner set (falls back to studio banner)
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 bg-[#1E3A8A] text-white px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-blue-900">
                      <Upload className="w-3.5 h-3.5" />
                      {heroBannerUploading ? 'Uploading...' : 'Upload Hero Image'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={heroBannerUploading}
                        onChange={handleEditorialImageUpload}
                        className="hidden"
                      />
                    </label>
                    {editorialDraft.heroBannerImage && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditorialDraft({ ...editorialDraft, heroBannerImage: '' })
                        }
                        className="border border-stone-300 px-2.5 py-1.5 text-red-700 hover:border-red-700"
                      >
                        Reset / Clear
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">
                      Or Paste Hero Image URL
                    </label>
                    <input
                      type="text"
                      value={editorialDraft.heroBannerImage}
                      onChange={(e) =>
                        setEditorialDraft({ ...editorialDraft, heroBannerImage: e.target.value })
                      }
                      placeholder="/api/media/... or /gallery/featured.jpeg"
                      className="w-full border border-stone-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>

                {/* 2. Hero Featured Slide Cards (Starred Artworks) */}
                {(() => {
                  const starredList = (overview?.artworks || []).filter((a) => a.featured);
                  const liveSlides = starredList.filter(
                    (a) => a.status !== 'draft' && a.status !== 'archived'
                  );

                  return (
                    <div className="space-y-3 bg-white border border-stone-200 p-4 flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-700">
                              2. Hero Featured Slide Cards ({liveSlides.length})
                            </p>
                            <p className="text-[11px] text-stone-500 mt-0.5">
                              Every starred artwork in Catalog appears as a Hero Featured slide card using its own primary photo.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveTab('catalog')}
                            className="shrink-0 border border-stone-300 px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:border-stone-900"
                          >
                            Manage Stars
                          </button>
                        </div>

                        {starredList.length === 0 ? (
                          <div className="border border-dashed border-stone-300 bg-[#FBF9F5] p-5 text-center text-[11px] text-stone-500">
                            No artworks are starred yet. Star one or more works in Catalog &amp; COA to feature them on the Hero slider.
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                            {starredList.map((art, idx) => {
                              const hiddenOnStorefront =
                                art.status === 'draft' || art.status === 'archived';
                              return (
                                <div
                                  key={art.id}
                                  className="flex items-center justify-between gap-3 border border-stone-200 bg-[#FBF9F5] p-2"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="text-[10px] font-semibold text-stone-500 w-4 shrink-0 tabular-nums">
                                      #{idx + 1}
                                    </span>
                                    <div className="w-10 h-10 shrink-0 bg-stone-100 overflow-hidden">
                                      <ArtworkImage src={art.images[0]} alt={art.title} />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-medium text-stone-900 truncate">
                                        {art.title}
                                      </p>
                                      <p className="text-[10px] text-stone-500 truncate">
                                        {art.accessionNumber}
                                        {hiddenOnStorefront
                                          ? ` · ${art.status.toUpperCase()} (hidden publicly)`
                                          : ''}
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      setCmsError('');
                                      try {
                                        await api.adminToggleArtworkFeatured(art.id, false);
                                        notifyAction(
                                          `"${art.title}" removed from Hero Featured slides.`
                                        );
                                      } catch (err) {
                                        setCmsError(
                                          err instanceof Error
                                            ? err.message
                                            : 'Failed to update featured status.'
                                        );
                                      }
                                    }}
                                    className="shrink-0 inline-flex items-center gap-1 border border-stone-300 bg-white px-2 py-1 text-[10px] text-red-700 hover:border-red-700"
                                  >
                                    <X className="w-3 h-3" />
                                    Unstar
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
                <div className="lg:col-span-2 flex justify-end pt-1">
                  <button
                    type="submit"
                    className="bg-[#1E3A8A] text-white px-5 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-blue-900"
                  >
                    Save Hero &amp; Editorial Changes
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-stone-600 mb-1 font-medium">Curatorial Note</label>
                <p className="text-[11px] text-stone-500 mb-1">
                  Content shown in the Curatorial Note card on the Authentic / COA page.
                </p>
                <textarea
                  rows={3}
                  value={editorialDraft.curatorialNote}
                  onChange={(e) =>
                    setEditorialDraft({ ...editorialDraft, curatorialNote: e.target.value })
                  }
                  className="w-full border border-stone-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-stone-600 mb-1">Artist Biography</label>
                <textarea
                  rows={3}
                  value={editorialDraft.artistBio}
                  onChange={(e) =>
                    setEditorialDraft({ ...editorialDraft, artistBio: e.target.value })
                  }
                  className="w-full border border-stone-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-stone-600 mb-1">
                  Auction Rules (1 rule per line)
                </label>
                <textarea
                  rows={5}
                  value={rulesText}
                  onChange={(e) => setRulesText(e.target.value)}
                  className="w-full border border-stone-300 px-3 py-2 leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-stone-200">
                <div>
                  <label className="block text-stone-600 mb-1">Meta SEO Title</label>
                  <input
                    type="text"
                    value={editorialDraft.seoTitle}
                    onChange={(e) =>
                      setEditorialDraft({ ...editorialDraft, seoTitle: e.target.value })
                    }
                    className="w-full border border-stone-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 mb-1">Meta SEO Description</label>
                  <input
                    type="text"
                    value={editorialDraft.seoDescription}
                    onChange={(e) =>
                      setEditorialDraft({ ...editorialDraft, seoDescription: e.target.value })
                    }
                    className="w-full border border-stone-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="bg-[#1C1917] text-white px-6 py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A]"
                >
                  Save Editorial Content
                </button>
              </div>
            </form>
          )}

          {/* TAB 4: ORDERS & DEPOSITS */}
          {activeTab === 'orders' && overview && (
            <div className="space-y-8">
              <CmsOrdersSection
                orders={overview.orders}
                orderEmail={settingsDraft?.orderEmail || 'order@soullmongallery.com'}
                onUpdated={(msg) => notifyAction(msg)}
                onError={(msg) => setCmsError(msg)}
              />

              <section className="bg-white border border-stone-200 p-6 space-y-4">
                <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 border-b border-stone-200 pb-3">
                  Bid Bond Deposit Management
                </h2>
                {overview.deposits.length === 0 ? (
                  <p className="text-xs text-stone-500">No deposits recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto border border-stone-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FBF9F5] border-b border-stone-200 text-stone-500 uppercase">
                        <tr>
                          <th className="py-3 px-4 font-medium">Reference</th>
                          <th className="py-3 px-4 font-medium">Collector</th>
                          <th className="py-3 px-4 font-medium">Artwork</th>
                          <th className="py-3 px-4 font-medium text-right">Amount</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {overview.deposits.map((dep) => (
                          <tr key={dep.id}>
                            <td className="py-3 px-4 tabular-nums">{dep.paymentRef}</td>
                            <td className="py-3 px-4">
                              {dep.userName} ({dep.userEmail})
                            </td>
                            <td className="py-3 px-4">{dep.artworkTitle}</td>
                            <td className="py-3 px-4 text-right tabular-nums font-semibold">
                              {formatPrice(dep.amount)}
                            </td>
                            <td className="py-3 px-4 uppercase font-medium">{dep.status}</td>
                            <td className="py-3 px-4 text-right space-x-2">
                              {dep.status === 'held' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await api.adminDepositAction(dep.id, 'refund');
                                      notifyAction(`Deposit ${dep.paymentRef} refunded.`);
                                    }}
                                    className="text-emerald-700 hover:underline font-medium"
                                  >
                                    Refund
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await api.adminDepositAction(dep.id, 'forfeit');
                                      notifyAction(`Deposit ${dep.paymentRef} forfeited.`);
                                    }}
                                    className="text-red-700 hover:underline font-medium"
                                  >
                                    Forfeit
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 3B: EVENTS & EXHIBITIONS */}
          {activeTab === 'events' && overview && (
            <CmsEventsSection
              events={overview.events || []}
              artworks={overview.artworks}
              onUpdated={(msg) => notifyAction(msg)}
              onError={(msg) => setCmsError(msg)}
            />
          )}

          {/* TAB 4B: ARTWORK & DECOR RENTALS */}
          {activeTab === 'rentals' && overview && (
            <CmsRentalsSection
              rentals={overview.rentals || []}
              onUpdated={(msg) => notifyAction(msg)}
              onError={(msg) => setCmsError(msg)}
            />
          )}

          {/* TAB 5: SETTINGS, STAFF & AUDIT LOG */}
          {activeTab === 'settings' && overview && settingsDraft && (
            <div className="space-y-8">
              {/* Production Readiness & Email Delivery */}
              {overview.readiness && (
                <section className="bg-white border border-stone-200 p-6 space-y-5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
                    <div>
                      <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900">
                        Production Readiness & Live Integrations
                      </h2>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        Configure credentials in server environment variables (.env) before launching{' '}
                        {settingsDraft.galleryDomain || 'soullmongallery.com'}.
                      </p>
                    </div>
                    <span className="text-[11px] uppercase tracking-wider px-2.5 py-1 border border-stone-200 bg-[#FBF9F5] text-stone-700">
                      APP URL: {overview.readiness.appUrl}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {[
                      {
                        label: 'Persistent Database',
                        ready: overview.readiness.storageMode !== 'json',
                        status:
                          overview.readiness.storageMode === 'json'
                            ? 'Local JSON (Preview Only)'
                            : `${overview.readiness.storageMode.toUpperCase()} (${overview.readiness.storageDetail})`,
                      },
                      {
                        label: 'Owner Account Claimed',
                        ready: overview.readiness.ownerConfigured,
                        status: overview.readiness.ownerConfigured ? 'Configured' : 'Not Claimed Yet',
                      },
                      {
                        label: 'Stripe Checkout (USD / Global)',
                        ready: overview.readiness.stripeConfigured,
                        status: overview.readiness.stripeConfigured
                          ? 'Live / Sandbox Key Active'
                          : 'STRIPE_SECRET_KEY missing',
                      },
                      {
                        label: 'Midtrans Snap (IDR / VA / QRIS)',
                        ready: overview.readiness.midtransConfigured,
                        status: overview.readiness.midtransConfigured
                          ? 'Live / Sandbox Key Active'
                          : 'MIDTRANS_SERVER_KEY missing',
                      },
                      {
                        label: 'Webhook Signatures',
                        ready:
                          overview.readiness.webhookSecretConfigured ||
                          overview.readiness.midtransConfigured,
                        status: overview.readiness.webhookSecretConfigured
                          ? 'Webhook Secret Configured'
                          : 'PAYMENT_WEBHOOK_SECRET / STRIPE_WEBHOOK_SECRET missing',
                      },
                      {
                        label: 'Transactional Email & Registration OTP (SMTP)',
                        ready: overview.readiness.smtpConfigured,
                        status: overview.readiness.smtpConfigured
                          ? `Sending orders & 6-digit verification codes from ${settingsDraft.orderEmail || 'order@soullmongallery.com'}`
                          : 'SMTP_HOST / SMTP_USER / SMTP_PASS missing (required for collector email verification)',
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className={`p-3.5 border flex items-start gap-2.5 ${
                          item.ready
                            ? 'border-emerald-200 bg-emerald-50/40'
                            : 'border-amber-200 bg-amber-50/40'
                        }`}
                      >
                        {item.ready ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-stone-900">{item.label}</p>
                          <p className="text-[11px] text-stone-600 mt-0.5 break-words">
                            {item.status}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-stone-200 pt-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
                    <div className="space-y-1">
                      <p className="font-semibold text-stone-900 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-[#1E3A8A]" />
                        Test SMTP Order Email Delivery ({settingsDraft.orderEmail || 'order@soullmongallery.com'})
                      </p>
                      <p className="text-[11px] text-stone-500">
                        Verify order confirmation, tracking update, and auction winner notification emails.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="email"
                        value={testEmailTo}
                        onChange={(e) => setTestEmailTo(e.target.value)}
                        placeholder="we@soullmongallery.com"
                        className="border border-stone-300 px-3 py-2 text-xs w-64"
                      />
                      <button
                        type="button"
                        disabled={testEmailSending}
                        onClick={async () => {
                          setTestEmailSending(true);
                          setTestEmailStatus(null);
                          try {
                            const res = await api.adminSendTestEmail(testEmailTo);
                            setTestEmailStatus({
                              ok: true,
                              message: `Test email sent to ${res.to}${res.messageId ? ` (${res.messageId})` : ''}.`,
                            });
                          } catch (err) {
                            setTestEmailStatus({
                              ok: false,
                              message:
                                err instanceof Error ? err.message : 'Failed to send test email.',
                            });
                          } finally {
                            setTestEmailSending(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 bg-[#1C1917] text-white px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#1E3A8A] disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {testEmailSending ? 'Sending...' : 'Send Test Email'}
                      </button>
                    </div>
                  </div>
                  {testEmailStatus && (
                    <div
                      className={`p-3 border text-xs ${
                        testEmailStatus.ok
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-red-50 border-red-200 text-red-800'
                      }`}
                    >
                      {testEmailStatus.message}
                    </div>
                  )}
                </section>
              )}

              <form
                onSubmit={handleSaveSettings}
                className="bg-white border border-stone-200 p-6 space-y-5 text-xs"
              >
                <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 border-b border-stone-200 pb-3">
                  Logistics, Preview Modes, Insurance & Payment Settings
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-stone-600 mb-1">Volumetric Divisor (cm³/kg)</label>
                    <input
                      type="number"
                      value={settingsDraft.volumetricDivisor}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          volumetricDivisor: Number(e.target.value),
                        })
                      }
                      className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Base Freight Rate / kg (IDR)</label>
                    <input
                      type="number"
                      value={settingsDraft.ratePerKgIdr}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, ratePerKgIdr: Number(e.target.value) })
                      }
                      className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Insurance Rate (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={settingsDraft.insuranceRatePercent}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          insuranceRatePercent: Number(e.target.value),
                        })
                      }
                      className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Wooden Crate Base Fee (IDR)</label>
                    <input
                      type="number"
                      value={settingsDraft.woodenCrateBaseIdr}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          woodenCrateBaseIdr: Number(e.target.value),
                        })
                      }
                      className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Wooden Crate per m² (IDR)</label>
                    <input
                      type="number"
                      value={settingsDraft.woodenCratePerM2Idr}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          woodenCratePerM2Idr: Number(e.target.value),
                        })
                      }
                      className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Studio Self-Pickup Address</label>
                    <input
                      type="text"
                      value={settingsDraft.pickupAddress}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, pickupAddress: e.target.value })
                      }
                      className="w-full border border-stone-300 px-3 py-2"
                    />
                  </div>
                </div>

                {/* Manual Bank Transfer & Rental DP Settings */}
                <div className="pt-4 border-t border-stone-200 space-y-3">
                  <p className="font-semibold text-xs uppercase tracking-wider text-stone-800">
                    Manual Bank Transfer & Rent DP Settings
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-stone-600 mb-1">Bank Name</label>
                      <input
                        type="text"
                        placeholder="e.g. BCA"
                        value={settingsDraft.bankTransfer?.bankName || ''}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            bankTransfer: {
                              bankName: e.target.value,
                              accountNumber: settingsDraft.bankTransfer?.accountNumber || '',
                              accountHolder: settingsDraft.bankTransfer?.accountHolder || '',
                              whatsappNumber: settingsDraft.bankTransfer?.whatsappNumber || '',
                              instructions: settingsDraft.bankTransfer?.instructions || '',
                            },
                          })
                        }
                        className="w-full border border-stone-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-600 mb-1">Account Number</label>
                      <input
                        type="text"
                        placeholder="e.g. 1234567890"
                        value={settingsDraft.bankTransfer?.accountNumber || ''}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            bankTransfer: {
                              bankName: settingsDraft.bankTransfer?.bankName || '',
                              accountNumber: e.target.value,
                              accountHolder: settingsDraft.bankTransfer?.accountHolder || '',
                              whatsappNumber: settingsDraft.bankTransfer?.whatsappNumber || '',
                              instructions: settingsDraft.bankTransfer?.instructions || '',
                            },
                          })
                        }
                        className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-600 mb-1">Account Holder</label>
                      <input
                        type="text"
                        placeholder="e.g. Soullmon Gallery"
                        value={settingsDraft.bankTransfer?.accountHolder || ''}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            bankTransfer: {
                              bankName: settingsDraft.bankTransfer?.bankName || '',
                              accountNumber: settingsDraft.bankTransfer?.accountNumber || '',
                              accountHolder: e.target.value,
                              whatsappNumber: settingsDraft.bankTransfer?.whatsappNumber || '',
                              instructions: settingsDraft.bankTransfer?.instructions || '',
                            },
                          })
                        }
                        className="w-full border border-stone-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-600 mb-1">Default Rent DP (%)</label>
                      <input
                        type="number"
                        min={10}
                        max={100}
                        value={settingsDraft.defaultRentalDpPercent ?? 50}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            defaultRentalDpPercent: Math.max(
                              10,
                              Math.min(100, Number(e.target.value) || 50)
                            ),
                          })
                        }
                        className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-600 mb-1">
                        WhatsApp Admin (for confirmation)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 628123456789"
                        value={settingsDraft.bankTransfer?.whatsappNumber || ''}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            bankTransfer: {
                              bankName: settingsDraft.bankTransfer?.bankName || '',
                              accountNumber: settingsDraft.bankTransfer?.accountNumber || '',
                              accountHolder: settingsDraft.bankTransfer?.accountHolder || '',
                              whatsappNumber: e.target.value,
                              instructions: settingsDraft.bankTransfer?.instructions || '',
                            },
                          })
                        }
                        className="w-full border border-stone-300 px-3 py-2"
                      />
                    </div>
                    <div className="md:col-span-2 lg:col-span-3">
                      <label className="block text-stone-600 mb-1">
                        Transfer Instructions (Optional, multiline)
                      </label>
                      <textarea
                        rows={2}
                        placeholder="e.g. Include your booking code in the transfer description and upload proof."
                        value={settingsDraft.bankTransfer?.instructions || ''}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            bankTransfer: {
                              bankName: settingsDraft.bankTransfer?.bankName || '',
                              accountNumber: settingsDraft.bankTransfer?.accountNumber || '',
                              accountHolder: settingsDraft.bankTransfer?.accountHolder || '',
                              whatsappNumber: settingsDraft.bankTransfer?.whatsappNumber || '',
                              instructions: e.target.value,
                            },
                          })
                        }
                        className="w-full border border-stone-300 px-3 py-2 leading-relaxed resize-y"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-stone-200">
                  <div>
                    <label className="block text-stone-600 mb-1">Primary Gallery Domain</label>
                    <input
                      type="text"
                      placeholder="soullmongallery.com"
                      value={settingsDraft.galleryDomain ?? 'soullmongallery.com'}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, galleryDomain: e.target.value })
                      }
                      className="w-full border border-stone-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Services & Partnerships Email</label>
                    <input
                      type="email"
                      placeholder="studio@soullmongallery.com"
                      value={settingsDraft.studioEmail ?? 'studio@soullmongallery.com'}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, studioEmail: e.target.value })
                      }
                      className="w-full border border-stone-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Orders & Acquisitions Email</label>
                    <input
                      type="email"
                      placeholder="order@soullmongallery.com"
                      value={settingsDraft.orderEmail ?? 'order@soullmongallery.com'}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, orderEmail: e.target.value })
                      }
                      className="w-full border border-stone-300 px-3 py-2"
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-4 border-t border-stone-200">
                  <div>
                    <p className="font-semibold text-stone-900 uppercase">
                      Social Media Links (Footer)
                    </p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Add full URLs for your gallery social channels. Active links automatically unlock the footer icons.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {(
                      [
                        ['instagram', 'Instagram', 'https://instagram.com/...'],
                        ['facebook', 'Facebook', 'https://facebook.com/...'],
                        ['tiktok', 'TikTok', 'https://tiktok.com/@...'],
                        ['youtube', 'YouTube', 'https://youtube.com/@...'],
                        ['x', 'X (Twitter)', 'https://x.com/...'],
                      ] as const
                    ).map(([key, label, placeholder]) => (
                      <div key={key}>
                        <label className="block text-stone-600 mb-1">{label}</label>
                        <input
                          type="url"
                          placeholder={placeholder}
                          value={settingsDraft.socialLinks?.[key] || ''}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              socialLinks: {
                                ...settingsDraft.socialLinks,
                                [key]: e.target.value,
                              },
                            })
                          }
                          className="w-full border border-stone-300 px-3 py-2"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-4 border-t border-stone-200">
                  <div>
                    <p className="font-semibold text-stone-900 uppercase">
                      Default Display Currency & Exchange Rates
                    </p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Set the default currency shown to visitors (USD by default) and the IDR conversion rate per currency unit.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <div>
                      <label className="block text-stone-600 mb-1">Default Currency</label>
                      <select
                        value={settingsDraft.defaultCurrency || 'USD'}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            defaultCurrency: e.target.value as SupportedCurrency,
                          })
                        }
                        className="w-full border border-stone-300 bg-white px-3 py-2"
                      >
                        {SUPPORTED_CURRENCIES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    {SUPPORTED_CURRENCIES.filter((c) => c.code !== 'IDR').map((c) => (
                      <div key={c.code}>
                        <label className="block text-stone-600 mb-1">1 {c.code} = (IDR)</label>
                        <input
                          type="number"
                          min={100}
                          value={
                            settingsDraft.currencyRates?.[c.code] ??
                            DEFAULT_CURRENCY_RATES[c.code]
                          }
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              currencyRates: {
                                ...DEFAULT_CURRENCY_RATES,
                                ...(settingsDraft.currencyRates || {}),
                                [c.code]: Number(e.target.value) || DEFAULT_CURRENCY_RATES[c.code],
                              },
                            })
                          }
                          className="w-full border border-stone-300 px-3 py-2 tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-4 border-t border-stone-200">
                  <div>
                    <p className="font-semibold text-stone-900 uppercase">
                      Default Preview Mode per Category
                    </p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Choose the default client preview layout for each category (e.g. room wall preview for paintings, pedestal display for sculptures, bags, and collectibles).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {getGalleryCategories(settingsDraft).map((cat) => {
                      const currentMode = cat.defaultPreviewMode || 'room';
                      return (
                        <div
                          key={cat.id}
                          className="flex items-center justify-between gap-3 border border-stone-200 bg-[#FBF9F5] px-3 py-2.5"
                        >
                          <span className="font-medium text-stone-800">{cat.name}</span>
                          <select
                            aria-label={`Preview mode ${cat.name}`}
                            value={currentMode}
                            onChange={(e) => {
                              const nextMode = e.target.value as ResolvedPreviewMode;
                              const nextCategories = getGalleryCategories(settingsDraft).map((c) =>
                                c.id === cat.id ? { ...c, defaultPreviewMode: nextMode } : c
                              );
                              setSettingsDraft({
                                ...settingsDraft,
                                categories: nextCategories,
                                categoryPreviewModes: Object.fromEntries(
                                  nextCategories.map((c) => [c.name, c.defaultPreviewMode])
                                ),
                              });
                            }}
                            className="border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value="room">Wall Room Preview</option>
                            <option value="pedestal">Display / Pedestal Preview</option>
                            <option value="none">Photos & COA Only</option>
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3 pt-4 border-t border-stone-200">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-stone-900 uppercase flex items-center gap-1.5">
                        <Frame className="w-3.5 h-3.5 text-[#1E3A8A]" />
                        Frame Options & Pricing (Product Detail)
                      </p>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        Manage frame types and additional prices shown on every product detail page, cart, checkout, and invoice. Set price to 0 for free/unframed.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const current = getFrameOptions(settingsDraft, true);
                        const nextOption: FrameOption = {
                          id: `frame-${Date.now().toString(36)}`,
                          name: '',
                          colorHex: '#3A2618',
                          priceIdr: 0,
                          description: '',
                          enabled: true,
                        };
                        setSettingsDraft({
                          ...settingsDraft,
                          frameOptions: [...current, nextOption],
                        });
                      }}
                      className="inline-flex items-center gap-1.5 border border-[#1C1917] bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-900 hover:bg-stone-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Frame Type
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {getFrameOptions(settingsDraft, true).map((frame, idx, list) => {
                      const updateFrame = (patch: Partial<FrameOption>) => {
                        const updated = list.map((item, i) =>
                          i === idx ? { ...item, ...patch } : item
                        );
                        setSettingsDraft({
                          ...settingsDraft,
                          frameOptions: updated,
                        });
                      };
                      const removeFrame = () => {
                        setSettingsDraft({
                          ...settingsDraft,
                          frameOptions: list.filter((_, i) => i !== idx),
                        });
                      };
                      return (
                        <div
                          key={frame.id || idx}
                          className="border border-stone-200 bg-[#FBF9F5] p-3 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                        >
                          <div className="md:col-span-3">
                            <label className="block text-[11px] text-stone-600 mb-1">
                              Frame Name
                            </label>
                            <input
                              type="text"
                              required
                              placeholder="e.g. Dark Walnut Frame"
                              value={frame.name}
                              onChange={(e) => updateFrame({ name: e.target.value })}
                              className="w-full border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div className="md:col-span-3">
                            <label className="block text-[11px] text-stone-600 mb-1">
                              Description (optional)
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. Solid wood, 4 cm profile"
                              value={frame.description || ''}
                              onChange={(e) => updateFrame({ description: e.target.value })}
                              className="w-full border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-[11px] text-stone-600 mb-1">
                              Price (IDR)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={1000}
                              value={frame.priceIdr}
                              onChange={(e) =>
                                updateFrame({
                                  priceIdr: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                })
                              }
                              className="w-full border border-stone-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                            />
                            <span className="block text-[10px] text-stone-500 mt-0.5 tabular-nums">
                              {frame.priceIdr > 0 ? `+ ${formatPrice(frame.priceIdr)}` : 'Free / Included'}
                            </span>
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-[11px] text-stone-600 mb-1">
                              Swatch Color
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={frame.colorHex && /^#[0-9a-fA-F]{6}$/.test(frame.colorHex) ? frame.colorHex : '#3A2618'}
                                onChange={(e) => updateFrame({ colorHex: e.target.value.toUpperCase() })}
                                className="w-8 h-7 p-0 border border-stone-300 bg-white cursor-pointer shrink-0"
                              />
                              <input
                                type="text"
                                placeholder="None"
                                value={frame.colorHex || ''}
                                onChange={(e) => updateFrame({ colorHex: e.target.value })}
                                className="w-full border border-stone-300 bg-white px-2 py-1.5 text-[11px] tabular-nums"
                              />
                            </div>
                          </div>
                          <div className="md:col-span-2 flex items-center justify-between gap-2 pb-1">
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={frame.enabled}
                                onChange={(e) => updateFrame({ enabled: e.target.checked })}
                                className="accent-[#1E3A8A]"
                              />
                              Active
                            </label>
                            <button
                              type="button"
                              onClick={removeFrame}
                              title="Remove frame option"
                              aria-label={`Remove ${frame.name || 'frame option'}`}
                              className="p-1.5 text-stone-400 hover:text-red-700 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {getFrameOptions(settingsDraft, true).length === 0 && (
                      <p className="text-[11px] text-stone-500 border border-dashed border-stone-300 p-3 text-center">
                        No frame options configured. Click &ldquo;Add Frame Type&rdquo; to offer framing on product detail pages.
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-2 pt-4 border-t border-stone-200">
                  <p className="font-semibold text-stone-800 uppercase">Active Payment Methods</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {settingsDraft.paymentMethods.map((pm, idx) => (
                      <label
                        key={pm.id}
                        className="flex items-center gap-2.5 border border-stone-200 p-3 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={pm.enabled}
                          onChange={(e) => {
                            const updated = [...settingsDraft.paymentMethods];
                            updated[idx] = { ...pm, enabled: e.target.checked };
                            setSettingsDraft({ ...settingsDraft, paymentMethods: updated });
                          }}
                        />
                        <span>{pm.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="bg-[#1C1917] text-white px-6 py-2.5 text-xs font-semibold uppercase tracking-wider"
                  >
                    Save System Configuration
                  </button>
                </div>
              </form>

              {/* Staff Accounts (Owner Only) */}
              {adminUser.role === 'owner' && (
                <section className="bg-white border border-stone-200 p-6 space-y-5 text-xs">
                  <div className="flex items-center gap-2 border-b border-stone-200 pb-3">
                    <Shield className="w-4 h-4 text-[#1E3A8A]" />
                    <h3 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
                      Staff Accounts & Scoped Permissions
                    </h3>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await api.adminCreateStaff(staffForm);
                        setStaffForm({
                          name: '',
                          email: '',
                          password: '',
                          cmsRole: 'manager',
                          permissions: ['catalog', 'orders'],
                        });
                        notifyAction('Staff account added.');
                      } catch (err) {
                        setCmsError(err instanceof Error ? err.message : 'Failed to create staff account.');
                      }
                    }}
                    className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end bg-[#FBF9F5] border border-stone-200 p-4"
                  >
                    <div>
                      <label className="block text-stone-600 mb-1">Staff Name</label>
                      <input
                        type="text"
                        required
                        value={staffForm.name}
                        onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                        className="w-full border border-stone-300 bg-white px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-600 mb-1">Staff Email</label>
                      <input
                        type="email"
                        required
                        placeholder="team@soullmongallery.com"
                        value={staffForm.email}
                        onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                        className="w-full border border-stone-300 bg-white px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-600 mb-1">Password</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={staffForm.password}
                        onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                        className="w-full border border-stone-300 bg-white px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-600 mb-1">CMS Authority</label>
                      <select
                        value={staffForm.cmsRole}
                        onChange={(e) =>
                          setStaffForm({
                            ...staffForm,
                            cmsRole: e.target.value as 'manager' | 'curator',
                          })
                        }
                        className="w-full border border-stone-300 bg-white px-2.5 py-2"
                      >
                        <option value="manager">Pengelola — catalog, auction, orders, settings</option>
                        <option value="curator">Kurator — catalog, auction, editorial</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="bg-[#1E3A8A] text-white px-4 py-2 font-semibold uppercase tracking-wider"
                    >
                      Add Staff
                    </button>
                    <div className="md:col-span-4 pt-1 text-[11px] text-stone-500">
                      Pemilik tunggal memiliki akses penuh. Pengelola mengelola katalog, lelang, pesanan, dan pengaturan. Kurator mengelola katalog, lelang, dan konten editorial.
                    </div>
                  </form>

                  <div className="divide-y divide-stone-200 border border-stone-200">
                    {overview.staffAccounts.map((acc) => (
                      <div key={acc.id} className="p-3 space-y-3">
                        {editingStaffId === acc.id && staffEditDraft ? (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              try {
                                await api.adminUpdateStaff(acc.id, staffEditDraft);
                                setEditingStaffId(null);
                                setStaffEditDraft(null);
                                notifyAction(`CMS account ${staffEditDraft.email} updated.`);
                              } catch (err) {
                                setCmsError(err instanceof Error ? err.message : 'Failed to update staff account.');
                              }
                            }}
                            className="grid grid-cols-1 md:grid-cols-5 gap-2"
                          >
                            <input value={staffEditDraft.name} onChange={(e) => setStaffEditDraft({ ...staffEditDraft, name: e.target.value })} className="border border-stone-300 px-2 py-1.5" placeholder="Name" />
                            <input value={staffEditDraft.email} onChange={(e) => setStaffEditDraft({ ...staffEditDraft, email: e.target.value })} className="border border-stone-300 px-2 py-1.5" placeholder="Email" />
                            <input type="password" value={staffEditDraft.password} onChange={(e) => setStaffEditDraft({ ...staffEditDraft, password: e.target.value })} className="border border-stone-300 px-2 py-1.5" placeholder="New password (optional)" />
                            <select value={staffEditDraft.cmsRole} onChange={(e) => setStaffEditDraft({ ...staffEditDraft, cmsRole: e.target.value as 'manager' | 'curator' })} className="border border-stone-300 px-2 py-1.5">
                              <option value="manager">Pengelola</option>
                              <option value="curator">Kurator</option>
                            </select>
                            <div className="flex gap-2">
                              <button type="submit" className="bg-[#1E3A8A] text-white px-3 py-1.5">Save</button>
                              <button type="button" onClick={() => { setEditingStaffId(null); setStaffEditDraft(null); }} className="border border-stone-300 px-3 py-1.5">Cancel</button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex items-center justify-between gap-4">
                            <div>
                              <span className="font-semibold text-stone-900">{acc.name}</span> ·{' '}
                              <span className="text-stone-600">{acc.email}</span>
                              <span className="ml-2 uppercase text-[10px] font-semibold text-[#1E3A8A]">
                                [{acc.role === 'owner' ? 'Pemilik Tunggal' : acc.cmsRole === 'curator' ? 'Kurator' : 'Pengelola'}]
                              </span>
                              <p className="text-[11px] text-stone-500 mt-0.5">
                                Permissions: {acc.permissions.join(', ')}
                              </p>
                            </div>
                            {acc.role === 'staff' && (
                              <div className="flex items-center gap-2 shrink-0">
                                <button type="button" onClick={() => { setEditingStaffId(acc.id); setStaffEditDraft({ name: acc.name, email: acc.email, password: '', cmsRole: acc.cmsRole === 'curator' ? 'curator' : 'manager' }); }} className="border border-stone-300 px-2 py-1 hover:border-stone-900">Edit</button>
                                <button type="button" onClick={async () => { await api.adminDeleteStaff(acc.id); notifyAction(`Staff access for ${acc.email} revoked.`); }} className="text-red-700 hover:text-red-900 p-1" aria-label={`Delete ${acc.name}`}><Trash2 className="w-4 h-4" /></button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Registered Collector Accounts (Owner Only) */}
              {adminUser.role === 'owner' && (
                <section className="bg-white border border-stone-200 p-6 space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
                    <div>
                      <h3 className="font-serif-display uppercase text-xl font-semibold text-stone-900">
                        Registered Collector Accounts ({overview.buyerAccounts?.length || 0})
                      </h3>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        New accounts require real non-disposable domains, active MX records, and 6-digit email OTP verification. Remove any older unverified/test accounts below.
                      </p>
                    </div>
                  </div>

                  {!overview.buyerAccounts || overview.buyerAccounts.length === 0 ? (
                    <p className="text-stone-500">No collector accounts registered yet.</p>
                  ) : (
                    <div className="divide-y divide-stone-200 border border-stone-200">
                      {overview.buyerAccounts.map((acc) => (
                        <div key={acc.id} className="p-3 space-y-3">
                          {editingBuyerId === acc.id && buyerEditDraft ? (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                try {
                                  await api.adminUpdateBuyer(acc.id, buyerEditDraft);
                                  setEditingBuyerId(null);
                                  setBuyerEditDraft(null);
                                  notifyAction(`Collector account ${acc.email} updated.`);
                                } catch (err) {
                                  setCmsError(err instanceof Error ? err.message : 'Failed to update collector account.');
                                }
                              }}
                              className="grid grid-cols-1 md:grid-cols-5 gap-2"
                            >
                              <input value={buyerEditDraft.name} onChange={(e) => setBuyerEditDraft({ ...buyerEditDraft, name: e.target.value })} className="border border-stone-300 px-2 py-1.5" placeholder="Name" />
                              <input value={buyerEditDraft.alias} onChange={(e) => setBuyerEditDraft({ ...buyerEditDraft, alias: e.target.value })} className="border border-stone-300 px-2 py-1.5" placeholder="Bidder alias" />
                              <input type="password" value={buyerEditDraft.password} onChange={(e) => setBuyerEditDraft({ ...buyerEditDraft, password: e.target.value })} className="border border-stone-300 px-2 py-1.5" placeholder="Reset password" />
                              <label className="flex items-center gap-2 border border-stone-300 px-2 py-1.5">
                                <input type="checkbox" checked={buyerEditDraft.emailVerified} onChange={(e) => setBuyerEditDraft({ ...buyerEditDraft, emailVerified: e.target.checked })} />
                                Email verified
                              </label>
                              <div className="flex gap-2">
                                <button type="submit" className="bg-[#1E3A8A] text-white px-3 py-1.5">Save</button>
                                <button type="button" onClick={() => { setEditingBuyerId(null); setBuyerEditDraft(null); }} className="border border-stone-300 px-3 py-1.5">Cancel</button>
                              </div>
                            </form>
                          ) : (
                            <div className="flex items-center justify-between gap-4">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-stone-900">{acc.name}</span>
                                  <span className="text-stone-600">{acc.email}</span>
                                  <span className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${acc.emailVerified ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}`}>
                                    {acc.emailVerified ? 'Email Verified' : 'Legacy / Unverified'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-stone-500 mt-0.5">Kolektor: {acc.alias} · Registered {formatDateTime(acc.createdAt)}</p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button type="button" onClick={() => { setEditingBuyerId(acc.id); setBuyerEditDraft({ name: acc.name, alias: acc.alias, password: '', emailVerified: acc.emailVerified }); }} className="border border-stone-300 px-2 py-1 hover:border-stone-900">Edit</button>
                                <button type="button" onClick={() => { setNotifyingBuyerId(acc.id); setBuyerNotificationDraft({ subject: '', message: '' }); }} className="border border-stone-300 px-2 py-1 text-[#1E3A8A] hover:border-[#1E3A8A]">Email</button>
                                <button type="button" onClick={async () => { await api.adminDeleteBuyer(acc.id); notifyAction(`Collector account ${acc.email} removed.`); }} className="text-red-700 hover:text-red-900 p-1" aria-label={`Remove collector ${acc.email}`} title="Delete collector account"><Trash2 className="w-4 h-4" /></button>
                              </div>
                            </div>
                          )}
                          {notifyingBuyerId === acc.id && (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                try {
                                  const res = await api.adminNotifyBuyer(acc.id, buyerNotificationDraft);
                                  setNotifyingBuyerId(null);
                                  setBuyerNotificationDraft({ subject: '', message: '' });
                                  notifyAction(res.emailed ? `Notification email sent to ${acc.email}.` : `Portal notification created for ${acc.email}; email delivery unavailable.`);
                                } catch (err) {
                                  setCmsError(err instanceof Error ? err.message : 'Failed to send collector notification.');
                                }
                              }}
                              className="grid grid-cols-1 md:grid-cols-12 gap-2 bg-[#FBF9F5] border border-stone-200 p-3"
                            >
                              <input value={buyerNotificationDraft.subject} onChange={(e) => setBuyerNotificationDraft({ ...buyerNotificationDraft, subject: e.target.value })} className="md:col-span-4 border border-stone-300 px-2 py-1.5" placeholder="Email subject" required />
                              <textarea value={buyerNotificationDraft.message} onChange={(e) => setBuyerNotificationDraft({ ...buyerNotificationDraft, message: e.target.value })} className="md:col-span-6 border border-stone-300 px-2 py-1.5" rows={3} placeholder="Notification message" required />
                              <div className="md:col-span-2 flex gap-2">
                                <button type="submit" className="bg-[#1E3A8A] text-white px-3 py-1.5">Send</button>
                                <button type="button" onClick={() => setNotifyingBuyerId(null)} className="border border-stone-300 px-3 py-1.5">Cancel</button>
                              </div>
                            </form>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Audit Log */}
              <section className="bg-white border border-stone-200 p-6 space-y-4">
                <h3 className="font-serif-display uppercase text-xl font-semibold text-stone-900 border-b border-stone-200 pb-3">
                  System & Security Audit Log
                </h3>
                <div className="overflow-x-auto max-h-96 overflow-y-auto border border-stone-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FBF9F5] border-b border-stone-200 text-stone-500 uppercase sticky top-0">
                      <tr>
                        <th className="py-2.5 px-3 font-medium">Timestamp</th>
                        <th className="py-2.5 px-3 font-medium">Actor</th>
                        <th className="py-2.5 px-3 font-medium">Action</th>
                        <th className="py-2.5 px-3 font-medium">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {overview.auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 px-3 tabular-nums text-stone-500 whitespace-nowrap">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-stone-900 whitespace-nowrap">
                            {log.actorName} ({log.actorRole})
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[#1E3A8A] whitespace-nowrap">
                            {log.action}
                          </td>
                          <td className="py-2.5 px-3 text-stone-700">{log.details}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
