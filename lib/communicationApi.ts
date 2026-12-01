/**
 * Communication API wrapper — in-app notifications and booking inquiry chat.
 *
 * Strict Architectural Rules:
 * - Uses ONLY GET and POST via apiClient (no PUT, PATCH, DELETE).
 * - Backend responses are wrapped in ApiResponse<T>; apiClient unwraps `.data`.
 * - Designed for smart polling (15s notifications, 10s open chat) plus instant
 *   refresh after user actions — no WebSocket or message broker required.
 */

import { apiClient } from './apiClient';

export type NotificationType =
  | 'BOOKING_UPDATE'
  | 'NEW_INQUIRY'
  | 'LEASE_UPDATE'
  | 'CHAT_MESSAGE'
  | 'PROPERTY_UPDATE';

export interface AppNotification {
  id: number;
  title: string;
  message: string;
  type: NotificationType;
  referenceId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationSummary {
  notifications: AppNotification[];
  unreadCount: number;
}

export interface InquiryMessage {
  id: number;
  bookingInquiryId: number;
  senderId: number;
  senderRole: 'TENANT' | 'LANDLORD';
  content: string;
  createdAt: string;
}

export interface SendMessagePayload {
  content: string;
}

/** GET /api/app/notifications — list + unread count for the authenticated user. */
export function fetchNotifications(): Promise<NotificationSummary> {
  return apiClient.get<NotificationSummary>('/app/notifications');
}

/** POST /api/app/notifications/{id}/read */
export function markNotificationRead(id: number): Promise<null> {
  return apiClient.post<null>(`/app/notifications/${id}/read`);
}

/** POST /api/app/notifications/read-all */
export function markAllNotificationsRead(): Promise<null> {
  return apiClient.post<null>('/app/notifications/read-all');
}

/** GET /api/app/inquiries/{inquiryId}/messages */
export function fetchInquiryMessages(inquiryId: number): Promise<InquiryMessage[]> {
  return apiClient.get<InquiryMessage[]>(`/app/inquiries/${inquiryId}/messages`);
}

/** POST /api/app/inquiries/{inquiryId}/messages with { content } */
export function sendInquiryMessage(
  inquiryId: number,
  payload: SendMessagePayload
): Promise<InquiryMessage> {
  return apiClient.post<InquiryMessage>(`/app/inquiries/${inquiryId}/messages`, payload);
}

export const COMMUNICATION_UPDATED_EVENT = 'renthome_communication_changed';

/** Emitted when a notification should open an inquiry chat on the current page. */
export const OPEN_INQUIRY_CHAT_EVENT = 'renthome_open_inquiry_chat';

export function notifyCommunicationChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(COMMUNICATION_UPDATED_EVENT));
  }
}

/** Ask the current page to open InquiryChatDrawer for an inquiry. */
export function requestOpenInquiryChat(inquiryId: number): void {
  if (typeof window !== 'undefined' && Number.isFinite(inquiryId) && inquiryId > 0) {
    window.dispatchEvent(
      new CustomEvent(OPEN_INQUIRY_CHAT_EVENT, { detail: { inquiryId } }),
    );
  }
}
