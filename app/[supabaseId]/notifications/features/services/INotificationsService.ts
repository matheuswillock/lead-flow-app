import type {
  MarkAllAsReadOptions,
  NotificationsListResponse,
} from "../context/NotificationsTypes";
import type { NotificationListFilter } from "@/lib/notifications/notification-list-filter";

export type NotificationRequestContext = {
  supabaseId: string;
  teamId: string;
};

export type ListNotificationsParams = NotificationRequestContext & {
  limit?: number;
  offset?: number;
  filter?: NotificationListFilter;
};

export interface INotificationsService {
  list(params: ListNotificationsParams): Promise<NotificationsListResponse>;
  unreadCount(context: NotificationRequestContext): Promise<number>;
  markAllAsRead(context: NotificationRequestContext, options?: MarkAllAsReadOptions): Promise<number>;
  setSelectedReadState(
    context: NotificationRequestContext,
    notificationIds: string[],
    isRead: boolean,
  ): Promise<number>;
  deleteNotifications(context: NotificationRequestContext, notificationIds: string[]): Promise<number>;
}
