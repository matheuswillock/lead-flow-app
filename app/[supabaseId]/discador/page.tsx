"use client"

import { useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import { useTeamContext } from "@/app/context/TeamContext"
import { useUserContext } from "@/app/context/UserContext"
import { useFeatureAccess } from "@/app/context/FeatureAccessContext"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { FeatureWaitlistProvider } from "./features/context/FeatureWaitlistContext"
import { FeatureWaitlistContainer } from "./features/container/FeatureWaitlistContainer"
import DiscadorLoading from "./loading"

export default function DiscadorEntryPage() {
  const params = useParams()
  const router = useRouter()
  const supabaseId = String(params?.supabaseId ?? "")
  const { activeRole, isLoading: isLoadingTeams } = useTeamContext()
  const { user, isLoading: isLoadingUser } = useUserContext()
  const { hasAccess, isWaitlist, isLoading: isLoadingFeatures } = useFeatureAccess()

  const canAccess = hasAccess(FEATURE_SLUGS.DIALER)
  const showWaitlist = !canAccess && isWaitlist(FEATURE_SLUGS.DIALER)
  const isReady = !isLoadingTeams && !isLoadingUser && !isLoadingFeatures

  useEffect(() => {
    if (!isReady || !supabaseId || showWaitlist) return
    const isManagerOrMaster =
      Boolean(user?.isMaster) || activeRole === "manager" || activeRole === "backoffice"
    const destination = isManagerOrMaster
      ? `/${supabaseId}/discador/ao-vivo`
      : `/${supabaseId}/discador/operador`
    router.replace(destination)
  }, [activeRole, isReady, router, showWaitlist, supabaseId, user?.isMaster])

  if (!isReady || !showWaitlist) {
    return <DiscadorLoading />
  }

  return (
    <FeatureWaitlistProvider featureSlug={FEATURE_SLUGS.DIALER}>
      <FeatureWaitlistContainer supabaseId={supabaseId} featureName="Discador" />
    </FeatureWaitlistProvider>
  )
}
