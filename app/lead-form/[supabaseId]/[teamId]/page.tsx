import { Suspense } from "react";
import { PublicLeadFormProvider } from "./features/context/PublicLeadFormContext";
import { PublicLeadFormContainer } from "./features/container/PublicLeadFormContainer";
import Loading from "./loading";

interface PageProps {
  params: Promise<{ supabaseId: string; teamId: string }>;
}

export default async function PublicLeadFormPage({ params }: PageProps) {
  const { supabaseId, teamId } = await params;

  return (
    <Suspense fallback={<Loading />}>
      <PublicLeadFormProvider teamId={teamId} legacySupabaseId={supabaseId}>
        <PublicLeadFormContainer />
      </PublicLeadFormProvider>
    </Suspense>
  );
}
