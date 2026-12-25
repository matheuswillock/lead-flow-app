import { Suspense } from "react";
import { FeatureAccessRepository } from "@/app/api/infra/data/repositories/featureAccess/FeatureAccessRepository";
import { FeatureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService";
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs";
import { PublicLeadFormProvider } from "./features/context/PublicLeadFormContext";
import { PublicLeadFormContainer } from "./features/container/PublicLeadFormContainer";
import Loading from "./loading";

interface PageProps {
  params: Promise<{ supabaseId: string; teamId: string }>;
}

export default async function PublicLeadFormPage({ params }: PageProps) {
  const { supabaseId, teamId } = await params;
  const hasWhatsAppStudioAccess = await new FeatureAccessService(new FeatureAccessRepository())
    .hasTeamFeatureAccess({
      teamId,
      featureSlug: FEATURE_SLUGS.WHATSAPP,
    })
    .catch(() => false);

  return (
    <Suspense fallback={<Loading />}>
      <PublicLeadFormProvider
        teamId={teamId}
        legacySupabaseId={supabaseId}
        hasWhatsAppStudioAccess={hasWhatsAppStudioAccess}
      >
        <PublicLeadFormContainer />
      </PublicLeadFormProvider>
    </Suspense>
  );
}
