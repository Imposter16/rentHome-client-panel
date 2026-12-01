'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import MyBookingsClient from './MyBookingsClient';

function parseChatInquiryId(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isFinite(id) && id > 0 ? id : null;
}

function MyBookingsPageContent() {
  const searchParams = useSearchParams();
  const chatInquiryId = parseChatInquiryId(searchParams.get('chatInquiryId'));
  return <MyBookingsClient initialChatInquiryId={chatInquiryId} />;
}

export default function MyBookingsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
            <p className="text-slate-500 font-medium text-sm">Loading your bookings...</p>
          </div>
        </div>
      }
    >
      <MyBookingsPageContent />
    </Suspense>
  );
}
