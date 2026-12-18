'use client';

import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { Badge } from '@/components/reui/badge';
import { Button } from '@/components/reui/button';
import { Progress } from '@/components/reui/progress';
import { cn } from '@/lib/utils';
import type { UseSubscriptionUpgradeReturn } from '../context/SubscriptionUpgradeHook';
import type { SubscriptionData } from '../types/subscription.types';
import { resolveExtraUnitPrice } from '../utils/subscription-billing-breakdown';
import { SubscriptionUpgradeSection } from './SubscriptionUpgradeSection';
import { formatCurrency, formatDateNumeric } from './subscription-format';

const STATUS_LABELS: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' }> = {
  trial: { label: 'Trial', variant: 'secondary' },
  active: { label: 'Ativa', variant: 'default' },
  past_due: { label: 'Atrasada', variant: 'destructive' },
  suspended: { label: 'Suspensa', variant: 'destructive' },
  canceled: { label: 'Cancelada', variant: 'secondary' },
};

interface SubscriptionSummaryProps {
  subscription: SubscriptionData;
  isPermanent: boolean;
  /** Só o master com assinatura ativa e prazo menor que o anual recebe o upgrade. */
  canUpgrade: boolean;
  /** O master já está no maior prazo: a página diz isso em vez de esconder o upgrade. */
  isLongestCycle: boolean;
  /** Só o master atualiza créditos. */
  canUpdateCredits: boolean;
  upgrade: UseSubscriptionUpgradeReturn;
  isSyncing: boolean;
  onSync: () => Promise<void>;
  onOpenDetails: () => void;
  onOpenCredits: () => void;
}

/** Seção da página: título, conteúdo e uma linha fina separando da seguinte (sem cartão, sem sombra). */
function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t py-6 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium">{value}</dd>
    </div>
  );
}

function Capacity({
  label,
  used,
  total,
  available,
  helper,
  isPermanent,
}: {
  label: string;
  used: number;
  total: number | null;
  available: number;
  helper: string;
  isPermanent: boolean;
}) {
  const percent = total && total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
  const indicator = cn('[&>div]:bg-primary', percent >= 80 && '[&>div]:bg-semantic-warning', percent >= 100 && '[&>div]:bg-semantic-danger');

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">
          {isPermanent
            ? `${used} em uso · ilimitado`
            : `${used} de ${total} em uso · ${available} ${available === 1 ? 'disponível' : 'disponíveis'}`}
        </span>
      </div>
      {!isPermanent && <Progress value={percent} className={cn('h-1.5', indicator)} />}
      {/* Na vitalícia não há contratação de extras: "1 base + 0 extras" só confundiria. */}
      {!isPermanent && <p className="text-xs text-muted-foreground">{helper}</p>}
    </div>
  );
}

function BillingRows({ subscription }: { subscription: SubscriptionData }) {
  const summary = subscription.billingSummary;
  const hasUnlimitedUsers = summary?.hasUnlimitedUsers === true;
  // A linha detalha a COBRANÇA, então o multiplicando é a quantidade faturável (a mesma do backend).
  const billableTeams = summary?.billableTeams ?? 0;
  const billableUsers = summary?.billableUsers ?? 0;
  const log = (field: string, value: number) => {
    console.error(`[SubscriptionSummary] billingSummary sem dado para "${field}" — usando fallback local ${value}`);
    return value;
  };
  const teamUnit = resolveExtraUnitPrice({
    billableQuantity: billableTeams,
    extraPrice: summary?.extraTeamsPrice,
    fallback: 29.9,
    onFallback: (fallback) => log('extraTeamUnitPrice', fallback),
  });
  const userUnit = resolveExtraUnitPrice({
    billableQuantity: billableUsers,
    extraPrice: summary?.extraUsersPrice,
    fallback: 19.9,
    onFallback: (fallback) => log('extraUserUnitPrice', fallback),
  });
  const basePrice = summary?.basePrice ?? log('basePrice', 59.9);

  return (
    <dl className="flex flex-col gap-2">
      <Row label="Base (1 time + 1 usuário)" value={formatCurrency(basePrice)} />
      {billableTeams > 0 && (
        <Row
          label={`Times adicionais (${billableTeams} × ${formatCurrency(teamUnit)})`}
          value={formatCurrency(summary?.extraTeamsPrice)}
        />
      )}
      {hasUnlimitedUsers && <Row label="Usuários adicionais" value="Ilimitados" />}
      {!hasUnlimitedUsers && billableUsers > 0 && (
        <Row
          label={`Usuários adicionais (${billableUsers} × ${formatCurrency(userUnit)})`}
          value={formatCurrency(summary?.extraUsersPrice)}
        />
      )}
      <div className="flex items-baseline justify-between gap-4 border-t pt-2">
        <dt className="font-semibold">Total mensal</dt>
        <dd className="text-lg font-bold text-primary">{formatCurrency(summary?.totalPrice ?? subscription.value)}</dd>
      </div>
    </dl>
  );
}

