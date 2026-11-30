/** Um prazo mais longo que o atual, com o que o master paga agora (resposta de `/subscription-management/upgrade`). */
export interface CycleUpgradeOption {
  cycle: string;
  label: string;
  months: number;
  /** Total do prazo novo (plano mais adicionais), no PIX. */
  newTotal: number;
  /** Crédito dos dias não usados do prazo atual. */
  credit: number;
  /** Valor a pagar agora. */
  amountDue: number;
  /** Novo vencimento (ISO): o prazo novo começa na confirmação do pagamento. */
  newDueDate: string;
}

export interface CycleUpgradeOptions {
  currentCycle: string | null;
  currentCycleLabel: string | null;
  options: CycleUpgradeOption[];
}

export interface CycleUpgradeCheckout {
  pendingActionId: string;
  checkoutUrl: string;
  amount: number;
}
