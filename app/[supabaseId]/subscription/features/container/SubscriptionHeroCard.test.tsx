import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SubscriptionData } from '../types/subscription.types';
import { SubscriptionHeroCard } from './SubscriptionHeroCard';

const subscription = {
  id: 'sub-1',
  subscriptionAsaasId: 'sub-1',
  status: 'active',
  value: 100,
  nextDueDate: '2026-12-15T12:00:00.000Z',
  cycle: 'MONTHLY',
  cycleLabel: 'Mensal',
  description: 'Plano Manager Base',
  billingType: 'PIX',
  hasPermanentSubscription: false,
  customer: { name: 'Master', email: 'master@example.test' },
  createdAt: '2026-01-01T00:00:00.000Z',
} satisfies SubscriptionData;

describe('SubscriptionHeroCard — plano atual e upgrade de prazo', () => {
  test('mostra o plano atual com o prazo e o valor', () => {
    const markup = renderToStaticMarkup(<SubscriptionHeroCard subscription={subscription} onOpenDetails={() => {}} />);

    expect(markup).toContain('Plano Manager Base');
    expect(markup).toContain('Plano atual · prazo mensal');
    expect(markup).toContain('R$');
  });

  test('o botão de upgrade só aparece quando a tela passa a ação (master com prazo menor que o anual)', () => {
    const withUpgrade = renderToStaticMarkup(
      <SubscriptionHeroCard subscription={subscription} onOpenDetails={() => {}} onUpgrade={() => {}} />
    );
    const without = renderToStaticMarkup(<SubscriptionHeroCard subscription={subscription} onOpenDetails={() => {}} />);

    expect(withUpgrade).toContain('Fazer upgrade de prazo');
    expect(without).not.toContain('Fazer upgrade de prazo');
    expect(without).not.toContain('maior prazo');
  });

  test('no maior prazo a tela diz que não há upgrade, sem botão', () => {
    const markup = renderToStaticMarkup(
      <SubscriptionHeroCard
        subscription={{ ...subscription, cycle: 'YEARLY', cycleLabel: 'Anual' }}
        onOpenDetails={() => {}}
        isLongestCycle
      />
    );

    expect(markup).toContain('Você já está no maior prazo.');
    expect(markup).not.toContain('Fazer upgrade de prazo');
  });
});
