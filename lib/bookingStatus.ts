/**
 * Shared booking-inquiry status metadata for Tenant and Landlord screens.
 * Keeps badge colors, wording and timeline progress consistent everywhere.
 */

export type InquiryStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'VISIT_SCHEDULED'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export interface InquiryStatusMeta {
  label: string;
  message: string;
  badgeClass: string;
  dotClass: string;
  textClass: string;
  /** How far the inquiry has progressed: 1 = submitted, 2 = tour, 3 = decision. */
  step: number;
}

export const BOOKING_STATUS_META: Record<InquiryStatus, InquiryStatusMeta> = {
  SUBMITTED: {
    label: 'Submitted',
    message: 'Application Submitted — Awaiting Landlord',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-600',
    step: 1,
  },
  UNDER_REVIEW: {
    label: 'Under Review',
    message: 'Application Submitted — Under Landlord Review',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-600',
    step: 1,
  },
  VISIT_SCHEDULED: {
    label: 'Tour Scheduled',
    message: 'Tour Scheduled',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    dotClass: 'bg-blue-500',
    textClass: 'text-blue-600',
    step: 2,
  },
  APPROVED: {
    label: 'Approved',
    message: 'Approved by Landlord',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-600',
    step: 3,
  },
  REJECTED: {
    label: 'Declined',
    message: 'Declined',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-600',
    step: 3,
  },
  CANCELLED: {
    label: 'Cancelled',
    message: 'You cancelled this inquiry',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-500',
    step: 0,
  },
};

export function normalizeInquiryStatus(status?: string | null): InquiryStatus {
  const normalized = (status || '').toUpperCase();
  return normalized in BOOKING_STATUS_META ? (normalized as InquiryStatus) : 'SUBMITTED';
}

export function getInquiryStatusMeta(status?: string | null): InquiryStatusMeta {
  return BOOKING_STATUS_META[normalizeInquiryStatus(status)];
}

/** Statuses where the tenant may still message the landlord or cancel the inquiry. */
export function isOpenInquiryStatus(status?: string | null): boolean {
  return ['SUBMITTED', 'UNDER_REVIEW', 'VISIT_SCHEDULED', 'APPROVED'].includes(
    normalizeInquiryStatus(status),
  );
}

/** Statuses eligible for tenant self-cancellation. */
export function isCancellableInquiryStatus(status?: string | null): boolean {
  return ['SUBMITTED', 'UNDER_REVIEW', 'VISIT_SCHEDULED'].includes(
    normalizeInquiryStatus(status),
  );
}
