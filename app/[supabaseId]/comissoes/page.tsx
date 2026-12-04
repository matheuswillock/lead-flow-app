"use client";

import { SubscriptionGuard } from "@/components/subscription-guard";
import { useUserContext } from "@/app/context/UserContext";
import { ComissoesProvider } from "./features/context/ComissoesContext";
import { ComissoesContainer } from "./features/container/ComissoesContainer";

export default function ComissoesPage() {
  const { hasActiveSubscription, isLoading, userRole } = useUserContext();

  return (
    <ComissoesProvider>
      <SubscriptionGuard
        hasActiveSubscription={hasActiveSubscription}
        isLoading={isLoading}
        userRole={userRole ?? undefined}
      >
        <ComissoesContainer />
      </SubscriptionGuard>
    </ComissoesProvider>
  );
}
