"use client"

import { useFeatureWaitlistContext } from "../context/FeatureWaitlistContext"
import { FeatureWaitlistBlockedPanel } from "../components/FeatureWaitlistBlockedPanel"
import { FeatureWaitlistCard } from "../components/FeatureWaitlistCard"

interface FeatureWaitlistContainerProps {
  supabaseId: string
  featureName?: string
}

export function FeatureWaitlistContainer({
  supabaseId,
  featureName,
}: FeatureWaitlistContainerProps) {
  const {
    status,
    isLoading,
    isSubmitting,
    errorMessage,
    canAccess,
    contactPhone,
    contactPhoneCountry,
    notes,
    setContactPhone,
    setContactPhoneCountry,
    setNotes,
    joinWaitlist,
    refresh,
  } = useFeatureWaitlistContext()

  if (!canAccess) {
    return (
      <FeatureWaitlistBlockedPanel
        supabaseId={supabaseId}
        featureName={status?.feature.name ?? featureName ?? "Esta funcionalidade"}
      />
    )
  }

  return (
    <FeatureWaitlistCard
      status={status}
      isLoading={isLoading}
      isSubmitting={isSubmitting}
      errorMessage={errorMessage}
      contactPhone={contactPhone}
      contactPhoneCountry={contactPhoneCountry}
      notes={notes}
      onChangeContactPhone={setContactPhone}
      onChangeContactPhoneCountry={setContactPhoneCountry}
      onChangeNotes={setNotes}
      onSubmit={() => {
        void joinWaitlist()
      }}
      onRetry={() => {
        void refresh()
      }}
    />
  )
}
