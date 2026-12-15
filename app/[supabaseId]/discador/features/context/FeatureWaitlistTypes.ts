import type { CountryCode } from "libphonenumber-js/min"

export interface WaitlistFeatureInfo {
  id: string
  slug: string
  name: string
  description: string | null
}

export interface WaitlistRequesterInfo {
  name: string
  email: string
  phone: string
  teamName: string
  accountName: string
  role: "master" | "manager"
}

export interface WaitlistEntryInfo {
  id: string
  contactPhone: string
  notes: string
  createdAt: string
  updatedAt: string
}

export interface FeatureWaitlistStatusData {
  feature: WaitlistFeatureInfo
  requester: WaitlistRequesterInfo
  isJoined: boolean
  entry: WaitlistEntryInfo | null
}

export interface FeatureWaitlistJoinPayload {
  featureSlug: string
  contactPhone?: string | null
  notes?: string | null
}

export interface FeatureWaitlistJoinResult {
  created: boolean
  isJoined: boolean
  entry: WaitlistEntryInfo
}

export interface FeatureWaitlistContextValue {
  featureSlug: string
  status: FeatureWaitlistStatusData | null
  isLoading: boolean
  isSubmitting: boolean
  errorMessage: string | null
  canAccess: boolean
  contactPhone: string
  contactPhoneCountry: CountryCode
  notes: string
  setContactPhone: (value: string) => void
  setContactPhoneCountry: (country: CountryCode) => void
  setNotes: (value: string) => void
  joinWaitlist: () => Promise<boolean>
  refresh: () => Promise<void>
}
