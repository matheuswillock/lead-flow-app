export interface BackofficeWaitlistFeatureItem {
  id: string
  slug: string
  name: string
  description: string | null
  waitlistEnabled: boolean
  isActive: boolean
  entryCount: number
}

export interface BackofficeWaitlistEntryItem {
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
  createdAt: Date
}

export interface IBackofficeFeatureWaitlistRepository {
  listFeaturesWithWaitlistCounts(): Promise<BackofficeWaitlistFeatureItem[]>
  listEntries(params?: { featureId?: string | null }): Promise<BackofficeWaitlistEntryItem[]>
  findEntryById(id: string): Promise<{ id: string } | null>
  deleteEntry(id: string): Promise<void>
}
