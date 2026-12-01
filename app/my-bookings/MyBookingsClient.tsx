'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CalendarCheck,
  Compass,
  Loader2,
  LogOut,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  cancelBookingInquiry,
  fetchUserBookings,
  type BookingInquiryResponse,
  type PropertyDetails,
} from '@/lib/tenantApi';
import { getCurrentUser, logout } from '@/lib/authApi';
import { UserProfile } from '@/lib/userApi';
import { confirmAction } from '@/lib/confirmDialog';
import { showToast } from '@/components/Toast';
import NotificationBell from '@/components/NotificationBell';
import InquiryChatDrawer from '@/components/InquiryChatDrawer';
import RoleGuard from '@/components/RoleGuard';
import BookingStatusBadge, { BookingTimeline } from '@/components/BookingStatusBadge';
import { OPEN_INQUIRY_CHAT_EVENT } from '@/lib/communicationApi';
import {
  getInquiryStatusMeta,
  isCancellableInquiryStatus,
  isOpenInquiryStatus,
  normalizeInquiryStatus,
} from '@/lib/bookingStatus';

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=800&q=80';

type StatusFilter = 'ALL' | 'ACTIVE' | 'APPROVED' | 'DECLINED';

function getThumbnail(property?: PropertyDetails | null): string {
  const urls = property?.imageUrls?.length
    ? property.imageUrls
    : (property?.imageUrl || '')
        .split(',')
        .map((url) => url.trim())
        .filter(Boolean);
  return urls[0] || FALLBACK_IMAGE;
}

function getLocation(property?: PropertyDetails | null): string {
  if (!property) return 'Location not provided';
  return (
    property.location ||
    [property.address, property.city].filter(Boolean).join(', ') ||
    'Location not provided'
  );
}

