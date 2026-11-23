import Swal from 'sweetalert2';

export interface ConfirmActionOptions {
  title: string;
  text: string;
  confirmText?: string;
  cancelText?: string;
  icon?: 'warning' | 'question' | 'error' | 'info';
  isDanger?: boolean;
}

/**
 * Reusable confirmation modal helper matching RentHome PropTech UI design language
 * Midnight Navy (#0f172a) / Slate-Indigo (#4f46e5) for standard confirmations,
 * Crimson (#dc2626) for destructive/irreversible actions.
 * ReverseButtons: true ensures Cancel is on the left and Confirm is on the right.
 */
export async function confirmAction(options: ConfirmActionOptions): Promise<boolean> {
  const isDanger = options.isDanger ?? false;

  const result = await Swal.fire({
    title: options.title,
    text: options.text,
    icon: options.icon ?? (isDanger ? 'warning' : 'question'),
    showCancelButton: true,
    confirmButtonText: options.confirmText ?? (isDanger ? 'Confirm' : 'Continue'),
    cancelButtonText: options.cancelText ?? 'Cancel',
    confirmButtonColor: isDanger ? '#dc2626' : '#4f46e5',
    cancelButtonColor: '#64748b',
    reverseButtons: true,
    focusCancel: isDanger,
    customClass: {
      popup: 'rounded-2xl shadow-2xl border border-slate-100 font-sans',
      title: 'text-slate-900 font-bold text-lg',
      htmlContainer: 'text-slate-600 text-sm',
      confirmButton: 'rounded-xl px-4 py-2 font-semibold text-sm shadow-sm cursor-pointer',
      cancelButton: 'rounded-xl px-4 py-2 font-semibold text-sm shadow-sm cursor-pointer',
    },
  });

  return result.isConfirmed;
}
