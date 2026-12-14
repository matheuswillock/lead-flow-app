export type BackofficeUnifiedEmailSource = "dispatch" | "campaign_log"

export interface BackofficeUnifiedEmailEventItem {
  id: string
  type: string
  occurredAt: Date
  metadata: Record<string, unknown> | null
}

export interface BackofficeUnifiedEmailLogItem {
  id: string
  source: BackofficeUnifiedEmailSource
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
  sentAt: Date | null
  deliveredAt: Date | null
  openedAt: Date | null
  clickedAt: Date | null
  bouncedAt: Date | null
  complainedAt: Date | null
  createdAt: Date
  events: BackofficeUnifiedEmailEventItem[]
}

export interface BackofficeEmailLogProfileRef {
  id: string
  fullName: string | null
  email: string
  googleEmail: string | null
}

export interface BackofficeUnifiedEmailLogFilters {
  query?: string
  statuses?: string[]
  providers?: string[]
  categories?: string[]
  memberProfileId?: string
  dateFrom?: Date
  dateTo?: Date
}

export interface BackofficeUnifiedEmailLogListResult {
  items: BackofficeUnifiedEmailLogItem[]
  totalItems: number
}

export interface BackofficeEmailDispatchPreviewRecord {
  id: string
  source: BackofficeUnifiedEmailSource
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
  sentAt: Date | null
  deliveredAt: Date | null
  openedAt: Date | null
  clickedAt: Date | null
  bouncedAt: Date | null
  complainedAt: Date | null
  createdAt: Date
  events: BackofficeUnifiedEmailEventItem[]
}

export interface IBackofficeEmailDispatchLogsRepository {
  findProfileById(profileId: string): Promise<BackofficeEmailLogProfileRef | null>
  findClientAccountProfiles(masterId: string): Promise<BackofficeEmailLogProfileRef[]>
  listUnifiedLogs(input: {
    profiles: BackofficeEmailLogProfileRef[]
    filters: BackofficeUnifiedEmailLogFilters
    page: number
    pageSize: number
  }): Promise<BackofficeUnifiedEmailLogListResult>
  findPreviewBySource(
    source: BackofficeUnifiedEmailSource,
    id: string
  ): Promise<BackofficeEmailDispatchPreviewRecord | null>
}