function formatDate(value?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function MyBookingsInner({ initialChatInquiryId }: { initialChatInquiryId: number | null }) {
  const [bookings, setBookings] = useState<BookingInquiryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [chatInquiryId, setChatInquiryId] = useState<number | null>(initialChatInquiryId);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchUserBookings();
      setBookings(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load your bookings and inquiries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    setUser(getCurrentUser());
    const handleUserUpdate = (event: any) => {
      setUser(event.detail || getCurrentUser());
    };
    window.addEventListener('renthome_user_updated', handleUserUpdate);
    return () => window.removeEventListener('renthome_user_updated', handleUserUpdate);
  }, []);

  // Deep link: /my-bookings?chatInquiryId=<id>
  useEffect(() => {
    if (initialChatInquiryId !== null && Number.isFinite(initialChatInquiryId)) {
      setChatInquiryId(initialChatInquiryId);
    }
  }, [initialChatInquiryId]);

  // Notification bell can ask the current page to open a chat in place.
  useEffect(() => {
    const handleOpenChat = (event: Event) => {
      const id = Number((event as CustomEvent<{ inquiryId?: number }>).detail?.inquiryId);
      if (Number.isFinite(id) && id > 0) setChatInquiryId(id);
    };
    window.addEventListener(OPEN_INQUIRY_CHAT_EVENT, handleOpenChat);
    return () => window.removeEventListener(OPEN_INQUIRY_CHAT_EVENT, handleOpenChat);
  }, []);

  const sortedBookings = useMemo(
    () =>
      [...bookings].sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
      ),
    [bookings],
  );

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'ALL') return sortedBookings;
    return sortedBookings.filter((booking) => {
      const status = normalizeInquiryStatus(booking.status);
      if (statusFilter === 'ACTIVE') return isOpenInquiryStatus(status);
      if (statusFilter === 'APPROVED') return status === 'APPROVED';
      return status === 'REJECTED' || status === 'CANCELLED';
    });
  }, [sortedBookings, statusFilter]);

  const activeCount = bookings.filter((booking) => isOpenInquiryStatus(booking.status)).length;
  const approvedCount = bookings.filter(
    (booking) => normalizeInquiryStatus(booking.status) === 'APPROVED',
  ).length;

  const chatBooking = chatInquiryId !== null
    ? bookings.find((booking) => booking.id === chatInquiryId)
    : null;
  const chatTitle = chatBooking
    ? `Chat with ${chatBooking.property?.landlord || chatBooking.propertyName || 'Landlord'}`
    : 'Chat with Landlord';
  const chatSubtitle = chatBooking
    ? `${chatBooking.property?.name || chatBooking.propertyName || 'Property'} · Inquiry #${chatBooking.id}`
    : `Inquiry #${chatInquiryId ?? ''}`;

  const handleCancel = async (booking: BookingInquiryResponse) => {
    const confirmed = await confirmAction({
      title: 'Cancel Inquiry?',
      text: `Withdraw your application for "${booking.property?.name || booking.propertyName || 'this property'}"? This cannot be undone.`,
      confirmText: 'Yes, Cancel Inquiry',
      cancelText: 'Keep Inquiry',
      isDanger: true,
    });
    if (!confirmed) return;

    try {
      setCancellingId(booking.id);
      await cancelBookingInquiry(booking.id);
      showToast('Inquiry cancelled successfully.', 'success');
      await loadBookings();
    } catch (err: any) {
      showToast(err?.message || 'Failed to cancel this inquiry.', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const handleLogout = async () => {
    const confirmed = await confirmAction({
      title: 'Sign Out?',
      text: 'Are you sure you want to log out of your RentHome account?',
      confirmText: 'Yes, Sign Out',
      cancelText: 'Cancel',
      isDanger: true,
    });
    if (confirmed) logout();
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-8 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/properties"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
              title="Back to property discovery"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="flex items-center gap-2">
              <span className="font-display font-extrabold text-lg text-slate-900 tracking-tight">RentHome</span>
              <span className="text-slate-300">/</span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                My Bookings
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell />
            <Link
              href="/my-bookings"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 text-xs font-bold rounded-xl border border-indigo-200 cursor-pointer"
              title="My Bookings & Inquiries"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>My Bookings</span>
            </Link>
            <Link
              href="/profile"
              className="flex items-center gap-2 p-1.5 pr-3 rounded-full hover:bg-slate-100 border border-slate-200/80 transition cursor-pointer"
              title="My Profile & Settings"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                {user?.profileImageUrl || (user?.profileImage && user.profileImage.startsWith('http')) ? (
                  <img
                    src={user.profileImageUrl || user.profileImage}
                    alt={user?.name || 'User'}
                    className="w-full h-full object-cover rounded-full"
                  />
                ) : (
                  user?.name ? user.name[0].toUpperCase() : <User className="w-4 h-4" />
                )}
              </div>
              <span className="hidden sm:block text-xs font-bold text-slate-900">{user?.name || 'Account'}</span>
            </Link>
            <button
              onClick={handleLogout}
              className="p-2 rounded-xl bg-slate-100 hover:bg-red-50 hover:text-red-600 text-slate-600 transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900">
              My Bookings &amp; Inquiries
            </h1>
            <p className="text-sm text-slate-500">
              Track every rental application, tour schedule and landlord reply in one place.
            </p>
          </div>
          <button
            type="button"
            onClick={loadBookings}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 hover:text-indigo-600 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { label: 'Total inquiries', value: bookings.length, icon: <Building2 className="w-4 h-4" />, tone: 'indigo' },
            { label: 'Active / awaiting reply', value: activeCount, icon: <CalendarCheck className="w-4 h-4" />, tone: 'amber' },
            { label: 'Approved', value: approvedCount, icon: <ShieldCheck className="w-4 h-4" />, tone: 'emerald' },
          ].map((card) => (
            <div key={card.label} className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center gap-3 shadow-xs">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  card.tone === 'amber'
                    ? 'bg-amber-50 text-amber-600'
                    : card.tone === 'emerald'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-indigo-50 text-indigo-600'
                }`}
              >
                {card.icon}
              </div>
              <div>
                <div className="text-xl font-extrabold font-display text-slate-900">{card.value}</div>
                <div className="text-[11px] font-semibold text-slate-500">{card.label}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'ALL' as const, label: `All (${bookings.length})` },
            { key: 'ACTIVE' as const, label: `Active (${activeCount})` },
            { key: 'APPROVED' as const, label: `Approved (${approvedCount})` },
            { key: 'DECLINED' as const, label: 'Declined / Cancelled' },
          ].map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={() => setStatusFilter(filter.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                statusFilter === filter.key
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:text-indigo-600'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center gap-3 text-slate-400">
            <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
            <span className="text-sm font-medium">Loading your inquiries...</span>
          </div>
        ) : error ? (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center space-y-2">
            <p className="text-sm font-bold text-rose-800">{error}</p>
            <button
              type="button"
              onClick={loadBookings}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
            >
              Try again
            </button>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-3xl p-12 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
              <CalendarCheck className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold font-display text-slate-900">No inquiries here yet</h2>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              {statusFilter === 'ALL'
                ? 'Browse properties and submit a rental application to track its status here.'
                : 'No inquiries match this filter. Switch to another tab to see the rest.'}
            </p>
            <Link
              href="/properties"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              Browse Properties
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredBookings.map((booking) => {
              const property = booking.property;
              const meta = getInquiryStatusMeta(booking.status);
              const canCancel = isCancellableInquiryStatus(booking.status);

              return (
                <article
                  key={booking.id}
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden"
                >
                  <div className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4">
                    <Link
                      href={`/properties/${property?.id ?? ''}`}
                      className="shrink-0 w-full sm:w-40 h-32 sm:h-28 rounded-xl overflow-hidden bg-slate-100 cursor-pointer"
                      title="View property details"
                    >
                      <img
                        src={getThumbnail(property)}
                        alt={property?.name || 'Property'}
                        className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                      />
                    </Link>

                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            href={`/properties/${property?.id ?? ''}`}
                            className="text-base font-bold font-display text-slate-900 hover:text-indigo-600 transition-colors cursor-pointer"
                          >
                            {property?.name || booking.propertyName || 'Property'}
                          </Link>
                          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                            <Calendar className="w-3 h-3 shrink-0" />
                            {getLocation(property)}
                          </p>
                        </div>
                        <BookingStatusBadge status={booking.status} showMessage />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        <span className="font-bold text-slate-900">
                          ${Number(property?.price || 0).toLocaleString()}
                          <span className="text-slate-400 font-medium"> / month</span>
                        </span>
                        <span className="text-slate-500">Applied {formatDate(booking.createdAt)}</span>
                        <span className="text-slate-500">Inquiry #{booking.id}</span>
                      </div>

                      <BookingTimeline status={booking.status} />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <CalendarCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-slate-500">Scheduled tour slot</div>
                            <div className="font-bold text-slate-800">
                              {booking.preferredVisitSlot || 'Not scheduled yet'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <Calendar className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-slate-500">Preferred move-in</div>
                            <div className="font-bold text-slate-800">
                              {formatDate(booking.preferredMoveInDate)}
                            </div>
                          </div>
                        </div>
                      </div>

                      {booking.remarks && (
                        <div className="flex items-start gap-2 p-2.5 rounded-xl border text-[11px]">
                          <MessageSquare className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${meta.textClass}`} />
                          <div>
                            <div className="font-semibold text-slate-500">Landlord remarks</div>
                            <div className="font-medium text-slate-800">{booking.remarks}</div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 py-3 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setChatInquiryId(booking.id)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Chat with Landlord
                    </button>
                    <Link
                      href={`/properties/${property?.id ?? ''}`}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:border-indigo-300 hover:text-indigo-600 transition cursor-pointer"
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      View Listing
                    </Link>
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => handleCancel(booking)}
                        disabled={cancellingId === booking.id}
                        className="ml-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                      >
                        {cancellingId === booking.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : null}
                        Cancel Inquiry
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {chatInquiryId !== null && (
        <InquiryChatDrawer
          inquiryId={chatInquiryId}
          open
          onClose={() => setChatInquiryId(null)}
          title={chatTitle}
          subtitle={chatSubtitle}
        />
      )}
    </div>
  );
}

export default function MyBookingsClient({
  initialChatInquiryId,
}: {
  initialChatInquiryId: number | null;
}) {
  return (
    <RoleGuard
      allowedRoles={['TENANT']}
      redirectPath="/properties"
      errorMessage="My Bookings is available to tenant accounts only."
    >
      <MyBookingsInner initialChatInquiryId={initialChatInquiryId} />
    </RoleGuard>
  );
}