/**
 * Aba "Resumo" como uma página só: plano atual (com o upgrade de prazo), capacidade, cobrança,
 * créditos e cliente, em uma coluna de leitura. Cada seção fala sozinha; não há grade de cartões.
 */
export function SubscriptionSummary({
  subscription,
  isPermanent,
  canUpgrade,
  isLongestCycle,
  canUpdateCredits,
  upgrade,
  isSyncing,
  onSync,
  onOpenDetails,
  onOpenCredits,
}: SubscriptionSummaryProps) {
  const status = STATUS_LABELS[subscription.status] ?? { label: subscription.status, variant: 'default' as const };
  const summary = subscription.billingSummary;
  const cycle = subscription.cycleLabel?.toLowerCase() ?? 'mensal';

  return (
    <div className="flex w-full max-w-3xl flex-col" data-testid="subscription-summary">
      <Section
        title="Seu plano"
        aside={
          <div className="flex items-center gap-1">
            {!isPermanent && (
              <Button variant="ghost" size="sm" className="max-lg:h-11" onClick={() => void onSync()} disabled={isSyncing}>
                <RefreshCw data-icon="inline-start" />
                {isSyncing ? 'Atualizando...' : 'Atualizar'}
              </Button>
            )}
            <Button variant="ghost" size="sm" className="max-lg:h-11" onClick={onOpenDetails}>
              Detalhes
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-lg font-semibold">{subscription.description}</p>
            {isPermanent ? <Badge>Vitalícia</Badge> : <Badge variant={status.variant}>{status.label}</Badge>}
          </div>
          {isPermanent ? (
            <p className="text-sm text-muted-foreground">
              {subscription.customer.name} possui acesso permanente sem cobrança mensal.
            </p>
          ) : (
            <>
              <p className="text-3xl font-bold text-primary">
                {formatCurrency(subscription.value)}{' '}
                <span className="text-sm font-normal text-muted-foreground">por {cycle}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                Prazo {cycle} · próxima cobrança em{' '}
                <span className="whitespace-nowrap font-medium text-foreground">{formatDateNumeric(subscription.nextDueDate)}</span>
              </p>
            </>
          )}
        </div>
        {canUpgrade ? <SubscriptionUpgradeSection upgrade={upgrade} /> : null}
        {!isPermanent && !canUpgrade && isLongestCycle ? (
          <p className="text-sm text-muted-foreground">Você já está no maior prazo.</p>
        ) : null}
      </Section>

      <Section title="Capacidade">
        <div className="flex flex-col gap-5">
          <Capacity
            label="Times"
            used={summary?.usedTeamSlots ?? summary?.teamCount ?? 0}
            total={isPermanent ? null : summary?.totalTeamSlots ?? 1}
            available={summary?.availableTeamSlots ?? summary?.availableExtraTeams ?? 0}
            helper={`1 base + ${summary?.contractedExtraTeams ?? 0} extras contratados`}
            isPermanent={isPermanent}
          />
          <Capacity
            label="Usuários"
            used={summary?.usedUserSlots ?? summary?.totalUsersIncludingMaster ?? 0}
            total={isPermanent ? null : summary?.totalUserSlots ?? 1}
            available={summary?.availableUserSlots ?? summary?.availableExtraUsers ?? 0}
            helper={`1 base + ${summary?.contractedExtraUsers ?? 0} extras contratados`}
            isPermanent={isPermanent}
          />
        </div>
      </Section>

      {!isPermanent && (
        <Section title="Cobrança">
          <BillingRows subscription={subscription} />
        </Section>
      )}

      {!isPermanent && canUpdateCredits && (
        <Section title="Créditos">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <p className="text-sm text-muted-foreground">Adicione ou remova capacidade de times e usuários.</p>
            <Button className="w-full shrink-0 max-lg:h-11 sm:w-fit" onClick={onOpenCredits}>
              Atualizar créditos
            </Button>
          </div>
        </Section>
      )}

      <Section title="Cliente">
        <dl className="flex flex-col gap-2">
          <Row label="Nome" value={subscription.customer.name} />
          <Row label="E-mail" value={subscription.customer.email} />
          {isPermanent && <Row label="Cobrança" value="Sem cobrança" />}
        </dl>
      </Section>
    </div>
  );
}
