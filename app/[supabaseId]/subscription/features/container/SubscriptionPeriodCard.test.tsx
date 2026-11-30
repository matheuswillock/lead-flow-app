import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SubscriptionData } from '../types/subscription.types';
import { SubscriptionPeriodCard } from './SubscriptionPeriodCard';
import { formatDateNumeric } from './subscription-format';

const subscription = {
  id: 'sub-1',
  subscriptionAsaasId: 'sub-1',
  status: 'active',
  value: 100,
  nextDueDate: '2026-12-16T12:00:00.000Z',
  cycle: 'MONTHLY',
  cycleLabel: 'Mensal',
  subscriptionStartedAt: '2026-01-16T12:00:00.000Z',
  lastSyncedAt: '2026-11-30T15:30:00.000Z',
  description: 'Plano Manager Base',
  billingType: 'PIX',
  hasPermanentSubscription: false,
  customer: { name: 'Master', email: 'master@example.test' },
  createdAt: '2026-01-01T00:00:00.000Z',
} satisfies SubscriptionData;

const MONTH_NAMES = /janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|\b(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\b/i;

describe('formatDateNumeric', () => {
  test('data fica como dd/mm/aaaa', () => {
    expect(formatDateNumeric('2026-12-16T12:00:00.000Z')).toBe('16/12/2026');
  });

  test('valor ausente ou inválido não quebra', () => {
    expect(formatDateNumeric(null)).toBe('N/A');
    expect(formatDateNumeric('não é data')).toBe('N/A');
  });
});

describe('SubscriptionPeriodCard', () => {
  const render = () =>
    renderToStaticMarkup(<SubscriptionPeriodCard subscription={subscription} isSyncing={false} onSync={async () => {}} />);

  test('mostra vencimento e cliente desde só em números, sem nome de mês', () => {
    const text = render().replace(/<[^>]+>/g, ' ');

    expect(text).toContain('16/12/2026');
    expect(text).toContain('16/01/2026');
    expect(text.replace(/Mensal|Período|Ciclo|Datas e ciclo de cobrança|Atualizar agora/g, '')).not.toMatch(MONTH_NAMES);
  });

  test('não mostra "Último sync", dado técnico que não diz nada ao usuário', () => {
    expect(render()).not.toContain('Último sync');
    expect(render()).not.toContain('30/11/2026');
  });

  test('as datas não quebram em várias linhas', () => {
    const markup = render();

    expect(markup).toMatch(/whitespace-nowrap[^>]*>16\/12\/2026</);
    expect(markup).toMatch(/whitespace-nowrap[^>]*>16\/01\/2026</);
  });
});
