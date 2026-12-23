'use client';

import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { DashboardProvider } from "./features/context/DashboardContext";
import { useDashboardContext } from "./features/context/DashboardContext";
import { DashboardSkeleton } from "./features/container/components/DashboardSkeleton";
import { SectionCardsWithContext } from "./features/container/section-cards-with-context";
import { UpcomingMeetings } from "./features/container/upcoming-meetings";
import { Skeleton } from "@/components/reui/skeleton";
import { Button } from "@/components/reui/button";

// Carrega o gráfico (recharts, bundle pesado) fora do bundle inicial do dashboard.
const ChartAreaInteractive = dynamic(
  () =>
    import("./features/container/chart-area-interactive").then(
      (mod) => mod.ChartAreaInteractive
    ),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[350px] w-full" />,
  }
);
import { DashboardTeamScopeToggle } from "./features/components/DashboardTeamScopeToggle";
import { SubscriptionGuard } from "@/components/subscription-guard";
import { useUserContext } from "@/app/context/UserContext";

function DashboardContent() {
  const { isLoading, error, metrics, canUseAllTeamsScope } = useDashboardContext();
  const { hasActiveSubscription, userRole } = useUserContext();
  const params = useParams();
  const supabaseId = params.supabaseId as string;

  // Se está carregando e não tem dados ainda, mostra skeleton completo
  if (isLoading && !metrics) {
    return <DashboardSkeleton />;
  }

  // Se há erro global
  if (error && !metrics) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center space-y-4">
            <div className="text-destructive text-lg font-medium">
              Erro ao carregar dashboard
            </div>
            <div className="text-muted-foreground">
              {error}
            </div>
            <Button
              type="button"
              onClick={() => window.location.reload()}
            >
              Tentar novamente
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Renderiza o dashboard com guard de assinatura
  const dashboardContent = (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex flex-col gap-3 px-4 sm:flex-row sm:items-center sm:justify-between lg:px-6">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {canUseAllTeamsScope
              ? "Visualize as métricas do time selecionado ou de toda a conta."
              : "Visualize as métricas do time selecionado."}
          </p>
        </div>
        <DashboardTeamScopeToggle />
      </div>

      {/* Seção de Cards com Métricas */}
      <SectionCardsWithContext />

      {/* Gráfico Interativo */}
      <div className="px-4 lg:px-6">
        <ChartAreaInteractive />
      </div>

      {/* Próximas Reuniões */}
      <div className="px-4 lg:px-6">
        <UpcomingMeetings supabaseId={supabaseId} />
      </div>
    </div>
  );
  
  return (
    <SubscriptionGuard hasActiveSubscription={hasActiveSubscription} userRole={userRole ?? undefined}>
      {dashboardContent}
    </SubscriptionGuard>
  );
}

export default function Dashboard() {
  return (
    <DashboardProvider initialFilters={{ period: '30d' }}>
      <DashboardContent />
    </DashboardProvider>
  );
}
