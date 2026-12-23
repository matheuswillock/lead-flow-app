"use client";

import { Suspense } from "react";
import { SubscriptionGuard } from "@/components/subscription-guard";
import { useUserContext } from "@/app/context/UserContext";
import { useTeamContext } from "@/app/context/TeamContext";
import { DeletedLeadsProvider } from "./features/context/DeletedLeadsContext";
import { DeletedLeadsContainer } from "./features/container/DeletedLeadsContainer";

export default function LeadsExcluidosPage() {
  const { hasActiveSubscription, isLoading, userRole } = useUserContext();
  const { activeTeamId } = useTeamContext();

  return (
    <Suspense fallback={null}>
      <DeletedLeadsProvider>
        <SubscriptionGuard
          hasActiveSubscription={hasActiveSubscription}
          isLoading={isLoading}
          userRole={userRole ?? undefined}
        >
          {/* Trocar de time remonta a tela: seleção, painel e diálogos não passam para o time seguinte. */}
          <DeletedLeadsContainer key={activeTeamId ?? "sem-time"} />
        </SubscriptionGuard>
      </DeletedLeadsProvider>
    </Suspense>
  );
}
