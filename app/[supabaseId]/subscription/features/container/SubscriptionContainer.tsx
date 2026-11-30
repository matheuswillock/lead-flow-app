'use client';

import { useRouter, useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toastUserError } from '@/lib/ui/to-user-toast-message';
import { useSubscriptionContext } from '../context/SubscriptionContext';
import { useFeatureAccess } from '@/app/context/FeatureAccessContext';
import { useTeamContext } from '@/app/context/TeamContext';
import { SubscriptionError } from './SubscriptionError';
import { SubscriptionHeader } from './SubscriptionHeader';
import { SubscriptionInvoices } from './SubscriptionInvoices';
import { SubscriptionSkeleton } from './SubscriptionSkeleton';
import { ReactivateSubscriptionDialog } from './ReactivateSubscriptionDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertCircle, Layers, RefreshCw, Settings2, Users } from 'lucide-react';
import { EmailCreditsCard } from './EmailCreditsCard';
import { SubscriptionUpgradeDialog } from './SubscriptionUpgradeDialog';
import { useSubscriptionUpgrade } from '../context/SubscriptionUpgradeHook';
import { SubscriptionUpgradeService } from '../services/SubscriptionUpgradeService';
import { normalizeRenewalCycle } from '@/lib/payment-provider/renewal-cycle';
import { FEATURE_SLUGS } from '@/lib/features/feature-slugs';
import { isManagerLikeRole } from '@/lib/roles';
import { SubscriptionBillingBreakdownCard } from './SubscriptionBillingBreakdownCard';
import { SubscriptionCreditsDialog } from './SubscriptionCreditsDialog';
import { SubscriptionCustomerCard } from './SubscriptionCustomerCard';
import { SubscriptionDetailsDialog } from './SubscriptionDetailsDialog';
import { SubscriptionHeroCard } from './SubscriptionHeroCard';
import { SubscriptionPeriodCard } from './SubscriptionPeriodCard';
import { SubscriptionPermanentHeroCard } from './SubscriptionPermanentHeroCard';
import { SubscriptionResourceCard } from './SubscriptionResourceCard';
import { shouldShowEmailCreditsTab } from '../utils/emailCreditsTabVisibility';
import { cn } from '@/lib/utils';
import { EMAIL_CREDITS_PURCHASE_ENABLED } from '@/lib/email/email-credits-availability';

