export interface WaitlistFeatureRecord {
  id: string
  slug: string
  name: string
  description: string | null
  waitlistEnabled: boolean
  isActive: boolean
}

export interface FeatureWaitlistEntryRecord {
  id: string
  featureId: string
  profileId: string
  teamId: string | null
  teamName: string | null
  accountName: string | null
  requesterRole: string
  contactPhone: string | null
  notes: string | null
  createdAt: Date
  updatedAt: Date
}

export interface WaitlistRequesterProfileContext {
  profileId: string
  fullName: string | null
  email: string
  phone: string | null
  teamName: string | null
  accountName: string | null
}

export interface UpsertFeatureWaitlistEntryInput {
  featureId: string
  profileId: string
  teamId: string | null
  teamName: string | null
  accountName: string | null
  requesterRole: "master" | "manager"
  contactPhone: string | null
  notes: string | null
}

export interface IFeatureWaitlistRepository {
  findFeatureBySlug(slug: string): Promise<WaitlistFeatureRecord | null>
  findEntryByFeatureAndProfile(
    featureId: string,
    profileId: string
  ): Promise<FeatureWaitlistEntryRecord | null>
  findRequesterContext(
    profileId: string,
    teamId: string
  ): Promise<WaitlistRequesterProfileContext | null>
  upsertEntry(
    input: UpsertFeatureWaitlistEntryInput
  ): Promise<{ entry: FeatureWaitlistEntryRecord; created: boolean }>
}
