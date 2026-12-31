"use client"

import type { ReactNode } from "react"
import { useParams } from "next/navigation"
import { useFeatureAccess } from "@/app/context/FeatureAccessContext"
import { Skeleton } from "@/components/reui/skeleton"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { FeatureWaitlistContainer } from "../container/FeatureWaitlistContainer"
import { FeatureWaitlistProvider } from "../context/FeatureWaitlistContext"

interface DialerFeatureGateProps {
  readonly children: ReactNode
}

export function DialerFeatureGate({ children }: DialerFeatureGateProps) {
  const params = useParams<{ supabaseId: string }>()
  const supabaseId = String(params?.supabaseId ?? "")
  const { hasAccess, isLoading } = useFeatureAccess()

  if (isLoading) {
    return (
      <div className="flex w-full flex-col gap-4 px-6 py-6">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  if (!hasAccess(FEATURE_SLUGS.DIALER)) {
    return (
      <FeatureWaitlistProvider featureSlug={FEATURE_SLUGS.DIALER}>
        <FeatureWaitlistContainer supabaseId={supabaseId} featureName="Discador" />
      </FeatureWaitlistProvider>
    )
  }

  return <>{children}</>
}
