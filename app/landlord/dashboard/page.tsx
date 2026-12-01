'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { getCurrentUser, logout } from '@/lib/authApi';
import { apiClient } from '@/lib/apiClient';
import {
  Building2,
  Users,
  CalendarCheck,
  CheckCircle,
  Clock,
  LogOut,
  PlusCircle,
  Eye,
  ShieldCheck,
  Loader2,
  TrendingUp,
  FileText,
  Pencil,
  Lock,
  CheckCircle2,
  XCircle,
  Briefcase,
  DollarSign,
  Calendar,
  Trash2,
  Crosshair,
  Navigation,
  MessageSquare
} from 'lucide-react';
import RoleGuard from '@/components/RoleGuard';
import ImageUploader, {
  ImageItem,
  MAX_IMAGE_FILE_BYTES,
  MAX_IMAGE_TOTAL_BYTES,
  parseImageUrlsToItems
} from '@/components/ImageUploader';
import { showToast, toast } from '@/components/Toast';
import NotificationBell from '@/components/NotificationBell';
import InquiryChatDrawer from '@/components/InquiryChatDrawer';
import { OPEN_INQUIRY_CHAT_EVENT } from '@/lib/communicationApi';
import { confirmAction } from '@/lib/confirmDialog';
import {
  fetchLandlordLeases,
  createLeaseAgreement,
  uploadLeaseDocument,
  updateLeaseStatus,
  type LeaseAgreement,
  type LeaseStatus as LeaseStatusType
} from '@/lib/leaseApi';

