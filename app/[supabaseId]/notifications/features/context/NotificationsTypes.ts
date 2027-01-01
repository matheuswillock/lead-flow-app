import type { NotificationListFilter } from "@/lib/notifications/notification-list-filter";

export type NotificationTypeValue =
  | "ACTIVITY_MENTION"
  | "ACTIVITY_REACTION"
  | "TEAM_MEMBER_ADDED"
  | "TEAM_MEMBER_REMOVED"
  | "LEAD_SCHEDULE_CREATED"
  | "LEAD_PROPOSAL_PENDING"
  | "LEAD_TRANSFER_ACTIVATED"
  | "LEAD_TRANSFER_SCHEDULE_FAILED"
  | "MEETING_REMINDER"
  | "MEETING_FOLLOW_UP_DIGEST"
  | "BETHANIA_AUTH_CODE"
  | "GOOGLE_CONNECTION_BROKEN"
  | "EMAIL_IMPORT_COMPLETED"
  | "EMAIL_CAMPAIGN_DISPATCH_FAILED"
  | "EMAIL_SENDING_HEALTH_CHANGED"
  | "AUTOMATION_RULE"
  | "WEBHOOK_AUTO_PAUSED"
  | "STUDIO_DOMAIN_DNS_ACTION_REQUIRED"
  | "STUDIO_DOMAIN_DNS_RECOVERED"
  | "LEAD_NEEDS_RESCHEDULE"
  | "LEAD_ORPHANED"
  | "LEAD_DELETION_BURST"
  | "TEAM_EXPORT_READY"
  | "TEAM_EXPORT_FAILED";

export type NotificationMetadata = {
  event?: "GOOGLE_CONNECTED" | "GOOGLE_DISCONNECTED" | "TASK_ASSIGNED" | "TASK_COMPLETED" | string;
  googleEmail?: string | null;
  previousGoogleEmail?: string | null;
  leadId?: string;
  leadCode?: string | null;
  leadName?: string;
  activityId?: string;
  emoji?: string;
  preview?: string;
  meetingDate?: string;
  isReschedule?: boolean;
  teamId?: string;
  teamName?: string;
  leadEmail?: string | null;
  leadPhone?: string | null;
  sdrName?: string | null;
  closerName?: string | null;
  notes?: string | null;
  previousStatus?: string;
  nextStatus?: string;
  scheduleShareUrl?: string | null;
  meetingLink?: string | null;
  errorMessage?: string;
  leadCount?: number;
  role?: "closer" | "master";
  filter?: string;
  hostname?: string;
  status?: string;
  misconfigured?: boolean;
  recommendedCNAME?: string | null;
  reasonCode?: string;
  lastCheckedAt?: string;
  href?: string;
};

export type MarkAllAsReadOptions = {
  keepalive?: boolean;
};

export type NotificationActor = {
  id: string;
  fullName: string | null;
  email: string;
  profileIconUrl: string | null;
};

export type NotificationItem = {
  id: string;
  recipientProfileId: string;
  actorProfileId: string | null;
  teamId: string;
  type: NotificationTypeValue;
  message: string;
  metadata: NotificationMetadata | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
  actor?: NotificationActor | null;
};

export type NotificationsListResponse = {
  notifications: NotificationItem[];
  total: number;
  limit: number;
  offset: number;
};

export type NotificationsContextState = {
  notifications: NotificationItem[];
  unreadCount: number;
  total: number;
  isLoadingList: boolean;
  isLoadingUnread: boolean;
  error: string | null;
  realtimeRevision: number;
  loadNotifications: (params?: { limit?: number; offset?: number; force?: boolean }) => Promise<void>;
  listNotificationsPage: (params: {
    limit: number;
    offset: number;
    filter: NotificationListFilter;
  }) => Promise<NotificationsListResponse>;
  refreshUnreadCount: () => Promise<void>;
  markAllAsRead: (options?: MarkAllAsReadOptions) => Promise<void>;
  setSelectedReadState: (notificationIds: string[], isRead: boolean) => Promise<number>;
  deleteNotifications: (notificationIds: string[]) => Promise<number>;
};
