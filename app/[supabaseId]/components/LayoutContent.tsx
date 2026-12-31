"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useUserContext } from "@/app/context/UserContext";
import { useTeamContext } from "@/app/context/TeamContext";
import { useFeatureAccess } from "@/app/context/FeatureAccessContext";
import { useOperationalAccess } from "@/app/context/OperationalAccessContext";
import { GlobalLoading } from "@/components/global-loading";
import { SidebarProvider, SidebarInset } from "@/components/reui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { WhatsNewModal } from "@/components/whats-new-modal";
import { Users2 } from "lucide-react";
import { getFeatureSlugsForAppPath, isAssociadosAppPath } from "@/lib/features/feature-route-access"
import { PageBreadcrumbProvider } from "@/app/context/PageBreadcrumbContext"
import { CampaignDispatchIndicator } from "./CampaignDispatchIndicator";
import { TeamSwitchingScreen } from "./TeamSwitchingScreen";
import { ReadOnlyAccessBanner } from "./ReadOnlyAccessBanner";
import { FeatureBlockedPanel } from "./FeatureBlockedPanel";
import { FeatureWaitlistProvider } from "@/app/[supabaseId]/discador/features/context/FeatureWaitlistContext";
import { FeatureWaitlistContainer } from "@/app/[supabaseId]/discador/features/container/FeatureWaitlistContainer";
import { FeatureWaitlistBlockedPanel } from "@/app/[supabaseId]/discador/features/components/FeatureWaitlistBlockedPanel";
import { canOfferPaymentFromBlockedFeature, resolveGraceBanner } from "./accountAccessRecovery";
import { GraceAccessBanner } from "./GraceAccessBanner";
import { BillingAlertDialog } from "./BillingAlertDialog";
import { shouldContainLayoutContent } from "@/lib/layout/layout-content-overflow";


interface LayoutContentProps {
  children: React.ReactNode;
  supabaseId: string;
  defaultOpen: boolean;
}

/**
 * Componente cliente que aguarda o UserContext carregar
 * antes de renderizar o layout completo
 */
