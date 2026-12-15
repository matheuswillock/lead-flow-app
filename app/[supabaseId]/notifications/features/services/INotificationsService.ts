import type {
  MarkAllAsReadOptions,
  NotificationsListResponse,
} from "../context/NotificationsTypes";

export type NotificationRequestContext = {
  supabaseId: string;
  teamId: string;
};

export type ListNotificationsParams = NotificationRequestContext & {
  limit?: number;
  offset?: number;
};

export interface INotificationsService {
  list(params: ListNotificationsParams): Promise<NotificationsListResponse>;
  unreadCount(context: NotificationRequestContext): Promise<number>;
  markAllAsRead(context: NotificationRequestContext, options?: MarkAllAsReadOptions): Promise<number>;
  markSelectedAsRead(context: NotificationRequestContext, notificationIds: string[]): Promise<number>;
  deleteNotifications(context: NotificationRequestContext, notificationIds: string[]): Promise<number>;
}
