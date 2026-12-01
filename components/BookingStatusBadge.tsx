import {
  getInquiryStatusMeta,
  normalizeInquiryStatus,
} from '@/lib/bookingStatus';

interface BookingStatusBadgeProps {
  status?: string | null;
  /** Show the full user-facing status sentence instead of the short label. */
  showMessage?: boolean;
  className?: string;
}

export default function BookingStatusBadge({
  status,
  showMessage = false,
  className = '',
}: BookingStatusBadgeProps) {
  const meta = getInquiryStatusMeta(status);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${meta.badgeClass} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotClass}`} />
      {showMessage ? meta.message : meta.label}
    </span>
  );
}

const TIMELINE_STEPS = ['Submitted', 'Tour', 'Decision'];

export function BookingTimeline({
  status,
  className = '',
}: {
  status?: string | null;
  className?: string;
}) {
  const meta = getInquiryStatusMeta(status);
  const currentStatus = normalizeInquiryStatus(status);

  return (
    <div className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 ${className}`} aria-label={`Status timeline: ${meta.message}`}>
      {TIMELINE_STEPS.map((label, index) => {
        const stepValue = index + 1;
        const reached = meta.step >= stepValue;
        const rejectedDecision = currentStatus === 'REJECTED' && stepValue === 3;
        const dotColor = rejectedDecision
          ? 'bg-rose-500'
          : reached
          ? meta.dotClass
          : 'bg-slate-200';

        return (
          <div key={label} className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
            <span
              className={`text-[10px] font-semibold ${
                reached || rejectedDecision ? 'text-slate-700' : 'text-slate-400'
              }`}
            >
              {label}
            </span>
            {index < TIMELINE_STEPS.length - 1 && (
              <span
                className={`w-5 h-px ${meta.step > stepValue ? 'bg-slate-400' : 'bg-slate-200'}`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