export function SubscriptionContainer() {
  const router = useRouter();
  const params = useParams();
  const supabaseId = params.supabaseId as string;
  const [reactivateDialogOpen, setReactivateDialogOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const upgradeService = useMemo(() => new SubscriptionUpgradeService(), []);
  const upgrade = useSubscriptionUpgrade(upgradeService, upgradeOpen);
  const [isSyncing, setIsSyncing] = useState(false);
  const [activeTab, setActiveTab] = useState('resumo');
  
  const {
    subscription,
    invoices,
    invoicesError,
    isLoading,
    error,
    emptyStateReason,
    fetchSubscription,
    fetchInvoices,
    syncSubscription,
    updateCredits
  } = useSubscriptionContext();

  const { hasAccess, isBeta, showsBetaLabel, userRole } = useFeatureAccess();
  const { isTeamMaster, activeTeam, activeRole, accountAccessDecision, isLoading: isTeamLoading } = useTeamContext();
  const isAccountMaster = isTeamMaster || userRole.isMaster;
  const canAccessSubscription =
    isAccountMaster || activeTeam?.canManageAccountTeams === true;
  const isReadOnly = accountAccessDecision?.state === 'read_only';
  const isPermanentSubscription = subscription?.hasPermanentSubscription === true;
  const hasTemporaryAccess =
    accountAccessDecision?.state === 'allowed' &&
    accountAccessDecision.temporaryAccessGranted === true;
  const temporaryAccessUntil =
    hasTemporaryAccess && accountAccessDecision.temporaryAccessUntil
      ? new Date(accountAccessDecision.temporaryAccessUntil).toLocaleString('pt-BR', {
          dateStyle: 'short',
          timeStyle: 'short',
        })
      : null;

  const showEmailCreditsTab = useMemo(() => {
    const isEmailFeatureBeta =
      isBeta(FEATURE_SLUGS.EMAIL) || isBeta(FEATURE_SLUGS.EMAIL_CAMPAIGNS);
    const canManageSubscription =
      isTeamMaster ||
      userRole.isMaster ||
      isManagerLikeRole(activeRole) ||
      isManagerLikeRole(userRole.role) ||
      // Mantém compatibilidade com o gate anterior quando o usuário já tem acesso ao módulo.
      hasAccess(FEATURE_SLUGS.EMAIL_CAMPAIGNS);

    // Venda de créditos de e-mail desligada: a aba some junto com a página de compra.
    if (!EMAIL_CREDITS_PURCHASE_ENABLED) return false

    return shouldShowEmailCreditsTab({
      isEmailFeatureBeta,
      hasRadarBetaAccess: showsBetaLabel(FEATURE_SLUGS.RADAR),
      canManageSubscription,
    });
  }, [activeRole, hasAccess, isBeta, isTeamMaster, showsBetaLabel, userRole.isMaster, userRole.role]);

  const handleReactivate = () => {
    setReactivateDialogOpen(true);
  };

  const handleReactivationSuccess = async () => {
    await fetchSubscription();
    await fetchInvoices();
  };

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      await syncSubscription();
    } catch (err) {
      // E2 (item 5): falha de sync é um toast, não uma troca da tela inteira
      // por `SubscriptionError` — os dados já renderizados permanecem visíveis.
      toastUserError(err);
    } finally {
      setIsSyncing(false);
    }
  };

  if ((isLoading && !subscription) || isTeamLoading) {
    return <SubscriptionSkeleton />;
  }

  if (!canAccessSubscription) {
    return (
      <div className="flex flex-col gap-6">
        <SubscriptionHeader />
        <Card className="mx-auto max-w-2xl">
          <CardHeader>
            <CardTitle>Acesso restrito</CardTitle>
            <CardDescription>
              Apenas o responsável pela conta (master) ou um gerente com delegação de times pode acessar a assinatura.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={() => router.push(`/${supabaseId}/dashboard`)}>
              Voltar ao painel
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <SubscriptionError 
        error={error} 
        onRetry={() => {
          fetchSubscription();
          fetchInvoices();
        }} 
      />
    );
  }

  if (isReadOnly) {
    return (
      <div className="flex flex-col gap-6">
        <SubscriptionHeader />
        <Card className="mx-auto max-w-2xl">
          <CardHeader>
            <CardTitle>Regularize o pagamento</CardTitle>
            <CardDescription>
              Sua conta está em modo somente leitura. Regularize o pagamento para recuperar o acesso completo.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button size="lg" className="max-lg:h-11" onClick={() => router.push(`/pagamento/${supabaseId}`)}>
              Regularizar pagamento
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!subscription) {
    if (hasTemporaryAccess) {
      return (
        <div className="flex flex-col gap-6">
          <SubscriptionHeader />

          <Card className="mx-auto max-w-2xl">
            <CardHeader className="text-center">
              <CardTitle className="text-2xl">Acesso temporariamente liberado</CardTitle>
              <CardDescription>
                O acesso desta conta foi liberado enquanto o pagamento é regularizado.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-4">
              <p className="text-center text-muted-foreground">
                {temporaryAccessUntil
                  ? `A liberação permanece válida até ${temporaryAccessUntil}.`
                  : 'A liberação permanece válida até nova orientação.'}
              </p>
            </CardContent>
          </Card>
        </div>
      );
    }

    // DA2: durante a janela dual-account, a assinatura antiga some antes da
    // nova ficar visível. Nesse intervalo, mostrar o CTA de "criar
    // assinatura" convida a uma segunda cobrança — a heurística de atividade
    // recente (`emptyStateReason`) suprime o CTA e oferece só "Atualizar".
    if (emptyStateReason === 'pending-change') {
      return (
        <div className="flex flex-col gap-6">
          <SubscriptionHeader />

          <Card className="mx-auto max-w-2xl">
            <CardHeader className="text-center">
              <CardTitle className="text-2xl">Atualizando sua assinatura</CardTitle>
              <CardDescription>
                Se você acabou de contratar ou trocar de plano, aguarde alguns minutos e atualize.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-4">
              <Button
                size="lg"
                className="max-lg:h-11"
                onClick={() => {
                  fetchSubscription();
                  fetchInvoices();
                }}
              >
                <RefreshCw data-icon="inline-start" />
                Atualizar
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-6">
        <SubscriptionHeader />

        <Card className="mx-auto max-w-2xl">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">Nenhuma assinatura ativa</CardTitle>
            <CardDescription>
              Você precisa criar uma assinatura para acessar todas as funcionalidades da plataforma
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-4">
            <p className="text-center text-muted-foreground">
              Crie sua assinatura agora e comece a gerenciar seus leads com eficiência
            </p>
            <Button
              size="lg"
              className="max-lg:h-11"
              onClick={() => router.push(`/${supabaseId}/account`)}
            >
              Ir para Minha Conta
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isCanceled = subscription.status === 'canceled';
  const isPastDue = subscription.status === 'past_due';
  // Upgrade de prazo: só o master, com assinatura ativa e em dia, e nunca para quem já está no anual.
  const isLongestCycle = normalizeRenewalCycle(subscription.cycle) === 'annual';
  const canUpgradeCycle =
    isAccountMaster && !isReadOnly && !isPermanentSubscription && subscription.status === 'active' && !isLongestCycle;

  return (
    <div className="flex flex-col gap-6">
      <SubscriptionHeader />

      {isCanceled && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Assinatura Cancelada</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Sua assinatura foi cancelada. Reative para continuar usando a plataforma.
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleReactivate}
              className="w-fit max-lg:h-11"
            >
              <RefreshCw data-icon="inline-start" />
              Reativar Assinatura
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {isPastDue && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Pagamento Atrasado</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Sua última fatura está vencida. Regularize o pagamento para evitar a suspensão do acesso.
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push(`/pagamento/${supabaseId}`)}
              className="w-fit max-lg:h-11"
            >
              Regularizar pagamento
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col gap-4">
        <TabsList className="h-auto w-full justify-start gap-1.5 rounded-none border-b bg-transparent p-0">
          <TabsTrigger
            value="resumo"
            className={cn(
              "rounded-t-lg rounded-b-none border border-transparent px-3.5 py-2.5 shadow-none max-lg:h-11",
              "data-[state=active]:border-border data-[state=active]:border-b-background data-[state=active]:bg-card data-[state=active]:shadow-none"
            )}
          >
            Resumo
          </TabsTrigger>
          {showEmailCreditsTab ? (
            <TabsTrigger
              value="creditos-email"
              className={cn(
                "rounded-t-lg rounded-b-none border border-transparent px-3.5 py-2.5 shadow-none max-lg:h-11",
                "data-[state=active]:border-border data-[state=active]:border-b-background data-[state=active]:bg-card data-[state=active]:shadow-none"
              )}
            >
              Créditos de e-mail
            </TabsTrigger>
          ) : null}
          {!isPermanentSubscription ? (
            <TabsTrigger
              value="faturas"
              className={cn(
                "rounded-t-lg rounded-b-none border border-transparent px-3.5 py-2.5 shadow-none max-lg:h-11",
                "data-[state=active]:border-border data-[state=active]:border-b-background data-[state=active]:bg-card data-[state=active]:shadow-none"
              )}
            >
              Faturas
            </TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="resumo" className="mt-0 flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {isPermanentSubscription ? (
              <SubscriptionPermanentHeroCard subscription={subscription} onOpenDetails={() => setDetailsOpen(true)} />
            ) : (
              <SubscriptionHeroCard
                subscription={subscription}
                onOpenDetails={() => setDetailsOpen(true)}
                onUpgrade={canUpgradeCycle ? () => setUpgradeOpen(true) : undefined}
                isLongestCycle={isAccountMaster && subscription.status === 'active' && isLongestCycle}
              />
            )}

            <SubscriptionResourceCard
              icon={Layers}
              label="Times"
              used={subscription.billingSummary?.usedTeamSlots ?? subscription.billingSummary?.teamCount ?? 0}
              total={isPermanentSubscription ? null : subscription.billingSummary?.totalTeamSlots ?? 1}
              available={subscription.billingSummary?.availableTeamSlots ?? subscription.billingSummary?.availableExtraTeams ?? 0}
              removable={subscription.billingSummary?.removableTeamSlots ?? 0}
              helperText={`1 base + ${subscription.billingSummary?.contractedExtraTeams ?? 0} extras contratados`}
              isPermanent={isPermanentSubscription}
            />

            <SubscriptionResourceCard
              icon={Users}
              label="Usuários"
              used={subscription.billingSummary?.usedUserSlots ?? subscription.billingSummary?.totalUsersIncludingMaster ?? 0}
              total={isPermanentSubscription ? null : subscription.billingSummary?.totalUserSlots ?? 1}
              available={subscription.billingSummary?.availableUserSlots ?? subscription.billingSummary?.availableExtraUsers ?? 0}
              removable={subscription.billingSummary?.removableUserSlots ?? 0}
              helperText={`1 base + ${subscription.billingSummary?.contractedExtraUsers ?? 0} extras contratados`}
              isPermanent={isPermanentSubscription}
            />

            {!isPermanentSubscription && (
              <>
                <SubscriptionPeriodCard subscription={subscription} isSyncing={isSyncing} onSync={handleSync} />
                <SubscriptionBillingBreakdownCard subscription={subscription} />
                {isAccountMaster && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Settings2 className="size-5 text-primary" />
                        Créditos
                      </CardTitle>
                      <CardDescription>Adicione ou remova capacidade disponível.</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Button className="w-full max-lg:h-11" onClick={() => setCreditsOpen(true)}>
                        Atualizar créditos
                      </Button>
                    </CardContent>
                  </Card>
                )}
              </>
            )}

            <SubscriptionCustomerCard subscription={subscription} />
          </div>
        </TabsContent>

        {showEmailCreditsTab ? (
          <TabsContent value="creditos-email" className="mt-0">
            <EmailCreditsCard />
          </TabsContent>
        ) : null}

        {!isPermanentSubscription ? (
          <TabsContent value="faturas" className="mt-0">
            <SubscriptionInvoices invoices={invoices} error={invoicesError} onRetry={fetchInvoices} />
          </TabsContent>
        ) : null}
      </Tabs>

      {subscription && (
        <ReactivateSubscriptionDialog
          open={reactivateDialogOpen}
          onOpenChange={setReactivateDialogOpen}
          currentOperatorCount={subscription.planDetails?.operatorCount || 0}
          supabaseId={supabaseId}
          onReactivationSuccess={handleReactivationSuccess}
        />
      )}

      <SubscriptionDetailsDialog
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        subscription={subscription}
      />

      {canUpgradeCycle && (
        <SubscriptionUpgradeDialog open={upgradeOpen} onOpenChange={setUpgradeOpen} upgrade={upgrade} />
      )}

      {!isPermanentSubscription && (
        <SubscriptionCreditsDialog
          open={creditsOpen}
          onOpenChange={setCreditsOpen}
          subscription={subscription}
          onUpdateCredits={updateCredits}
        />
      )}
    </div>
  );
}
