"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link2 } from "lucide-react";
import {
  buildInstallmentPlan,
  calculateAdvanceAmounts,
  calculateGrossCommission,
  isRealCalendarDate,
  monthKeyFromIsoDate,
} from "@/lib/commissions/commissionSchedule";
import { Button } from "@/components/reui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/reui/field";
import { Input } from "@/components/reui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/reui/sheet";
import { Switch } from "@/components/reui/switch";
import { Textarea } from "@/components/reui/textarea";
import type {
  CommissionFormTarget,
  CommissionPayload,
  CommissionTeamMember,
  CreateCommissionPayload,
} from "../context/ComissoesTypes";
import { formatBRL, formatMonthShort, formatPercent, parseDecimalInput, toDecimalInput } from "../utils/format";

const NO_SDR = "none";

type FormState = {
  clientName: string;
  operadora: string;
  sdrId: string;
  closerId: string;
  origin: string;
  production: string;
  saleAmount: string;
  commissionPercent: string;
  startDate: string;
  isAdvanced: boolean;
  advanceFeePercent: string;
  notes: string;
};

type FormErrors = Partial<Record<keyof FormState, string>>;

type ValidatedField = "clientName" | "operadora" | "closerId" | "saleAmount" | "commissionPercent" | "startDate" | "advanceFeePercent";

/** Ordem visual dos campos validados, para levar o foco ao primeiro com erro. */
const FIELD_ORDER: ValidatedField[] = [
  "clientName",
  "operadora",
  "closerId",
  "saleAmount",
  "commissionPercent",
  "startDate",
  "advanceFeePercent",
];

const FIELD_INPUT_IDS: Record<ValidatedField, string> = {
  clientName: "commission-client",
  operadora: "commission-operadora",
  closerId: "commission-closer",
  saleAmount: "commission-sale",
  commissionPercent: "commission-percent",
  startDate: "commission-start",
  advanceFeePercent: "commission-fee",
};

function memberOrEmpty(id: string | null | undefined, members: CommissionTeamMember[]): string {
  return id && members.some((member) => member.id === id) ? id : "";
}

export function initialFormState(target: CommissionFormTarget, members: CommissionTeamMember[]): FormState {
  if (target.mode === "edit") {
    const { entry } = target;
    return {
      clientName: entry.clientName,
      operadora: entry.operadora,
      sdrId: memberOrEmpty(entry.sdr?.id, members) || NO_SDR,
      closerId: memberOrEmpty(entry.closer?.id, members),
      origin: entry.origin ?? "",
      production: entry.production ?? "",
      saleAmount: toDecimalInput(entry.saleAmount),
      commissionPercent: toDecimalInput(entry.commissionPercent),
      startDate: entry.startDate,
      isAdvanced: entry.isAdvanced,
      advanceFeePercent: toDecimalInput(entry.advanceFeePercent),
      notes: entry.notes ?? "",
    };
  }

  const sale = target.sale;
  return {
    clientName: sale?.clientName ?? "",
    operadora: sale?.operadora ?? "",
    sdrId: memberOrEmpty(sale?.sdrId, members) || NO_SDR,
    closerId: memberOrEmpty(sale?.closerId, members),
    origin: "",
    production: "",
    saleAmount: sale ? toDecimalInput(sale.saleAmount) : "",
    commissionPercent: "",
    startDate: sale?.startDate ?? "",
    isAdvanced: false,
    advanceFeePercent: "",
    notes: "",
  };
}

