'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Building2,
  CalendarCheck,
  CheckCheck,
  FileText,
  Loader2,
  MessageSquare,
  X,
} from 'lucide-react';
import { getAuthToken } from '@/lib/apiClient';
import { getCurrentUser } from '@/lib/authApi';
import { showToast } from '@/components/Toast';
import {
  COMMUNICATION_UPDATED_EVENT,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notifyCommunicationChanged,
  requestOpenInquiryChat,
  type AppNotification,
  type NotificationSummary,
} from '@/lib/communicationApi';

const POLL_INTERVAL_MS = 15_000;
const EMPTY_SUMMARY: NotificationSummary = { notifications: [], unreadCount: 0 };

function isTabActive(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.visibilityState !== 'visible') return false;
  return typeof document.hasFocus !== 'function' || document.hasFocus();
}

function formatTime(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function iconForType(type: AppNotification['type']): React.ReactNode {
  switch (type) {
    case 'BOOKING_UPDATE':
      return <CalendarCheck className="w-4 h-4" />;
    case 'NEW_INQUIRY':
      return <FileText className="w-4 h-4" />;
    case 'CHAT_MESSAGE':
      return <MessageSquare className="w-4 h-4" />;
    case 'PROPERTY_UPDATE':
      return <Building2 className="w-4 h-4" />;
    default:
      return <Bell className="w-4 h-4" />;
  }
}

function isInquiryNotification(type: AppNotification['type']): boolean {
  return type === 'CHAT_MESSAGE' || type === 'BOOKING_UPDATE' || type === 'NEW_INQUIRY';
}

/**
 * Reusable notification bell with an unread badge and dropdown popover.
 * Polls every 15 seconds while the tab is active/focused and refreshes
 * instantly after user actions or the renthome_communication_changed event.
 */
export default function NotificationBell() {
  const [summary, setSummary] = useState<NotificationSummary>(EMPTY_SUMMARY);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  const load = useCallback(async (silent: boolean = true) => {
    if (!getAuthToken()) {
      setSummary(EMPTY_SUMMARY);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const data = await fetchNotifications();
      setSummary({
        notifications: Array.isArray(data?.notifications) ? data.notifications : [],
        unreadCount: Number(data?.unreadCount ?? 0),
      });
    } catch (err: any) {
      if (!silent) {
        showToast(err?.message || 'Failed to load notifications.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = window.setInterval(() => {
      if (isTabActive()) load(true);
    }, POLL_INTERVAL_MS);

    const refresh = () => {
      if (isTabActive()) load(true);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') load(true);
    };

    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener(COMMUNICATION_UPDATED_EVENT, refresh);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener(COMMUNICATION_UPDATED_EVENT, refresh);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleMarkAll = async () => {
    if (busy || summary.unreadCount === 0) return;
    setBusy(true);
    try {
      await markAllNotificationsRead();
      setSummary((prev) => ({
        notifications: prev.notifications.map((notification) => ({ ...notification, isRead: true })),
        unreadCount: 0,
      }));
      showToast('All notifications marked as read.', 'success');
      notifyCommunicationChanged();
    } catch (err: any) {
      showToast(err?.message || 'Failed to mark notifications as read.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const routeFromNotification = (notification: AppNotification) => {
    const referenceId = notification.referenceId;
    if (
      !isInquiryNotification(notification.type) ||
      !referenceId ||
      !Number.isFinite(Number(referenceId))
    ) {
      return;
    }

    const inquiryId = Number(referenceId);
    const userType = getCurrentUser()?.userType;
    const targetPath =
      userType === 'TENANT'
        ? '/my-bookings'
        : userType === 'LANDLORD'
        ? '/landlord/dashboard'
        : null;

    if (!targetPath) return;

    setOpen(false);

    // Already on a page that can host the drawer — open it in place.
    if (pathname === targetPath || pathname === '/profile') {
      requestOpenInquiryChat(inquiryId);
      return;
    }

    router.push(`${targetPath}?chatInquiryId=${inquiryId}`);
  };

  const handleNotificationClick = async (notification: AppNotification) => {
    setBusy(true);
    try {
      if (!notification.isRead) {
        await markNotificationRead(notification.id);
        setSummary((prev) => ({
          notifications: prev.notifications.map((item) =>
            item.id === notification.id ? { ...item, isRead: true } : item
          ),
          unreadCount: Math.max(0, prev.unreadCount - 1),
        }));
        showToast('Notification marked as read.', 'success');
        notifyCommunicationChanged();
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to mark notification as read.', 'error');
    } finally {
      setBusy(false);
    }

    routeFromNotification(notification);
  };

  const unreadLabel = summary.unreadCount > 9 ? '9+' : String(summary.unreadCount);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) load(true);
        }}
        className="relative p-2 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 border border-slate-200/70 transition-colors cursor-pointer"
        title="Notifications"
        aria-label={`Notifications${summary.unreadCount > 0 ? `, ${summary.unreadCount} unread` : ''}`}
      >
        <Bell className="w-4 h-4" />
        {summary.unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center border-2 border-white shadow-sm">
            {unreadLabel}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-[min(22rem,calc(100vw-2rem))] bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden animate-fade-in">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-indigo-600" />
              <span className="text-sm font-bold font-display text-slate-900">Notifications</span>
              {summary.unreadCount > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                  {summary.unreadCount} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleMarkAll}
                disabled={busy || summary.unreadCount === 0}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                title="Mark all as read"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCheck className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">Mark all read</span>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="Close notifications"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-h-[22rem] overflow-y-auto">
            {loading && summary.notifications.length === 0 ? (
              <div className="py-10 flex flex-col items-center gap-2 text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                <span className="text-xs font-medium">Loading notifications...</span>
              </div>
            ) : summary.notifications.length === 0 ? (
              <div className="py-10 px-6 text-center space-y-1.5">
                <Bell className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-xs font-semibold text-slate-700">You&apos;re all caught up</p>
                <p className="text-[11px] text-slate-400">Booking, lease and chat updates will appear here.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.notifications.map((notification) => (
                  <button
                    key={notification.id}
                    type="button"
                    disabled={busy}
                    onClick={() => handleNotificationClick(notification)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer disabled:opacity-70 ${
                      notification.isRead ? 'bg-white hover:bg-slate-50' : 'bg-indigo-50/50 hover:bg-indigo-50'
                    }`}
                  >
                    <span
                      className={`shrink-0 w-8 h-8 rounded-xl flex items-center justify-center ${
                        notification.type === 'CHAT_MESSAGE'
                          ? 'bg-emerald-50 text-emerald-600'
                          : notification.type === 'LEASE_UPDATE'
                          ? 'bg-amber-50 text-amber-600'
                          : 'bg-indigo-50 text-indigo-600'
                      }`}
                    >
                      {iconForType(notification.type)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className={`text-xs font-bold leading-tight ${notification.isRead ? 'text-slate-700' : 'text-slate-900'}`}>
                          {notification.title}
                        </span>
                        {!notification.isRead && (
                          <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0 mt-1" title="Unread" />
                        )}
                      </span>
                      <span className="block text-[11px] text-slate-600 leading-relaxed mt-1">
                        {notification.message}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-1.5">
                        {formatTime(notification.createdAt)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span className="text-[10px] font-medium text-slate-500">Updates automatically every 15 seconds</span>
          </div>
        </div>
      )}
    </div>
  );
}
