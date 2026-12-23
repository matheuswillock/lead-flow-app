'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toastUserError } from '@/lib/ui/to-user-toast-message';
import { Button } from '@/components/reui/button';
import { Label } from '@/components/reui/label';
import { RadioGroup, RadioGroupItem } from '@/components/reui/radio-group';
import { Skeleton } from '@/components/reui/skeleton';
import type { UseSubscriptionUpgradeReturn } from '../context/SubscriptionUpgradeHook';
import { formatCurrency, formatDateNumeric } from './subscription-format';

interface SubscriptionUpgradeSectionProps {
  upgrade: UseSubscriptionUpgradeReturn;
}

/**
 * Upgrade de prazo na própria página: só prazos mais longos que o atual. Mostra o que o master
 * paga agora (prazo novo menos o crédito dos dias não usados) e leva ao checkout; o prazo só muda
 * quando o pagamento é confirmado. Sem prazo mais longo disponível, a seção não aparece.
 */
export function SubscriptionUpgradeSection({ upgrade }: SubscriptionUpgradeSectionProps) {
  const { data, isLoading, error, startUpgrade } = upgrade;
  const [selectedCycle, setSelectedCycle] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const options = data?.options ?? [];
  // Sem escolha explícita vale o primeiro prazo da lista.
  const selected = options.find((option) => option.cycle === selectedCycle) ?? options[0] ?? null;

  const handleSubmit = async () => {
    if (!selected) return;
    setIsSubmitting(true);
    try {
      const checkout = await startUpgrade(selected.cycle);
      window.location.href = checkout.checkoutUrl;
    } catch (cause) {
      toastUserError(cause);
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    );
  }
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!selected) return null;

  return (
    <div className="flex flex-col gap-4" data-testid="upgrade-section">
      <div className="flex flex-col gap-1">
        <h3 className="font-medium">Fazer upgrade de prazo</h3>
        <p className="text-sm text-muted-foreground">
          Seu prazo atual é {data?.currentCycleLabel?.toLowerCase() ?? 'menor'}. Escolha um prazo mais longo.
        </p>
      </div>

      <RadioGroup value={selected.cycle} onValueChange={setSelectedCycle} className="gap-2">
        {options.map((option) => (
          <Label
            key={option.cycle}
            htmlFor={`upgrade-cycle-${option.cycle}`}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border p-3 has-[[data-state=checked]]:border-primary"
          >
            <RadioGroupItem id={`upgrade-cycle-${option.cycle}`} value={option.cycle} />
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="font-medium">{option.label}</span>
              <span className="text-sm font-normal text-muted-foreground">
                {formatCurrency(option.newTotal)} a cada {option.months === 1 ? 'mês' : `${option.months} meses`}
              </span>
            </span>
          </Label>
        ))}
      </RadioGroup>

      <dl className="flex flex-col gap-2 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Prazo {selected.label.toLowerCase()}</dt>
          <dd className="whitespace-nowrap">{formatCurrency(selected.newTotal)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Crédito dos dias não usados</dt>
          <dd className="whitespace-nowrap">− {formatCurrency(selected.credit)}</dd>
        </div>
        <div className="flex justify-between gap-4 border-t pt-2 font-semibold">
          <dt>Pagar agora</dt>
          <dd className="whitespace-nowrap">{formatCurrency(selected.amountDue)}</dd>
        </div>
      </dl>
      <p className="text-sm text-muted-foreground">
        O novo prazo começa quando o pagamento for confirmado e vale até {formatDateNumeric(selected.newDueDate)}.
      </p>

      <Button type="button" className="w-full max-lg:h-11 sm:w-fit" onClick={handleSubmit} disabled={isSubmitting}>
        {isSubmitting ? <Loader2 className="animate-spin" data-icon="inline-start" /> : null}
        {isSubmitting ? 'Abrindo o pagamento...' : 'Continuar para o pagamento'}
      </Button>
    </div>
  );
}