export function validateCommissionForm(
  state: FormState,
): { errors: FormErrors; payload: CommissionPayload | null } {
  const errors: FormErrors = {};
  const saleAmount = parseDecimalInput(state.saleAmount);
  const commissionPercent = parseDecimalInput(state.commissionPercent);
  const advanceFeePercent = parseDecimalInput(state.advanceFeePercent);

  if (!state.clientName.trim()) errors.clientName = "Informe o cliente.";
  if (!state.operadora.trim()) errors.operadora = "Informe a operadora.";
  if (!state.closerId) errors.closerId = "Escolha o closer do time.";
  if (!(saleAmount >= 0.01)) errors.saleAmount = "Informe o valor da venda.";
  if (!(commissionPercent >= 0.01)) errors.commissionPercent = "Informe o percentual da comissão.";
  else if (commissionPercent > 1000) errors.commissionPercent = "Percentual acima de 1000%. Confira o valor.";
  if (!isRealCalendarDate(state.startDate)) errors.startDate = "Informe a vigência.";
  if (state.isAdvanced && !(advanceFeePercent >= 0 && advanceFeePercent < 100)) {
    errors.advanceFeePercent = "Informe a taxa, de 0 a 99,99%.";
  }

  if (Object.keys(errors).length > 0) return { errors, payload: null };

  return {
    errors,
    payload: {
      clientName: state.clientName.trim(),
      operadora: state.operadora.trim(),
      sdrId: state.sdrId === NO_SDR ? null : state.sdrId,
      closerId: state.closerId,
      origin: state.origin.trim() || null,
      production: state.production.trim() || null,
      saleAmount,
      commissionPercent,
      startDate: state.startDate,
      isAdvanced: state.isAdvanced,
      advanceFeePercent: state.isAdvanced ? advanceFeePercent : null,
      notes: state.notes.trim() || null,
    },
  };
}

type CommissionFormSheetProps = {
  target: CommissionFormTarget | null;
  members: CommissionTeamMember[];
  operadoraSuggestions: string[];
  isSaving: boolean;
  onClose: () => void;
  onCreate: (payload: CreateCommissionPayload) => Promise<unknown>;
  onUpdate: (entryId: string, payload: CommissionPayload) => Promise<unknown>;
};

