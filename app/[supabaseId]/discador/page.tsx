import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { FeatureWaitlistProvider } from "./features/context/FeatureWaitlistContext"
import { FeatureWaitlistContainer } from "./features/container/FeatureWaitlistContainer"

interface DiscadorPageProps {
  params: Promise<{
    supabaseId: string
  }>
}

export default async function DiscadorPage({ params }: DiscadorPageProps) {
  const { supabaseId } = await params

  return (
    <FeatureWaitlistProvider featureSlug={FEATURE_SLUGS.DIALER}>
      <FeatureWaitlistContainer supabaseId={supabaseId} featureName="Discador" />
    </FeatureWaitlistProvider>
  )
}
