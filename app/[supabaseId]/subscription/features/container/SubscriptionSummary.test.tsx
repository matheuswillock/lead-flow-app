import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import type { UseSubscriptionUpgradeReturn } from '../context/SubscriptionUpgradeHook';
import type { SubscriptionData } from '../types/subscription.types';
import { SubscriptionSummary } from './SubscriptionSummary';
import { formatDateNumeric } from './subscription-format';

const subscription = {
  id: 'sub-1',
  subscriptionAsaasId: 'sub-1',
  status: 'active',
  value: 129.9,
  nextDueDate: '2026-12-16T12:00:00.000Z',
  cycle: 'MONTHLY',
  cycleLabel: 'Mensal',
  subscriptionStartedAt: '2026-01-16T12:00:00.000Z',
  lastSyncedAt: '2026-11-30T15:30:00.000Z',
  description: 'Plano Manager Base',
  billingType: 'PIX',
  hasPermanentSubscription: false,
  customer: { name: 'Master Exemplo', email: 'master@example.test' },
  createdAt: '2026-01-01T00:00:00.000Z',
  billingSummary: {
    usedTeamSlots: 1,
    totalTeamSlots: 2,
    availableTeamSlots: 1,
    contractedExtraTeams: 1,
    usedUserSlots: 3,
    totalUserSlots: 5,
    availableUserSlots: 2,
    contractedExtraUsers: 4,
    billableTeams: 1,
    billableUsers: 2,
    basePrice: 59.9,
    extraTeamsPrice: 29.9,
    extraUsersPrice: 39.8,
    totalPrice: 129.6,
    hasUnlimitedUsers: false,
  },
} as unknown as SubscriptionData;

const upgradeWithOptions: UseSubscriptionUpgradeReturn = {
  data: {
    currentCycle: 'monthly',
    currentCycleLabel: 'Mensal',
    options: [
      { cycle: 'quarterly', label: 'Trimestral', months: 3, newTotal: 350, credit: 62.4, amountDue: 287.6, newDueDate: '2027-03-01T12:00:00.000Z' },
      { cycle: 'annual', label: 'Anual', months: 12, newTotal: 1190, credit: 62.4, amountDue: 1127.6, newDueDate: '2027-12-01T12:00:00.000Z' },
    ],
  },
  isLoading: false,
  error: null,
  startUpgrade: async () => ({ pendingActionId: 'pa', checkoutUrl: '#', amount: 0 }),
};

const base = {
  subscription,
  isPermanent: false,
  canUpgrade: true,
  isLongestCycle: false,
  canUpdateCredits: true,
  upgrade: upgradeWithOptions,
  isSyncing: false,
  onSync: async () => {},
  onOpenDetails: () => {},
  onOpenCredits: () => {},
};

const render = (overrides: Partial<Parameters<typeof SubscriptionSummary>[0]> = {}) =>
  renderToStaticMarkup(<SubscriptionSummary {...base} {...overrides} />);

const MONTH_NAMES = /janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro/i;

describe('formatDateNumeric', () => {
  test('data fica como dd/mm/aaaa e valor ausente ou inválido não quebra', () => {
    expect(formatDateNumeric('2026-12-16T12:00:00.000Z')).toBe('16/12/2026');
    expect(formatDateNumeric(null)).toBe('N/A');
    expect(formatDateNumeric('não é data')).toBe('N/A');
  });
});

describe('SubscriptionSummary — página em uma coluna, sem cartões', () => {
  test('mostra as seções na ordem: plano, capacidade, cobrança, créditos e cliente', () => {
    const markup = render();
    const order = ['Seu plano', 'Capacidade', 'Cobrança', 'Créditos', 'Cliente'].map((title) => markup.indexOf(`>${title}<`));

    expect(order.every((position) => position > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  test('não usa cartões nem sombra: a página é uma coluna de seções separadas por linha', () => {
    const markup = render();

    expect(markup).not.toContain('data-slot="card"');
    // As seções não têm sombra nem borda de caixa (o `shadow` do Badge de status não conta).
    expect(markup).not.toMatch(/<section[^>]*(shadow|rounded|bg-card)/);
    expect(markup).toContain('max-w-3xl');
    expect(markup).toContain('border-t');
  });

  test('plano atual com nome, status, valor, prazo e próxima cobrança só em números', () => {
    const text = render().replace(/<[^>]+>/g, ' ');

    expect(text).toContain('Plano Manager Base');
    expect(text).toContain('Ativa');
    expect(text).toContain('por mensal');
    expect(text).toContain('16/12/2026');
    expect(text).not.toMatch(MONTH_NAMES);
    expect(text).not.toContain('Último sync');
  });

  test('o upgrade aparece na própria página, com o valor a pagar agora', () => {
    const markup = render();

    expect(markup).toContain('data-testid="upgrade-section"');
    expect(markup).toContain('Fazer upgrade de prazo');
    expect(markup).toContain('Trimestral');
    expect(markup).toContain('Pagar agora');
    expect(markup).toContain('Continuar para o pagamento');
  });

  test('sem permissão de upgrade (gerente, carência, leitura, atraso) a seção some', () => {
    const markup = render({ canUpgrade: false });

    expect(markup).not.toContain('Fazer upgrade de prazo');
    expect(markup).not.toContain('Continuar para o pagamento');
    expect(markup).not.toContain('maior prazo');
  });

  test('no maior prazo diz que não há upgrade, sem botão', () => {
    const markup = render({ canUpgrade: false, isLongestCycle: true });

    expect(markup).toContain('Você já está no maior prazo.');
    expect(markup).not.toContain('Continuar para o pagamento');
  });

  test('créditos só para o master', () => {
    expect(render()).toContain('Atualizar créditos');
    expect(render({ canUpdateCredits: false })).not.toContain('Atualizar créditos');
  });

  test('capacidade e cobrança trazem os números do resumo de cobrança', () => {
    const text = render().replace(/<[^>]+>/g, ' ');

    expect(text).toContain('1 de 2 em uso · 1 disponível');
    expect(text).not.toContain('1 disponíveis');
    expect(text).toContain('3 de 5 em uso · 2 disponíveis');
    expect(text).toContain('Total mensal');
    expect(text).toContain('Master Exemplo');
    expect(text).toContain('master@example.test');
  });

  test('vitalícia: sem cobrança, créditos nem upgrade; capacidade ilimitada', () => {
    const permanent = { ...subscription, hasPermanentSubscription: true, description: 'Assinatura Vitalícia (Sem Custo)' } as SubscriptionData;
    const markup = render({ subscription: permanent, isPermanent: true, canUpgrade: false, canUpdateCredits: true });
    const text = markup.replace(/<[^>]+>/g, ' ');

    expect(text).toContain('Vitalícia');
    expect(text).toContain('ilimitado');
    expect(text).toContain('Sem cobrança');
    expect(markup).not.toContain('>Cobrança</h2>');
    expect(markup).not.toContain('Atualizar créditos');
    expect(markup).not.toContain('Fazer upgrade de prazo');
  });
});
