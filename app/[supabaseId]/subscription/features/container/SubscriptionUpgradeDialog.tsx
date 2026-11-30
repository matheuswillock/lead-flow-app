'use client';

import { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toastUserError } from '@/lib/ui/to-user-toast-message';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import type { UseSubscriptionUpgradeReturn } from '../context/SubscriptionUpgradeHook';
import { formatCurrency, formatDateNumeric } from './subscription-format';

interface SubscriptionUpgradeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  upgrade: UseSubscriptionUpgradeReturn;
}

/**
 * Upgrade de prazo: só prazos mais longos que o atual. Mostra o que o master paga agora (prazo novo
 * menos o crédito dos dias não usados) e leva ao checkout; o prazo só muda quando o pagamento é confirmado.
 */
export function SubscriptionUpgradeDialog({ open, onOpenChange, upgrade }: SubscriptionUpgradeDialogProps) {
  const { data, isLoading, error, startUpgrade } = upgrade;
  const [selectedCycle, setSelectedCycle] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const options = useMemo(() => data?.options ?? [], [data]);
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Fazer upgrade de prazo</DialogTitle>
          <DialogDescription>
            {data?.currentCycleLabel
              ? `Seu prazo atual é ${data.currentCycleLabel.toLowerCase()}. Escolha um prazo mais longo.`
              : 'Escolha um prazo mais longo que o atual.'}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : options.length === 0 ? (
          <p className="text-sm text-muted-foreground">Não há prazo mais longo disponível para a sua assinatura agora.</p>
        ) : (
          <div className="flex flex-col gap-4">
            <RadioGroup value={selected?.cycle} onValueChange={setSelectedCycle} className="gap-2">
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

            {selected ? (
              <dl className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Prazo {selected.label.toLowerCase()}</dt>
                  <dd>{formatCurrency(selected.newTotal)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Crédito dos dias não usados</dt>
                  <dd>− {formatCurrency(selected.credit)}</dd>
                </div>
                <div className="flex justify-between gap-4 border-t pt-2 font-semibold">
                  <dt>Pagar agora</dt>
                  <dd>{formatCurrency(selected.amountDue)}</dd>
                </div>
                <p className="text-muted-foreground">
                  O novo prazo começa quando o pagamento for confirmado e vale até {formatDateNumeric(selected.newDueDate)}.
                </p>
              </dl>
            ) : null}
          </div>
        )}

        <DialogFooter className="gap-2 max-sm:flex-col-reverse">
          <Button type="button" variant="outline" className="max-lg:h-11" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="button" className="max-lg:h-11" onClick={handleSubmit} disabled={!selected || isSubmitting}>
            {isSubmitting ? <Loader2 className="animate-spin" data-icon="inline-start" /> : null}
            {isSubmitting ? 'Abrindo o pagamento...' : 'Continuar para o pagamento'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
