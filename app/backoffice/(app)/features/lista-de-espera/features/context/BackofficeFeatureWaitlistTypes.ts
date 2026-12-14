export interface BackofficeWaitlistFeatureSummary {
  id: string
  slug: string
  name: string
  description: string | null
  waitlistEnabled: boolean
  isActive: boolean
  entryCount: number
}

export interface BackofficeWaitlistEntryRecord {
  id: string
  featureId: string
  featureSlug: string
  featureName: string
  profileId: string
  userName: string
  userEmail: string
  contactPhone: string | null
  accountName: string | null
  teamName: string | null
  requesterRole: string
  notes: string | null
  createdAt: string
}

export interface BackofficeWaitlistOverviewData {
  features: BackofficeWaitlistFeatureSummary[]
  selectedFeatureId: string | null
  entries: BackofficeWaitlistEntryRecord[]
}

export type BackofficeWaitlistRoleFilter = "all" | "master" | "manager"