export function CommissionFormSheet({
  target,
  members,
  operadoraSuggestions,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
}: CommissionFormSheetProps) {
  const [state, setState] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const membersRef = useRef(members);
  membersRef.current = members;

  useEffect(() => {
    setState(target ? initialFormState(target, membersRef.current) : null);
    setErrors({});
  }, [target]);

  const preview = useMemo(() => {
    if (!state) return null;
    const saleAmount = parseDecimalInput(state.saleAmount);
    const commissionPercent = parseDecimalInput(state.commissionPercent);
    if (!(saleAmount >= 0.01) || !(commissionPercent >= 0.01) || commissionPercent > 1000) return null;
    if (!isRealCalendarDate(state.startDate)) return null;
    const gross = calculateGrossCommission(saleAmount, commissionPercent);
    const fee = parseDecimalInput(state.advanceFeePercent);
    const { feeAmount, net } =
      state.isAdvanced && fee >= 0 && fee < 100
        ? calculateAdvanceAmounts(gross, fee)
        : { feeAmount: 0, net: gross };
    return {
      gross,
      net,
      feeAmount,
      plan: buildInstallmentPlan({ saleAmount, commissionPercent, startMonthKey: monthKeyFromIsoDate(state.startDate) }),
    };
  }, [state]);

  const isEdit = target?.mode === "edit";
  const linkedSale = target?.mode === "create" ? target.sale : undefined;
  const isLinkedToCrm = Boolean(linkedSale) || (target?.mode === "edit" && Boolean(target.entry.leadFinalizedId));

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setState((current) => (current ? { ...current, [key]: value } : current));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state || !target || isSaving) return;
    const result = validateCommissionForm(state);
    setErrors(result.errors);
    if (!result.payload) {
      const firstInvalid = FIELD_ORDER.find((field) => result.errors[field]);
      if (firstInvalid) document.getElementById(FIELD_INPUT_IDS[firstInvalid])?.focus();
      return;
    }

    const saved =
      target.mode === "edit"
        ? await onUpdate(target.entry.id, result.payload)
        : await onCreate({ ...result.payload, leadFinalizedId: linkedSale?.leadFinalizedId ?? null });
    if (saved) onClose();
  }

  return (
    <Sheet open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b p-6 pr-12">
          <SheetTitle>{isEdit ? "Editar comissão" : "Lançar comissão"}</SheetTitle>
          <SheetDescription>
            Cada 100% da comissão vira uma parcela mensal a partir da vigência.
          </SheetDescription>
        </SheetHeader>

        {state ? (
          <form id="commission-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6" noValidate>
            <FieldGroup>
              {isLinkedToCrm ? (
                <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                  <Link2 className="size-4 shrink-0" aria-hidden />
                  Venda vinculada ao CRM. Os dados vieram da venda finalizada.
                </p>
              ) : null}

              <Field data-invalid={Boolean(errors.clientName) || undefined}>
                <FieldLabel htmlFor="commission-client">Cliente</FieldLabel>
                <Input
                  id="commission-client"
                  value={state.clientName}
                  onChange={(event) => update("clientName", event.target.value)}
                  aria-invalid={Boolean(errors.clientName)}
                  autoComplete="off"
                />
                <FieldError>{errors.clientName}</FieldError>
              </Field>

              <Field data-invalid={Boolean(errors.operadora) || undefined}>
                <FieldLabel htmlFor="commission-operadora">Operadora</FieldLabel>
                <Input
                  id="commission-operadora"
                  list="commission-operadora-options"
                  value={state.operadora}
                  onChange={(event) => update("operadora", event.target.value)}
                  aria-invalid={Boolean(errors.operadora)}
                  autoComplete="off"
                />
                <datalist id="commission-operadora-options">
                  {operadoraSuggestions.map((operadora) => (
                    <option key={operadora} value={operadora} />
                  ))}
                </datalist>
                <FieldError>{errors.operadora}</FieldError>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="commission-sdr">SDR</FieldLabel>
                  <Select value={state.sdrId} onValueChange={(value) => update("sdrId", value)}>
                    <SelectTrigger id="commission-sdr" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_SDR}>Sem SDR</SelectItem>
                      {members.map((member) => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>

                <Field data-invalid={Boolean(errors.closerId) || undefined}>
                  <FieldLabel htmlFor="commission-closer">Closer</FieldLabel>
                  <Select value={state.closerId} onValueChange={(value) => update("closerId", value)}>
                    <SelectTrigger id="commission-closer" className="w-full" aria-invalid={Boolean(errors.closerId)}>
                      <SelectValue placeholder="Escolha" />
                    </SelectTrigger>
                    <SelectContent>
                      {members.map((member) => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>{errors.closerId}</FieldError>
                </Field>
              </div>
              <FieldDescription className="-mt-3">SDR e closer são os membros deste time.</FieldDescription>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="commission-origin">Origem</FieldLabel>
                  <Input
                    id="commission-origin"
                    value={state.origin}
                    onChange={(event) => update("origin", event.target.value)}
                    placeholder="Outbound, indicação..."
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="commission-production">Produção</FieldLabel>
                  <Input
                    id="commission-production"
                    value={state.production}
                    onChange={(event) => update("production", event.target.value)}
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={Boolean(errors.saleAmount) || undefined}>
                  <FieldLabel htmlFor="commission-sale">Valor da venda (R$)</FieldLabel>
                  <Input
                    id="commission-sale"
                    inputMode="decimal"
                    value={state.saleAmount}
                    onChange={(event) => update("saleAmount", event.target.value)}
                    aria-invalid={Boolean(errors.saleAmount)}
                  />
                  <FieldError>{errors.saleAmount}</FieldError>
                </Field>
                <Field data-invalid={Boolean(errors.commissionPercent) || undefined}>
                  <FieldLabel htmlFor="commission-percent">Comissão (%)</FieldLabel>
                  <Input
                    id="commission-percent"
                    inputMode="decimal"
                    value={state.commissionPercent}
                    onChange={(event) => update("commissionPercent", event.target.value)}
                    aria-invalid={Boolean(errors.commissionPercent)}
                  />
                  <FieldError>{errors.commissionPercent}</FieldError>
                </Field>
                <Field data-invalid={Boolean(errors.startDate) || undefined} className="sm:col-span-2">
                  <FieldLabel htmlFor="commission-start">Vigência</FieldLabel>
                  <Input
                    id="commission-start"
                    type="date"
                    value={state.startDate}
                    onChange={(event) => update("startDate", event.target.value)}
                    aria-invalid={Boolean(errors.startDate)}
                  />
                  <FieldError>{errors.startDate}</FieldError>
                </Field>
              </div>

              <Field orientation="horizontal" className="items-center justify-between rounded-lg border p-3">
                <div className="flex flex-col gap-0.5">
                  <FieldLabel htmlFor="commission-advanced">Antecipada</FieldLabel>
                  <FieldDescription>A operadora pagou tudo de uma vez, com taxa.</FieldDescription>
                </div>
                <Switch
                  id="commission-advanced"
                  checked={state.isAdvanced}
                  onCheckedChange={(checked) => update("isAdvanced", checked)}
                />
              </Field>

              {state.isAdvanced ? (
                <Field data-invalid={Boolean(errors.advanceFeePercent) || undefined}>
                  <FieldLabel htmlFor="commission-fee">Taxa da antecipação (%)</FieldLabel>
                  <Input
                    id="commission-fee"
                    inputMode="decimal"
                    value={state.advanceFeePercent}
                    onChange={(event) => update("advanceFeePercent", event.target.value)}
                    aria-invalid={Boolean(errors.advanceFeePercent)}
                  />
                  <FieldError>{errors.advanceFeePercent}</FieldError>
                </Field>
              ) : null}

              <Field>
                <FieldLabel htmlFor="commission-notes">Observações</FieldLabel>
                <Textarea
                  id="commission-notes"
                  rows={3}
                  value={state.notes}
                  onChange={(event) => update("notes", event.target.value)}
                />
              </Field>

              <section aria-live="polite" className="flex flex-col gap-3 rounded-lg bg-muted/60 p-4">
                <h3 className="text-sm font-semibold">Prévia das parcelas</h3>
                {preview ? (
                  <>
                    <ol className="flex flex-col gap-1.5 text-sm">
                      {preview.plan.map((item) => (
                        <li key={item.number} className="flex items-center justify-between gap-3 tabular-nums">
                          <span className="text-muted-foreground">
                            {item.number}ª · {formatMonthShort(item.dueMonthKey)} · {formatPercent(item.percent)}
                          </span>
                          <span>{formatBRL(item.amount)}</span>
                        </li>
                      ))}
                    </ol>
                    <div className="flex flex-col gap-1 border-t pt-2 text-sm tabular-nums">
                      <div className="flex justify-between">
                        <span>Comissão bruta</span>
                        <span className="font-semibold">{formatBRL(preview.gross)}</span>
                      </div>
                      {state.isAdvanced ? (
                        <>
                          <div className="flex justify-between text-muted-foreground">
                            <span>Taxa da antecipação</span>
                            <span>-{formatBRL(preview.feeAmount)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Líquido</span>
                            <span className="font-semibold">{formatBRL(preview.net)}</span>
                          </div>
                        </>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Preencha valor, percentual e vigência para ver as parcelas.
                  </p>
                )}
              </section>
            </FieldGroup>
          </form>
        ) : null}

        <SheetFooter className="flex-row justify-end gap-2 border-t p-4">
          <Button type="button" variant="outline" className="h-11" onClick={onClose} disabled={isSaving}>
            Cancelar
          </Button>
          <Button type="submit" form="commission-form" className="h-11" disabled={isSaving || !state}>
            {isSaving ? "Salvando..." : isEdit ? "Salvar" : "Lançar comissão"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
