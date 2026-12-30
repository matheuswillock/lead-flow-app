"use client"

import { useUserContext } from "@/app/context/UserContext"
import { SubscriptionGuard } from "@/components/subscription-guard"
import { TeamDirectoryContainer } from "./features/container/TeamDirectoryContainer"
import { TeamDirectoryProvider } from "./features/context/TeamDirectoryContext"

export default function TeamDirectoryPage() {
  const { hasActiveSubscription, isLoading, userRole } = useUserContext()
  return (
    <SubscriptionGuard
      hasActiveSubscription={hasActiveSubscription}
      isLoading={isLoading}
      userRole={userRole ?? undefined}
    >
      <TeamDirectoryProvider>
        <TeamDirectoryContainer />
      </TeamDirectoryProvider>
    </SubscriptionGuard>
  )
}
