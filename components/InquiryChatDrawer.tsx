'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MessageSquare, Send, X } from 'lucide-react';
import { getCurrentUser } from '@/lib/authApi';
import { showToast } from '@/components/Toast';
import {
  COMMUNICATION_UPDATED_EVENT,
  fetchInquiryMessages,
  notifyCommunicationChanged,
  sendInquiryMessage,
  type InquiryMessage,
} from '@/lib/communicationApi';

const POLL_INTERVAL_MS = 10_000;

interface InquiryChatDrawerProps {
  inquiryId: number;
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
}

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

/**
 * Sliding chat drawer for a tenant/landlord booking inquiry conversation.
 * Polls every 10 seconds while open and the tab is active/focused, and
 * refreshes instantly after sending a message.
 */
export default function InquiryChatDrawer({
  inquiryId,
  open,
  onClose,
  title = 'Inquiry Chat',
  subtitle,
}: InquiryChatDrawerProps) {
  const currentUser = getCurrentUser();
  const [messages, setMessages] = useState<InquiryMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(
    async (silent: boolean = true) => {
      if (!open || !inquiryId) return;
      if (!silent) setLoading(true);
      try {
        const data = await fetchInquiryMessages(inquiryId);
        setMessages(Array.isArray(data) ? data : []);
      } catch (err: any) {
        if (!silent) {
          showToast(err?.message || 'Failed to load the conversation.', 'error');
        }
      } finally {
        setLoading(false);
      }
    },
    [inquiryId, open]
  );

  useEffect(() => {
    if (!open || !inquiryId) return;

    setDraft('');
    load(false);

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
  }, [inquiryId, open, load]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, open]);

  const isOwnMessage = (message: InquiryMessage): boolean => {
    if (currentUser?.id != null && message.senderId === currentUser.id) return true;
    if (currentUser?.userType === 'TENANT') return message.senderRole === 'TENANT';
    if (currentUser?.userType === 'LANDLORD') return message.senderRole === 'LANDLORD';
    return false;
  };

  const handleSend = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content) {
      showToast('Type a message before sending.', 'warning');
      return;
    }

    setSending(true);
    try {
      const saved = await sendInquiryMessage(inquiryId, { content });
      setMessages((prev) => [...prev.filter((item) => item.id !== saved.id), saved]);
      setDraft('');
      notifyCommunicationChanged();
    } catch (err: any) {
      showToast(err?.message || 'Failed to send the message.', 'error');
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[120] flex justify-end">
      <div
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative w-full max-w-md h-full bg-white shadow-2xl flex flex-col animate-fade-in">
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 bg-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold font-display text-slate-900 truncate">{title}</h3>
                <p className="text-[11px] text-slate-500 truncate">{subtitle || `Inquiry #${inquiryId}`}</p>
              </div>
            </div>
            <span className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Live · updates every 10s
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close chat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50/70">
          {loading && messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <span className="text-xs font-medium">Loading conversation...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-6">
              <MessageSquare className="w-8 h-8 text-slate-300" />
              <p className="text-xs font-semibold text-slate-700">No messages yet</p>
              <p className="text-[11px] text-slate-400">
                Start the conversation — the other party will be notified instantly.
              </p>
            </div>
          ) : (
            messages.map((message) => {
              const own = isOwnMessage(message);
              return (
                <div key={message.id} className={`flex flex-col ${own ? 'items-end' : 'items-start'}`}>
                  {!own && (
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1 px-1">
                      {message.senderRole === 'TENANT' ? 'Tenant' : 'Landlord'}
                    </span>
                  )}
                  <div
                    className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-sm whitespace-pre-wrap break-words ${
                      own
                        ? 'bg-indigo-600 text-white rounded-br-sm'
                        : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm'
                    }`}
                  >
                    {message.content}
                    <span className={`block text-[10px] mt-1.5 ${own ? 'text-indigo-200' : 'text-slate-400'}`}>
                      {formatTime(message.createdAt)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSend} className="shrink-0 px-4 py-3 border-t border-slate-200 bg-white flex items-end gap-2">
          <input
            type="text"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={2000}
            placeholder="Write a message..."
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 placeholder:text-slate-400"
            aria-label="Message content"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title="Send message"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      </aside>
    </div>
  );
}
