/**
 * Landlord & Tenant Lease Management API wrapper.
 *
 * All lease endpoints use only GET / POST and are wrapped by ApiResponse<T>
 * on the backend. apiClient handles token injection, response unwrapping and
 * session-expiration popups centrally.
 */

import { apiClient } from './apiClient';

export type LeaseStatus = 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'TERMINATED';

export interface LeaseAgreement {
  id: number;
  propertyId: number;
  propertyTitle: string;
  propertyAddress?: string;
  tenantId: number;
  tenantName: string;
  tenantEmail: string;
  tenantMobile?: string;
  landlordId: number;
  landlordName: string;
  landlordEmail: string;
  bookingInquiryId?: number | null;
  monthlyRent: number;
  securityDeposit?: number | null;
  startDate: string;
  endDate: string;
  rentDueDay?: number | null;
  nextPaymentDueDate?: string | null;
  leaseDocumentUrl?: string | null;
  status: LeaseStatus;
  notes?: string | null;
  createdAt?: string;
}

export interface CreateLeasePayload {
  propertyId: number;
  tenantId: number;
  bookingInquiryId?: number | null;
  monthlyRent: number;
  securityDeposit?: number | null;
  startDate: string;
  endDate: string;
  rentDueDay?: number | null;
  notes?: string;
  leasePdf?: File | null;
}

/**
 * GET /api/app/landlord/leases
 * Active and past tenants/leases belonging to the authenticated landlord.
 */
export async function fetchLandlordLeases(): Promise<LeaseAgreement[]> {
  return apiClient.get<LeaseAgreement[]>('/app/landlord/leases');
}

/**
 * POST /api/app/landlord/leases/create
 * Creates a lease agreement, optionally uploading the signed PDF document.
 */
export async function createLeaseAgreement(payload: CreateLeasePayload): Promise<LeaseAgreement> {
  const formData = new FormData();
  formData.append('propertyId', String(payload.propertyId));
  formData.append('tenantId', String(payload.tenantId));
  if (payload.bookingInquiryId != null) {
    formData.append('bookingInquiryId', String(payload.bookingInquiryId));
  }
  formData.append('monthlyRent', String(payload.monthlyRent));
  if (payload.securityDeposit != null) {
    formData.append('securityDeposit', String(payload.securityDeposit));
  }
  formData.append('startDate', payload.startDate);
  formData.append('endDate', payload.endDate);
  if (payload.rentDueDay != null) {
    formData.append('rentDueDay', String(payload.rentDueDay));
  }
  if (payload.notes) {
    formData.append('notes', payload.notes);
  }
  if (payload.leasePdf) {
    formData.append('leasePdf', payload.leasePdf);
  }

  return apiClient.post<LeaseAgreement>('/app/landlord/leases/create', formData, true);
}

/**
 * POST /api/app/landlord/leases/{leaseId}/upload-document
 * Uploads or replaces the PDF lease agreement (stored under uploads/leases/).
 */
export async function uploadLeaseDocument(leaseId: number, file: File): Promise<LeaseAgreement> {
  const formData = new FormData();
  formData.append('leasePdf', file);
  return apiClient.post<LeaseAgreement>(`/app/landlord/leases/${leaseId}/upload-document`, formData, true);
}

/**
 * POST /api/app/landlord/leases/{leaseId}/update-status
 * ACTIVE | EXPIRING_SOON | EXPIRED | TERMINATED
 */
export async function updateLeaseStatus(leaseId: number, status: LeaseStatus): Promise<LeaseAgreement> {
  return apiClient.post<LeaseAgreement>(`/app/landlord/leases/${leaseId}/update-status`, { status });
}

/**
 * GET /api/app/tenant/leases
 * Active and past leases for the authenticated tenant, including the PDF link.
 */
export async function fetchTenantLeases(): Promise<LeaseAgreement[]> {
  return apiClient.get<LeaseAgreement[]>('/app/tenant/leases');
}