const defaultSampleImages: ImageItem[] = [
  { id: 'sample-1', url: 'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=800&q=80', isExisting: true },
  { id: 'sample-2', url: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=800&q=80', isExisting: true },
  { id: 'sample-3', url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80', isExisting: true }
];

const initialLeaseFormState = {
  propertyId: '',
  tenantId: '',
  bookingInquiryId: '',
  monthlyRent: '',
  securityDeposit: '',
  startDate: '',
  endDate: '',
  rentDueDay: '1',
  notes: ''
};

interface PropertyFormState {
  title: string;
  description: string;
  category: string;
  monthlyRent: number;
  securityDeposit: number;
  address: string;
  city: string;
  latitude: number | '';
  longitude: number | '';
  beds: number;
  baths: number;
  sqft: number;
  amenities: string;
}

function formatLeaseFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function leaseStatusClasses(status: LeaseStatusType | string): string {
  switch (status) {
    case 'ACTIVE':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'EXPIRING_SOON':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'EXPIRED':
      return 'bg-slate-100 text-slate-700 border-slate-200';
    case 'TERMINATED':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-sky-50 text-sky-800 border-sky-200';
  }
}

function LandlordDashboardInner() {
  const [properties, setProperties] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [leases, setLeases] = useState<LeaseAgreement[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingPropertyId, setEditingPropertyId] = useState<number | null>(null);
  const [images, setImages] = useState<ImageItem[]>(defaultSampleImages);
  const [formError, setFormError] = useState<string | null>(null);

  // Lease management state
  const [leaseModalOpen, setLeaseModalOpen] = useState(false);
  const [leaseSubmitting, setLeaseSubmitting] = useState(false);
  const [leaseFormError, setLeaseFormError] = useState<string | null>(null);
  const [leaseForm, setLeaseForm] = useState(initialLeaseFormState);
  const [leasePdf, setLeasePdf] = useState<File | null>(null);
  const leasePdfInputRef = useRef<HTMLInputElement>(null);
  const [uploadingLeaseId, setUploadingLeaseId] = useState<number | null>(null);

  const initialFormState: PropertyFormState = {
    title: '',
    description: '',
    category: 'VILLA',
    monthlyRent: 2500,
    securityDeposit: 5000,
    address: '123 Palm Ave',
    city: 'Miami',
    latitude: '',
    longitude: '',
    beds: 3,
    baths: 2,
    sqft: 2000,
    amenities: 'WiFi, Pool, Garden, Parking'
  };

  const [form, setForm] = useState<PropertyFormState>(initialFormState);
  const [locatingAddress, setLocatingAddress] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [chatInquiry, setChatInquiry] = useState<{ id: number; title: string; subtitle: string } | null>(null);

  useEffect(() => {
    setUser(getCurrentUser());
    const handleUserUpdate = (e: any) => {
      if (e.detail) {
        setUser(e.detail);
      } else {
        setUser(getCurrentUser());
      }
    };
    window.addEventListener('renthome_user_updated', handleUserUpdate);
    return () => window.removeEventListener('renthome_user_updated', handleUserUpdate);
  }, []);

  // Deep link and in-place notification clicks open the inquiry chat drawer.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const deepLinkId = Number(params.get('chatInquiryId'));
    if (Number.isFinite(deepLinkId) && deepLinkId > 0) {
      setChatInquiry({
        id: deepLinkId,
        title: 'Landlord Inquiry Chat',
        subtitle: `Inquiry #${deepLinkId}`,
      });
    }

    const handleOpenChat = (event: Event) => {
      const id = Number((event as CustomEvent<{ inquiryId?: number }>).detail?.inquiryId);
      if (!Number.isFinite(id) || id <= 0) return;
      setChatInquiry({
        id,
        title: 'Landlord Inquiry Chat',
        subtitle: `Inquiry #${id}`,
      });
    };
    window.addEventListener(OPEN_INQUIRY_CHAT_EVENT, handleOpenChat);
    return () => window.removeEventListener(OPEN_INQUIRY_CHAT_EVENT, handleOpenChat);
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [propsData, bookingsData, leasesData] = await Promise.allSettled([
        apiClient.get<any[]>('/app/landlord/properties'),
        apiClient.get<any[]>('/app/landlord/bookings'),
        fetchLandlordLeases()
      ]);

      if (propsData.status === 'fulfilled') setProperties(propsData.value || []);
      if (bookingsData.status === 'fulfilled') setBookings(bookingsData.value || []);
      if (leasesData.status === 'fulfilled') setLeases(leasesData.value || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenCreateModal = () => {
    setEditingPropertyId(null);
    setForm(initialFormState);
    setImages(defaultSampleImages);
    setFormError(null);
    setModalOpen(true);
  };

  const handleOpenEditModal = (prop: any) => {
    setEditingPropertyId(prop.id);
    setForm({
      title: prop.title || prop.name || '',
      description: prop.description || '',
      category: prop.category || 'VILLA',
      monthlyRent: prop.monthlyRent || prop.price || 0,
      securityDeposit: prop.securityDeposit || 0,
      address: prop.address || prop.location || '',
      city: prop.city || '',
      latitude: prop.latitude !== undefined && prop.latitude !== null ? prop.latitude : '',
      longitude: prop.longitude !== undefined && prop.longitude !== null ? prop.longitude : '',
      beds: prop.beds || 1,
      baths: prop.baths || 1,
      sqft: prop.sqft || 500,
      amenities: Array.isArray(prop.amenities)
        ? prop.amenities.join(', ')
        : (prop.amenities || 'WiFi, AC')
    });

    const parsedImages = parseImageUrlsToItems(prop.imageUrls || prop.imageUrl);
    setImages(parsedImages.length > 0 ? parsedImages : defaultSampleImages);
    setFormError(null);
    setModalOpen(true);
  };

  const parseCoordinateInput = (value: string): number | '' => {
    if (!value.trim()) return '';
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : '';
  };

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not available in this browser. Enter coordinates manually.', 'warning');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setForm((prev) => ({
          ...prev,
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
        }));
        showToast('Current GPS coordinates added to the listing.', 'success');
      },
      () => {
        showToast('Unable to access your location. You can enter coordinates manually.', 'error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleLookupCoordinates = async () => {
    const addressQuery = `${form.address.trim()}, ${form.city.trim()}`.replace(/^,\s*|,\s*$/g, '').trim();
    if (!addressQuery) {
      showToast('Enter a street address and city before looking up coordinates.', 'warning');
      return;
    }

    setLocatingAddress(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(addressQuery)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (!response.ok) {
        throw new Error(`Lookup failed (${response.status})`);
      }
      const results = (await response.json()) as Array<{ lat: string; lon: string }>;
      const first = results[0];
      const latitude = first ? Number(first.lat) : NaN;
      const longitude = first ? Number(first.lon) : NaN;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        showToast('No coordinates were found for this address. You can enter them manually.', 'warning');
        return;
      }
      setForm((prev) => ({
        ...prev,
        latitude: Number(latitude.toFixed(6)),
        longitude: Number(longitude.toFixed(6)),
      }));
      showToast('Coordinates found from the address.', 'success');
    } catch {
      showToast('Address lookup is unavailable. You can enter coordinates manually.', 'error');
    } finally {
      setLocatingAddress(false);
    }
  };

  const handleSaveProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Guard against oversized uploads before calling the API (backend limit: 10 MB/file, 60 MB/request)
    const newFiles = images.map((img) => img.file).filter((file): file is File => Boolean(file));
    const oversizedFile = newFiles.find((file) => file.size > MAX_IMAGE_FILE_BYTES);
    if (oversizedFile) {
      setFormError(`"${oversizedFile.name}" is larger than 10 MB. Please compress it or choose a smaller photo.`);
      return;
    }
    const totalBytes = newFiles.reduce((sum, file) => sum + file.size, 0);
    if (totalBytes > MAX_IMAGE_TOTAL_BYTES) {
      setFormError('Selected photos exceed the 60 MB total limit. Please remove or compress some photos.');
      return;
    }

    // Business rule: Minimum 3 photos, Maximum 10 photos
    if (images.length < 3) {
      setFormError(`At least 3 photos are required for listing submission (currently ${images.length}/3). Please add more photos.`);
      return;
    }
    if (images.length > 10) {
      setFormError(`Maximum 10 photos allowed (currently ${images.length}/10). Please remove excess photos.`);
      return;
    }

    try {
      setSubmitting(true);

      // Bundle into multipart/form-data
      const formData = new FormData();
      formData.append('title', form.title.trim());
      formData.append('description', form.description.trim());
      formData.append('category', form.category);
      formData.append('monthlyRent', String(Number(form.monthlyRent)));
      formData.append('securityDeposit', String(Number(form.securityDeposit)));
      formData.append('address', form.address.trim());
      formData.append('city', form.city.trim());
      if (form.latitude !== '') {
        formData.append('latitude', String(Number(form.latitude)));
      }
      if (form.longitude !== '') {
        formData.append('longitude', String(Number(form.longitude)));
      }
      formData.append('beds', String(Number(form.beds)));
      formData.append('baths', String(Number(form.baths)));
      formData.append('sqft', String(Number(form.sqft)));

      // Amenities array
      const amenitiesArr = form.amenities.split(',').map((s) => s.trim()).filter(Boolean);
      amenitiesArr.forEach((amenity) => {
        formData.append('amenities', amenity);
      });

      // Images: append newly selected files to 'images' and retained URLs to 'imageUrls'
      images.forEach((img) => {
        if (img.file) {
          formData.append('images', img.file);
        } else if (img.url && !img.url.startsWith('blob:')) {
          formData.append('imageUrls', img.url);
        }
      });

      if (editingPropertyId) {
        await apiClient.post(`/app/landlord/properties/${editingPropertyId}/update`, formData, true);
      } else {
        await apiClient.post('/app/landlord/properties', formData, true);
      }

      setModalOpen(false);
      setEditingPropertyId(null);
      loadData();
    } catch (err: any) {
      setFormError(err.message || 'Failed to save property listing');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAvailability = async (id: number) => {
    const target = properties.find((p) => p.id === id);
    if (target && target.status !== 'APPROVED') {
      showToast('Availability can only be toggled for properties approved by an admin.', 'warning');
      return;
    }
    try {
      await apiClient.post(`/app/landlord/properties/${id}/toggle-availability`);
      showToast('Property availability toggled successfully.', 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to toggle availability', 'error');
    }
  };

  const [updatingBookingId, setUpdatingBookingId] = useState<number | null>(null);

  const handleLogout = async () => {
    const confirmed = await confirmAction({
      title: 'Sign Out?',
      text: 'Are you sure you want to log out of your RentHome account?',
      confirmText: 'Yes, Sign Out',
      cancelText: 'Cancel',
      isDanger: true,
    });
    if (confirmed) {
      logout();
    }
  };

  const handleDeleteProperty = async (propId: number, propName: string) => {
    const confirmed = await confirmAction({
      title: 'Delete Property Listing?',
      text: `Are you sure you want to remove "${propName}"? This action cannot be undone.`,
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
      isDanger: true,
    });
    if (!confirmed) return;

    try {
      await apiClient.post(`/app/landlord/properties/${propId}/delete`);
      showToast('Property listing deleted successfully.', 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete property listing', 'error');
    }
  };

  const handleUpdateBookingStatus = async (bookingId: number, newStatus: string) => {
    if (newStatus === 'REJECTED') {
      const confirmed = await confirmAction({
        title: 'Reject Booking Inquiry?',
        text: 'Are you sure you want to decline this tenant booking inquiry?',
        confirmText: 'Yes, Reject',
        cancelText: 'Cancel',
        isDanger: true,
      });
      if (!confirmed) return;
    }

    try {
      setUpdatingBookingId(bookingId);
      await apiClient.post(`/app/landlord/bookings/${bookingId}/update-status`, { newStatus });
      const friendlyStatus = newStatus.replace('_', ' ').toLowerCase();
      showToast(`Inquiry status updated to ${friendlyStatus}.`, 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to update booking status', 'error');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleOpenLeaseModal = (inquiry?: any) => {
    const propertyId = inquiry?.property?.id || inquiry?.propertyId || properties[0]?.id;
    if (!propertyId) {
      showToast('Add a property before creating a lease agreement.', 'error');
      return;
    }
    if (inquiry && !inquiry.tenantId) {
      showToast('This inquiry is missing tenant details. Please refresh and try again.', 'error');
      return;
    }

    setLeaseForm({
      propertyId: String(propertyId),
      tenantId: inquiry?.tenantId ? String(inquiry.tenantId) : '',
      bookingInquiryId: inquiry?.id ? String(inquiry.id) : '',
      monthlyRent: String(inquiry?.property?.price ?? properties.find((p) => p.id === propertyId)?.monthlyRent ?? ''),
      securityDeposit: String(inquiry?.property?.securityDeposit ?? 0),
      startDate: inquiry?.preferredMoveInDate || '',
      endDate: '',
      rentDueDay: '1',
      notes: inquiry?.remarks || ''
    });
    setLeasePdf(null);
    if (leasePdfInputRef.current) leasePdfInputRef.current.value = '';
    setLeaseFormError(null);
    setLeaseModalOpen(true);
  };

  const handleCreateLeaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeaseFormError(null);

    if (!leaseForm.propertyId || !leaseForm.tenantId || !leaseForm.startDate || !leaseForm.endDate) {
      setLeaseFormError('Property, tenant, start date and end date are required.');
      return;
    }
    if (leaseForm.endDate < leaseForm.startDate) {
      setLeaseFormError('Lease end date must be on or after the start date.');
      return;
    }
    if (leasePdf && (!leasePdf.name.toLowerCase().endsWith('.pdf') && leasePdf.type !== 'application/pdf')) {
      setLeaseFormError('Lease documents must be PDF files.');
      return;
    }

    try {
      setLeaseSubmitting(true);
      await createLeaseAgreement({
        propertyId: Number(leaseForm.propertyId),
        tenantId: Number(leaseForm.tenantId),
        bookingInquiryId: leaseForm.bookingInquiryId ? Number(leaseForm.bookingInquiryId) : null,
        monthlyRent: Number(leaseForm.monthlyRent),
        securityDeposit: leaseForm.securityDeposit ? Number(leaseForm.securityDeposit) : null,
        startDate: leaseForm.startDate,
        endDate: leaseForm.endDate,
        rentDueDay: leaseForm.rentDueDay ? Number(leaseForm.rentDueDay) : null,
        notes: leaseForm.notes,
        leasePdf
      });

      showToast('Lease agreement created successfully.', 'success');
      setLeaseModalOpen(false);
      await loadData();
      scrollToSection('leases-section');
    } catch (err: any) {
      setLeaseFormError(err.message || 'Failed to create lease agreement');
    } finally {
      setLeaseSubmitting(false);
    }
  };

  const handleUploadLeaseDocument = async (leaseId: number, event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      showToast('Only PDF lease documents are allowed.', 'error');
      event.target.value = '';
      return;
    }

    try {
      setUploadingLeaseId(leaseId);
      await uploadLeaseDocument(leaseId, file);
      showToast('Lease PDF uploaded successfully.', 'success');
      await loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to upload lease document', 'error');
    } finally {
      setUploadingLeaseId(null);
      event.target.value = '';
    }
  };

  const handleTerminateLease = async (lease: LeaseAgreement) => {
    const confirmed = await confirmAction({
      title: 'Terminate Lease Agreement?',
      text: `This will mark the lease for ${lease.tenantName} at ${lease.propertyTitle} as TERMINATED. This action cannot be undone.`,
      confirmText: 'Yes, Terminate',
      cancelText: 'Keep Lease',
      isDanger: true
    });
    if (!confirmed) return;

    try {
      await updateLeaseStatus(lease.id, 'TERMINATED');
      showToast('Lease terminated successfully.', 'success');
      await loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to terminate lease', 'error');
    }
  };

  const selectedLeaseProperty = properties.find((p) => String(p.id) === String(leaseForm.propertyId));
  const leasePropertyLabel = selectedLeaseProperty
    ? `${selectedLeaseProperty.title || selectedLeaseProperty.name || 'Property'} — ${[selectedLeaseProperty.address || selectedLeaseProperty.location, selectedLeaseProperty.city].filter(Boolean).join(', ')}`
    : leaseForm.propertyId
      ? `Property #${leaseForm.propertyId}`
      : 'No property selected';

  const propertyInquiryBookings = bookings.filter(
    (b) => String(b.property?.id ?? b.propertyId ?? '') === String(leaseForm.propertyId)
  );
  const leaseTenantOptions = propertyInquiryBookings.length > 0 ? propertyInquiryBookings : bookings;

  const formatTenantOptionLabel = (booking: any): string => {
    const name = booking.tenantName || booking.name || `Tenant #${booking.tenantId}`;
    const detail = booking.preferredMoveInDate
      ? `Move-in ${booking.preferredMoveInDate}`
      : booking.tenantEmail || booking.email || '';
    return detail ? `${name} — ${detail}` : name;
  };

  const handleLeaseTenantChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextTenantId = e.target.value;
    const booking = leaseTenantOptions.find((b) => String(b.tenantId) === nextTenantId);
    setLeaseForm((prev) => ({
      ...prev,
      tenantId: nextTenantId,
      bookingInquiryId: booking?.id != null ? String(booking.id) : '',
      startDate: booking?.preferredMoveInDate || prev.startDate
    }));
  };

  const handleClearLeasePdf = () => {
    setLeasePdf(null);
    if (leasePdfInputRef.current) leasePdfInputRef.current.value = '';
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shadow-inner">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-lg text-slate-900 tracking-tight">RentHome</span>
                <span className="text-slate-300">/</span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                  Landlord Workspace
                </span>
              </div>
              <p className="text-xs text-slate-500">Property portfolio & booking inquiries</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell />

            <Link
              href="/profile"
              className="flex items-center gap-2.5 p-1.5 sm:px-3 sm:py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-indigo-300 transition-all cursor-pointer group shadow-2xs"
            >
              <div className="w-8 h-8 rounded-full overflow-hidden bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-xs shrink-0">
                {user?.profileImageUrl || (user?.profileImage && user?.profileImage.startsWith('http')) ? (
                  <img
                    src={user.profileImageUrl || user.profileImage}
                    alt={user.name || 'User'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{user?.name ? user.name.charAt(0).toUpperCase() : 'L'}</span>
                )}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-bold text-slate-800 leading-tight group-hover:text-indigo-600 transition-colors">
                  {user?.name || 'Landlord'}
                </p>
                <p className="text-[10px] text-slate-400 leading-none mt-0.5">Account & Settings</p>
              </div>
            </Link>

            <button
              onClick={handleLogout}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 lg:px-8 py-6 space-y-6">
        {/* Welcome Banner */}
        <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 rounded-2xl p-6 text-white shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-semibold text-indigo-200 uppercase tracking-wider">
                Verified Landlord Partner
              </span>
            </div>
            <h1 className="text-2xl font-bold font-display">Manage Your Listings</h1>
            <p className="text-indigo-200 text-xs mt-1">
              Upload properties with high-resolution image galleries, track approval status, and manage inquiry requests.
            </p>
          </div>
          <button
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-indigo-900 font-bold rounded-xl text-xs hover:bg-indigo-50 shadow-sm transition-all cursor-pointer shrink-0 active:scale-95"
          >
            <PlusCircle className="w-4 h-4 text-indigo-600" />
            <span>Post New Property</span>
          </button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Total Properties</span>
              <Building2 className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-2xl font-bold font-display text-slate-900 mt-2">
              {properties.length}
            </div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Approved Listings</span>
              <CheckCircle className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold font-display text-emerald-600 mt-2">
              {properties.filter((p) => p.status === 'APPROVED').length}
            </div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Pending Review</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-bold font-display text-amber-600 mt-2">
              {properties.filter((p) => p.status === 'PENDING').length}
            </div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Booking Inquiries</span>
              <CalendarCheck className="w-4 h-4 text-purple-600" />
            </div>
            <div className="text-2xl font-bold font-display text-purple-600 mt-2">
              {bookings.length}
            </div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Active Tenants</span>
              <FileText className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold font-display text-emerald-600 mt-2">
              {leases.filter((l) => l.status === 'ACTIVE' || l.status === 'EXPIRING_SOON').length}
            </div>
          </div>
        </div>

        {/* Workspace section navigation */}
        <div className="flex items-center gap-2 p-1.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-x-auto">
          <button
            type="button"
            onClick={() => scrollToSection('properties-section')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer whitespace-nowrap"
          >
            <Building2 className="w-4 h-4 text-indigo-600" />
            Properties
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('inquiries-section')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer whitespace-nowrap"
          >
            <CalendarCheck className="w-4 h-4 text-purple-600" />
            Booking Inquiries
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('leases-section')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-emerald-600" />
            Active Tenants &amp; Leases
          </button>
        </div>

        {/* Properties Table Card */}
        <div id="properties-section" className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold font-display text-slate-900">My Properties</h2>
              <p className="text-xs text-slate-500">Real-time status of your active and pending property submissions</p>
            </div>
            <button
              onClick={handleOpenCreateModal}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add Listing</span>
            </button>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <span className="text-xs font-medium">Loading properties...</span>
            </div>
          ) : properties.length === 0 ? (
            <div className="py-12 text-center text-slate-500 space-y-2">
              <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold">No properties listed yet.</p>
              <p className="text-xs text-slate-400">Click &quot;Post New Property&quot; to submit your first room, flat, or apartment.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {properties.map((prop) => {
                const firstImage =
                  (prop.imageUrls && prop.imageUrls[0]) ||
                  (prop.imageUrl ? prop.imageUrl.split(',')[0].trim() : '') ||
                  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=150&q=80';

                const photoCount = prop.imageUrls?.length || (prop.imageUrl ? prop.imageUrl.split(',').filter(Boolean).length : 0);

                return (
                  <div key={prop.id} className="py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                        <img
                          src={firstImage}
                          alt={prop.title || prop.name}
                          className="w-full h-full object-cover"
                        />
                        {photoCount > 1 && (
                          <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] font-bold px-1.5 py-0.5 rounded backdrop-blur-xs">
                            {photoCount} photos
                          </span>
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">{prop.title || prop.name}</span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-slate-100 text-slate-700">
                            {prop.category}
                          </span>
                          <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider border ${
                            prop.status === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                              : prop.status === 'REJECTED'
                              ? 'bg-rose-50 text-rose-800 border-rose-200/80'
                              : 'bg-amber-50 text-amber-800 border-amber-200/80'
                          }`}>
                            {prop.status === 'PENDING'
                              ? 'PENDING ADMIN APPROVAL'
                              : prop.status === 'APPROVED'
                              ? 'APPROVED'
                              : prop.status === 'REJECTED'
                              ? 'REJECTED'
                              : prop.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          ${prop.monthlyRent || prop.price} / mo • {prop.beds} beds • {prop.baths} baths • {prop.city}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <button
                        type="button"
                        onClick={() => handleToggleAvailability(prop.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                          prop.status !== 'APPROVED'
                            ? 'bg-slate-100 text-slate-400 border border-slate-200/80 hover:bg-amber-50 hover:text-amber-800 hover:border-amber-300'
                            : prop.isAvailable
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                        }`}
                        title={
                          prop.status !== 'APPROVED'
                            ? 'Approval required to toggle availability'
                            : prop.isAvailable
                            ? 'Currently listed for rent. Click to pause.'
                            : 'Currently paused/hidden. Click to list as available.'
                        }
                      >
                        {prop.status !== 'APPROVED' ? (
                          <>
                            <Lock className="w-3 h-3 text-slate-400" />
                            <span>Availability Locked</span>
                          </>
                        ) : prop.isAvailable ? (
                          'Status: Available'
                        ) : (
                          'Status: Paused'
                        )}
                      </button>

                      {/* Edit Property Button */}
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(prop)}
                        className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-indigo-600 transition-colors cursor-pointer shadow-2xs"
                        title="Edit property details & photos"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>

                      {/* Delete Property Button */}
                      <button
                        type="button"
                        onClick={() => handleDeleteProperty(prop.id, prop.title || prop.name)}
                        className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer shadow-2xs"
                        title="Delete listing permanent post"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      {/* Public listing view button */}
                      <Link
                        href={`/properties/${prop.id}`}
                        className="p-2 rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-colors"
                        title="View public listing"
                      >
                        <Eye className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Inquiries Table Card */}
        <div id="inquiries-section" className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
          <div className="mb-4 pb-3 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold font-display text-slate-900">Tenant Booking Inquiries</h2>
              <p className="text-xs text-slate-500">Inbound rental applications & tour visit requests for your listings</p>
            </div>
            {bookings.length > 0 && (
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                {bookings.length} {bookings.length === 1 ? 'Inquiry' : 'Inquiries'}
              </span>
            )}
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <span className="text-xs font-medium">Loading inquiries...</span>
            </div>
          ) : bookings.length === 0 ? (
            <div className="py-8 text-center text-slate-500 space-y-1">
              <CalendarCheck className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-xs font-medium">No booking inquiries received yet.</p>
              <p className="text-[11px] text-slate-400">When tenants submit applications, they will stream here in real-time.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {bookings.map((inquiry) => {
                const propertyName = inquiry.property?.name || inquiry.propertyName || 'Property Listing';
                const applicantName = inquiry.fullName || 'Applicant';
                const visitSlot = inquiry.preferredVisitSlot || inquiry.tourSlot || 'Not specified';
                const isActionLoading = updatingBookingId === inquiry.id;

                return (
                  <div key={inquiry.id} className="py-4.5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                    {/* Applicant & Property Overview */}
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">{applicantName}</span>
                        {(inquiry.tenantEmail || inquiry.email) && (
                          <span className="text-xs text-slate-400">• {inquiry.tenantEmail || inquiry.email}</span>
                        )}
                        {(inquiry.tenantMobile || inquiry.mobileNumber) && (
                          <span className="text-xs text-slate-400">• {inquiry.tenantMobile || inquiry.mobileNumber}</span>
                        )}
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                          inquiry.status === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : inquiry.status === 'REJECTED'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : inquiry.status === 'VISIT_SCHEDULED'
                            ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                            : inquiry.status === 'UNDER_REVIEW'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-sky-50 text-sky-800 border-sky-200'
                        }`}>
                          {inquiry.status}
                        </span>
                      </div>

                      {/* Property link */}
                      <p className="text-xs text-slate-600 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Property:</span>
                        <span className="font-semibold text-slate-800">{propertyName}</span>
                        {inquiry.property?.city && (
                          <span className="text-slate-400">({inquiry.property.city})</span>
                        )}
                      </p>

                      {/* Dynamic Detail Badges */}
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        {inquiry.occupation && (
                          <span className="inline-flex items-center gap-1 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/60 font-medium">
                            <Briefcase className="w-3 h-3 text-slate-400" />
                            {inquiry.occupation}
                          </span>
                        )}
                        {inquiry.monthlyNetIncome != null && (
                          <span className="inline-flex items-center gap-1 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/60 font-medium">
                            <DollarSign className="w-3 h-3 text-emerald-500" />
                            ${Number(inquiry.monthlyNetIncome).toLocaleString()} / mo income
                          </span>
                        )}
                        {inquiry.preferredMoveInDate && (
                          <span className="inline-flex items-center gap-1 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/60 font-medium">
                            <Clock className="w-3 h-3 text-slate-400" />
                            Move-in: {inquiry.preferredMoveInDate}
                          </span>
                        )}
                        {inquiry.numberOfOccupants != null && (
                          <span className="inline-flex items-center gap-1 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/60 font-medium">
                            <Users className="w-3 h-3 text-slate-400" />
                            {inquiry.numberOfOccupants} occupant(s)
                          </span>
                        )}
                      </div>

                      {/* Tour Visit Timing Box */}
                      <div className="inline-flex items-center gap-2 p-2 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs">
                        <CalendarCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span className="text-slate-600">Requested Tour Slot:</span>
                        <strong className="text-indigo-950 font-semibold">{visitSlot}</strong>
                      </div>

                      {inquiry.remarks && (
                        <p className="text-xs text-slate-500 italic bg-slate-50 p-2 rounded-lg border border-slate-100">
                          Note: {inquiry.remarks}
                        </p>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap lg:flex-col items-end gap-1.5 shrink-0 self-end lg:self-center">
                      <button
                        type="button"
                        onClick={() => setChatInquiry({
                          id: inquiry.id,
                          title: `Chat with ${applicantName}`,
                          subtitle: `${propertyName} · Inquiry #${inquiry.id}`,
                        })}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Open Chat</span>
                      </button>

                      {(inquiry.status === 'APPROVED' || inquiry.status === 'SUBMITTED') && (
                        <button
                          type="button"
                          onClick={() => handleOpenLeaseModal(inquiry)}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Convert to Lease</span>
                        </button>
                      )}

                      {inquiry.status !== 'APPROVED' && (
                        <button
                          type="button"
                          disabled={isActionLoading}
                          onClick={() => handleUpdateBookingStatus(inquiry.id, 'APPROVED')}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Accept / Approve</span>
                        </button>
                      )}

                      {inquiry.status !== 'VISIT_SCHEDULED' && inquiry.status !== 'APPROVED' && (
                        <button
                          type="button"
                          disabled={isActionLoading}
                          onClick={() => handleUpdateBookingStatus(inquiry.id, 'VISIT_SCHEDULED')}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Schedule Tour</span>
                        </button>
                      )}

                      {inquiry.status !== 'REJECTED' && (
                        <button
                          type="button"
                          disabled={isActionLoading}
                          onClick={() => handleUpdateBookingStatus(inquiry.id, 'REJECTED')}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 border border-slate-200 transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Active Tenants & Leases Section */}
        <div id="leases-section" className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 scroll-mt-28">
          <div className="mb-4 pb-3 border-b border-slate-100 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold font-display text-slate-900">Active Tenants &amp; Leases</h2>
              <p className="text-xs text-slate-500">Lease terms, rent due dates, and signed PDF agreements in one place</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {leases.length > 0 && (
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">
                  {leases.length} {leases.length === 1 ? 'Lease' : 'Leases'}
                </span>
              )}
              <button
                type="button"
                onClick={() => handleOpenLeaseModal()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>New Lease</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <span className="text-xs font-medium">Loading leases...</span>
            </div>
          ) : leases.length === 0 ? (
            <div className="py-10 text-center text-slate-500 space-y-2">
              <FileText className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-semibold text-slate-700">No lease agreements yet.</p>
              <p className="text-[11px] text-slate-400">
                Approve a booking inquiry and use “Convert to Lease” to add your first tenant.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {leases.map((lease) => (
                <div key={lease.id} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 truncate">{lease.tenantName}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {lease.tenantEmail}
                        {lease.tenantMobile ? ` • ${lease.tenantMobile}` : ''}
                      </p>
                    </div>
                    <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border whitespace-nowrap ${leaseStatusClasses(lease.status)}`}>
                      {lease.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div>
                    <p className="text-xs text-slate-700 flex items-center gap-1.5 font-semibold">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {lease.propertyTitle}
                    </p>
                    {lease.propertyAddress && (
                      <p className="text-[11px] text-slate-400 pl-5">{lease.propertyAddress}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Monthly Rent</p>
                      <p className="text-sm font-bold font-display text-slate-900 mt-0.5">
                        ₹{Number(lease.monthlyRent).toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Next Payment Due</p>
                      <p className="text-sm font-bold font-display text-indigo-700 mt-0.5">
                        {lease.nextPaymentDueDate || '—'}
                      </p>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      Term: <strong className="font-semibold text-slate-800">{lease.startDate} → {lease.endDate}</strong>
                    </span>
                  </div>
                  {lease.rentDueDay != null && (
                    <p className="text-[11px] text-slate-500">Rent due on day {lease.rentDueDay} of each month</p>
                  )}
                  {lease.notes && (
                    <p className="text-[11px] text-slate-500 italic bg-white/80 p-2 rounded-lg border border-slate-200/60">
                      {lease.notes}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {lease.leaseDocumentUrl && (
                      <a
                        href={lease.leaseDocumentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold flex items-center gap-1 transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View PDF</span>
                      </a>
                    )}
                    <input
                      id={`lease-pdf-${lease.id}`}
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={(e) => handleUploadLeaseDocument(lease.id, e)}
                    />
                    <button
                      type="button"
                      disabled={uploadingLeaseId === lease.id}
                      onClick={() => document.getElementById(`lease-pdf-${lease.id}`)?.click()}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                    >
                      {uploadingLeaseId === lease.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FileText className="w-3.5 h-3.5" />
                      )}
                      <span>{lease.leaseDocumentUrl ? 'Replace PDF' : 'View / Upload PDF'}</span>
                    </button>
                    {lease.status !== 'TERMINATED' && (
                      <button
                        type="button"
                        onClick={() => handleTerminateLease(lease)}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Terminate Lease</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upload / Edit Property Modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 overflow-y-auto max-h-[92vh]">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
                <div>
                  <h3 className="text-lg font-bold font-display text-slate-900">
                    {editingPropertyId ? 'Edit Property Listing' : 'Post New Property'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {editingPropertyId
                      ? 'Update listing details and manage high-quality gallery photos.'
                      : 'Submitted listings require admin approval before appearing publicly.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-bold p-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {formError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSaveProperty} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Property Title *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Skyline Heights Penthouse"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    >
                      <option value="VILLA">Villa</option>
                      <option value="APARTMENT">Apartment</option>
                      <option value="FLAT">Flat</option>
                      <option value="ROOM">Room</option>
                      <option value="PG">PG</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Monthly Rent ($) *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={form.monthlyRent}
                      onChange={(e) => setForm({ ...form, monthlyRent: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Security Deposit ($) *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={form.securityDeposit}
                      onChange={(e) => setForm({ ...form, securityDeposit: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
                    <input
                      type="text"
                      required
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      placeholder="e.g. Miami"
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Street Address *</label>
                  <input
                    type="text"
                    required
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="e.g. 123 Palm Ave"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-slate-700">Map Coordinates <span className="font-normal text-slate-400">(optional)</span></p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Enable nearby tenant searches. Values can always be edited manually.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleUseCurrentGps}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        Use Current GPS
                      </button>
                      <button
                        type="button"
                        onClick={handleLookupCoordinates}
                        disabled={locatingAddress}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-700 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {locatingAddress ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
                        Lookup from Address
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Latitude</label>
                      <input
                        type="number"
                        step="any"
                        min="-90"
                        max="90"
                        value={form.latitude}
                        onChange={(e) => setForm({ ...form, latitude: parseCoordinateInput(e.target.value) })}
                        placeholder="e.g. 25.761700"
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Longitude</label>
                      <input
                        type="number"
                        step="any"
                        min="-180"
                        max="180"
                        value={form.longitude}
                        onChange={(e) => setForm({ ...form, longitude: parseCoordinateInput(e.target.value) })}
                        placeholder="e.g. -80.191800"
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Beds *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={form.beds}
                      onChange={(e) => setForm({ ...form, beds: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Baths *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={form.baths}
                      onChange={(e) => setForm({ ...form, baths: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Sqft *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={form.sqft}
                      onChange={(e) => setForm({ ...form, sqft: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                {/* Professional Multi-Image Uploader Component */}
                <div className="pt-2 pb-2">
                  <ImageUploader
                    images={images}
                    onChange={setImages}
                    min={3}
                    max={10}
                    label="Property Listing Photos"
                    helperText="Upload 3 to 10 photos. The first photo will be used as the hero cover across all tenant searches."
                    themeColor="indigo"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amenities (comma-separated)</label>
                  <input
                    type="text"
                    value={form.amenities}
                    onChange={(e) => setForm({ ...form, amenities: e.target.value })}
                    placeholder="WiFi, Pool, Garden, Parking"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Property overview..."
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                  <span className="text-[11px] text-slate-500 font-medium">
                    {images.length < 3 ? (
                      <span className="text-amber-600 font-semibold">⚠️ Minimum 3 photos required</span>
                    ) : (
                      <span className="text-emerald-600 font-semibold">✓ {images.length} photos ready for submission</span>
                    )}
                  </span>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || images.length < 3 || images.length > 10}
                      className="px-5 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{editingPropertyId ? 'Save Changes' : 'Submit Listing for Approval'}</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Create Lease Agreement Modal */}
        {leaseModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 overflow-y-auto max-h-[92vh]">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
                <div>
                  <h3 className="text-lg font-bold font-display text-slate-900">Create Lease Agreement</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Prefilled from the tenant booking inquiry. Review the terms before creating the lease.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLeaseModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-bold p-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {leaseFormError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{leaseFormError}</span>
                </div>
              )}

              <form onSubmit={handleCreateLeaseSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-600">Property</span>
                    <input
                      type="text"
                      readOnly
                      required
                      value={leasePropertyLabel}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 text-slate-600 cursor-default focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-600">Tenant</span>
                    <select
                      required
                      value={leaseForm.tenantId}
                      onChange={handleLeaseTenantChange}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">Select a tenant</option>
                      {leaseTenantOptions.length === 0 && (
                        <option value="" disabled>No booking inquiries available</option>
                      )}
                      {leaseTenantOptions.map((booking, index) => (
                        <option key={booking.id ?? `${booking.tenantId}-${index}`} value={booking.tenantId ?? ''}>
                          {formatTenantOptionLabel(booking)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-600">Monthly Rent</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={leaseForm.monthlyRent}
                      onChange={(e) => setLeaseForm({ ...leaseForm, monthlyRent: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-600">Security Deposit</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={leaseForm.securityDeposit}
                      onChange={(e) => setLeaseForm({ ...leaseForm, securityDeposit: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-600">Start Date</span>
                    <input
                      type="date"
                      required
                      value={leaseForm.startDate}
                      onChange={(e) => setLeaseForm({ ...leaseForm, startDate: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-600">End Date</span>
                    <input
                      type="date"
                      required
                      value={leaseForm.endDate}
                      onChange={(e) => setLeaseForm({ ...leaseForm, endDate: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-600">Rent Due Day (1–28)</span>
                    <input
                      type="number"
                      min="1"
                      max="28"
                      value={leaseForm.rentDueDay}
                      onChange={(e) => setLeaseForm({ ...leaseForm, rentDueDay: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-600">Notes (optional)</span>
                  <textarea
                    rows={2}
                    value={leaseForm.notes}
                    onChange={(e) => setLeaseForm({ ...leaseForm, notes: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="e.g. Utilities included, lock-in period details"
                  />
                </label>

                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-700">Lease Document (.pdf)</p>
                      {leasePdf ? (
                        <div className="mt-1 flex items-center gap-2">
                          <span className="text-[11px] text-slate-600 truncate max-w-[220px]" title={leasePdf.name}>
                            {leasePdf.name}
                          </span>
                          <span className="text-[11px] text-slate-400 shrink-0">{formatLeaseFileSize(leasePdf.size)}</span>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500 mt-1">Optional — you can upload the signed agreement later.</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        ref={leasePdfInputRef}
                        id="lease-modal-pdf"
                        type="file"
                        accept="application/pdf,.pdf"
                        className="hidden"
                        onChange={(e) => setLeasePdf(e.target.files?.[0] || null)}
                      />
                      {leasePdf && (
                        <button
                          type="button"
                          onClick={handleClearLeasePdf}
                          aria-label="Remove selected PDF"
                          title="Remove selected PDF"
                          className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 transition cursor-pointer text-lg font-bold leading-none"
                        >
                          ×
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => leasePdfInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
                      >
                        Choose PDF
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setLeaseModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={leaseSubmitting}
                    className="px-5 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {leaseSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Create Lease Agreement</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>

      {chatInquiry && (
        <InquiryChatDrawer
          inquiryId={chatInquiry.id}
          open={Boolean(chatInquiry)}
          onClose={() => setChatInquiry(null)}
          title={chatInquiry.title}
          subtitle={chatInquiry.subtitle}
        />
      )}
    </div>
  );
}

export default function LandlordDashboardPage() {
  return (
    <RoleGuard allowedRoles={['LANDLORD']}>
      <LandlordDashboardInner />
    </RoleGuard>
  );
}
