export type BackofficeEmailDispatchSource = "dispatch" | "campaign_log"

export type BackofficeEmailDispatchStatusFilter =
  | "queued"
  | "sent"
  | "delivered"
  | "opened"
  | "clicked"
  | "bounced"
  | "complained"
  | "failed"
  | "delivery_delayed"
  | "suppressed"

export type BackofficeEmailDispatchProviderFilter = "resend" | "google_calendar"

export type BackofficeEmailDispatchCategoryFilter =
  | "access_invite"
  | "access_reset"
  | "invoice_notification"
  | "adhesion_invite"
  | "schedule_invite"
  | "welcome"
  | "operator_invite"
  | "meeting_invite"
  | "subscription_notification"
  | "delinquency_reminder"
  | "adhesion_notification"
  | "account_deletion"
  | "lead_notification"
  | "campaign"
  | "other"

export interface BackofficeEmailDispatchEventItem {
  id: string
  type: string
  occurredAt: string
  metadata?: Record<string, unknown> | null
}

export interface BackofficeEmailDispatchItem {
  id: string
  source: BackofficeEmailDispatchSource
  profileId: string | null
  profileName: string | null
  recipientEmail: string
  recipientKind: string
  provider: string
  category: string
  subject: string
  status: string
  errorMessage: string | null
  campaignName: string | null
  templateName: string | null
  hasPreview: boolean
  resendEmailId: string | null
  sentAt: string | null
  deliveredAt: string | null
  openedAt: string | null
  clickedAt: string | null
  bouncedAt: string | null
  complainedAt: string | null
  createdAt: string
  events: BackofficeEmailDispatchEventItem[]
}

export interface BackofficeEmailDispatchMemberOption {
  id: string
  fullName: string | null
  email: string
}

export interface BackofficeEmailDispatchFilters {
  query: string
  statuses: BackofficeEmailDispatchStatusFilter[]
  providers: BackofficeEmailDispatchProviderFilter[]
  categories: BackofficeEmailDispatchCategoryFilter[]
  memberProfileId: string | null
  dateFrom: string | null
  dateTo: string | null
}

export const DEFAULT_BACKOFFICE_EMAIL_DISPATCH_FILTERS: BackofficeEmailDispatchFilters = {
  query: "",
  statuses: [],
  providers: [],
  categories: [],
  memberProfileId: null,
  dateFrom: null,
  dateTo: null,
}

export interface BackofficeEmailPagination {
  page: number
  pageSize: number
  totalItems: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export interface BackofficeEmailDispatchListResponse {
  items: BackofficeEmailDispatchItem[]
  members?: BackofficeEmailDispatchMemberOption[]
  pagination: BackofficeEmailPagination
}

export interface BackofficeEmailDispatchPreview {
  id: string
  source: BackofficeEmailDispatchSource
  recipientEmail: string
  recipientKind: string
  provider: string
  category: string
  subject: string
  htmlContent: string | null
  textContent: string | null
  templateName: string | null
  campaignName: string | null
  status: string
  errorMessage: string | null
  resendEmailId: string | null
  fallbackFromResend: boolean
  sentAt: string | null
  deliveredAt: string | null
  openedAt: string | null
  clickedAt: string | null
  bouncedAt: string | null
  complainedAt: string | null
  createdAt: string
  events: BackofficeEmailDispatchEventItem[]
}