export function LayoutContent({ children, supabaseId, defaultOpen }: LayoutContentProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, error } = useUserContext();

  const {
    teams,
    isLoading: teamsLoading,
    error: teamsError,
    isSwitchingTeam,
    switchingTeamName,
    isTeamSwitchPersisted,
    completeTeamSwitch,
    accountAccessDecision,
    isTeamMaster,
    activeRole,
  } = useTeamContext();
  const isReadOnlyAccess = accountAccessDecision?.state === "read_only";
  const graceBanner = resolveGraceBanner(accountAccessDecision, isTeamMaster);
  const {
    isLoading: featureLoading,
    hasAccess,
    isWaitlist,
    getWaitlistFeature,
    refresh: refreshFeatureAccess,
  } = useFeatureAccess();
  const { access: operationalAccess, isLoading: operationalAccessLoading, refresh: refreshOperationalAccess } = useOperationalAccess();
  const refreshFeatureAccessRef = useRef(refreshFeatureAccess);
  const refreshOperationalAccessRef = useRef(refreshOperationalAccess);
  refreshFeatureAccessRef.current = refreshFeatureAccess;
  refreshOperationalAccessRef.current = refreshOperationalAccess;

  useEffect(() => {
    if (!isSwitchingTeam || !isTeamSwitchPersisted) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        await Promise.all([
          refreshFeatureAccessRef.current(true),
          refreshOperationalAccessRef.current(true),
        ]);
        router.refresh();
      } catch (switchError) {
        console.error("[LayoutContent] Falha ao atualizar dados na troca de time:", switchError);
      } finally {
        if (!cancelled) {
          completeTeamSwitch();
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [completeTeamSwitch, isSwitchingTeam, isTeamSwitchPersisted, router]);

  const hasBootstrapData = Boolean(user) && teams.length > 0;
  const isBootstrapping = isLoading || teamsLoading;

  if (isSwitchingTeam) {
    return <TeamSwitchingScreen teamName={switchingTeamName} />;
  }

  if (isBootstrapping && !hasBootstrapData) {
    return <GlobalLoading />;
  }

  // Se houver erro, mostra mensagem de erro
  if (error) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4 p-6 max-w-md">
          <div className="text-destructive text-5xl">⚠️</div>
          <h2 className="text-xl font-semibold">Erro ao Carregar Dados</h2>
          <p className="text-sm text-muted-foreground">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
          >
            Tentar Novamente
          </button>
        </div>
      </div>
    );
  }

  if (teamsError) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4 p-6 max-w-md">
          <div className="text-destructive text-5xl">⚠️</div>
          <h2 className="text-xl font-semibold">Erro ao Carregar Times</h2>
          <p className="text-sm text-muted-foreground">{teamsError}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
          >
            Tentar Novamente
          </button>
        </div>
      </div>
    );
  }

  const shouldShowNoTeamsMessage = teams.length === 0;
  const requiredFeatureSlugs = getFeatureSlugsForAppPath(pathname);
  const containsPageScroll = shouldContainLayoutContent(pathname);
  const isAssociadosRoute = isAssociadosAppPath(pathname);
  const matchedWaitlistSlug =
    !shouldShowNoTeamsMessage &&
    !featureLoading &&
    !requiredFeatureSlugs.some((slug) => hasAccess(slug))
      ? requiredFeatureSlugs.find((slug) => isWaitlist(slug)) ?? null
      : null;
  const isWaitlistRoute = Boolean(matchedWaitlistSlug);
  const isSelfPaywallWhatsAppRoute =
    requiredFeatureSlugs.length === 1 && requiredFeatureSlugs[0] === "whatsapp";
  const canAccessWaitlist = isTeamMaster || activeRole === "manager";
  const shouldBlockByFeature =
    !shouldShowNoTeamsMessage &&
    !featureLoading &&
    !operationalAccessLoading &&
    !isWaitlistRoute &&
    !isSelfPaywallWhatsAppRoute &&
    ((requiredFeatureSlugs.length > 0 && !requiredFeatureSlugs.some((slug) => hasAccess(slug))) ||
      (isAssociadosRoute && !operationalAccess.associadosQueue));
  const canShowWhatsNewModal = !shouldShowNoTeamsMessage && !shouldBlockByFeature && !isWaitlistRoute;

  // Dados carregados, renderiza o layout completo
  return (
    <PageBreadcrumbProvider>
    <SidebarProvider
      defaultOpen={defaultOpen}
      style={
        {
          "--sidebar-width": "16rem",
          "--header-height": "3rem",
        } as React.CSSProperties
      }
    >
      <AppSidebar supabaseId={supabaseId} />
      <SidebarInset>
        <SiteHeader />
        {isReadOnlyAccess ? (
          <ReadOnlyAccessBanner supabaseId={supabaseId} isBillingOwner={isTeamMaster} />
        ) : null}
        {graceBanner ? <GraceAccessBanner supabaseId={supabaseId} {...graceBanner} /> : null}
        {graceBanner ? <BillingAlertDialog supabaseId={supabaseId} {...graceBanner} /> : null}
        <WhatsNewModal supabaseId={supabaseId} enabled={canShowWhatsNewModal && !isReadOnlyAccess} />

        <CampaignDispatchIndicator />
        <div className={`flex min-h-0 flex-1 flex-col ${containsPageScroll ? "overflow-hidden" : "overflow-auto"}`}>
          <div className="@container/main flex min-h-0 flex-1 flex-col gap-2">
            {shouldShowNoTeamsMessage ? (
              <div className="flex min-h-0 flex-1 items-center justify-center p-6">
                <div className="text-center space-y-3 max-w-md">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-border bg-muted/40">
                    <Users2 className="h-7 w-7 text-muted-foreground" />
                  </div>
                  <h2 className="text-xl font-semibold">Você ainda não faz parte de nenhum time</h2>
                  <p className="text-sm text-muted-foreground">
                    Para usar a plataforma, solicite ao seu manager que inclua você em um time.
                  </p>
                </div>
              </div>
            ) : isWaitlistRoute && matchedWaitlistSlug ? (
              canAccessWaitlist ? (
                <FeatureWaitlistProvider featureSlug={matchedWaitlistSlug}>
                  <FeatureWaitlistContainer
                    supabaseId={supabaseId}
                    featureName={getWaitlistFeature(matchedWaitlistSlug)?.name}
                  />
                </FeatureWaitlistProvider>
              ) : (
                <FeatureWaitlistBlockedPanel
                  supabaseId={supabaseId}
                  featureName={getWaitlistFeature(matchedWaitlistSlug)?.name}
                />
              )
            ) : shouldBlockByFeature ? (
              <FeatureBlockedPanel
                supabaseId={supabaseId}
                offerPayment={canOfferPaymentFromBlockedFeature(accountAccessDecision, isTeamMaster)}
              />
            ) : (
              children
            )}
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
    </PageBreadcrumbProvider>
  );
}
