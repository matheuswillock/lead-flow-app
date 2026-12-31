'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { useParams } from "next/navigation";
import { AlertTriangle, Loader2, Lock, ShieldCheck } from "lucide-react";

import { useCardCheckout } from "@/components/payments/useCardCheckout";
import { installmentAmounts } from "@/app/adesao/[token]/features/utils/adhesionPayment";
import { useOptionalUser } from "@/app/context/UserContext";
import { SelfCheckoutSkeleton } from "@/app/checkout/features/components/SelfCheckoutSkeleton";
import { SelfCheckoutLoadError, SelfCheckoutUnavailable } from "@/app/checkout/features/components/SelfCheckoutStateMessages";
import { CheckoutMobilePayBar } from "@/components/checkout/CheckoutMobilePayBar";
import { CheckoutOrderSummary } from "@/components/checkout/CheckoutOrderSummary";
import { CheckoutPaymentMethod } from "@/components/checkout/CheckoutPaymentMethod";
import { CheckoutPhaseNav } from "@/components/checkout/CheckoutPhaseNav";
import { CheckoutPixPayment } from "@/components/checkout/CheckoutPixPayment";
import { CheckoutStepper } from "@/components/checkout/CheckoutStepper";
import { CheckoutSuccess } from "@/components/checkout/CheckoutSuccess";
import { CheckoutTermsNotice } from "@/components/checkout/CheckoutTermsNotice";
import { isPixExpired } from "@/components/public-checkout/pixExpiry";
import { Button } from "@/components/reui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { formatDocumentInput, maskPhone, unmask } from "@/lib/masks"
import { toast } from "@/components/smoothui/toast"
import {
  firstInvalidBillingPayerField,
  validateBillingPayer,
  type BillingPayer,
  type BillingPayerErrors,
} from "@/lib/billing/billing-payer"
import { useBillingGracePaymentContext } from "../context/BillingGracePaymentContext";
import type {
  BillingGraceAddedUserInput,
  BillingGracePaymentMethod,
  BillingGracePaymentQuote,
} from "../context/BillingGracePaymentTypes";
import {
  BillingGraceCardAnalysis,
  BillingGraceCardDeclined,
  BillingGraceCardForm,
  BillingGraceSection,
} from "./BillingGraceCardPayment";
import {
  BillingGraceBilledItems,
  BillingGraceCycleChoice,
  BillingGraceRevokeDialog,
  applyKeptUsers,
  formatBRL,
  formatPeriod,
  renewalCycleRadioId,
  revokedTeamsOf,
  revokedUsersOf,
  type AddedRenewalTeamDraft,
  type AddedRenewalUserDraft,
} from "./BillingGraceRenewalChoice";
import {
  BILLING_GRACE_PHASE_LABELS,
  PAYMENT_PHASE,
  PAYER_PHASE,
  PLAN_PHASE,
  canOpenPaymentPhase,
  effectiveInstallments,
  paymentCaption,
  paymentSubmitLabel,
  resolveActivePhase,
  resolvePaymentMethod,
} from "../utils/billingGracePhases";

const PAYMENT_METHODS: BillingGracePaymentMethod[] = ["PIX", "CREDIT_CARD"];
const METHOD_LABEL: Record<BillingGracePaymentMethod, string> = { PIX: "PIX", CREDIT_CARD: "Cartão de crédito" };
const SUBMIT_ERROR_ID = "billing-grace-submit-error";

function PageHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="font-display text-3xl leading-tight font-extrabold tracking-[-0.03em] text-foreground md:text-4xl">
        {title}
      </h1>
      <p className="max-w-2xl text-base text-muted-foreground">{description}</p>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-semibold text-foreground [overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
}

/** Pagamento por PIX antes de gerar o QR Code: o envio fica na lateral. */
function BillingGracePixIntro() {
  return (
    <BillingGraceSection
      id="billing-grace-pix-title"
      title="Pagamento por PIX"
      description="Gere o QR Code e pague no app do seu banco. A confirmação chega em segundos e o acesso volta sozinho."
    />
  );
}

/** Prazo inicial: o atual da conta quando ainda é vendido; senão o primeiro da tabela. */
function defaultCycleOf(quote: BillingGracePaymentQuote): string {
  const current = quote.currentCycle?.toLowerCase();
  return quote.cycles.find((cycle) => cycle.cycle === current)?.cycle ?? quote.cycles[0]?.cycle ?? "";
}

/**
 * "Tem certeza?" antes de pagar quando alguém vai perder o acesso. Sem revogação, segue direto.
 * Exceção registrada ao padrão do checkout: a confirmação é regra do negócio da carência.
 */
function useRevokeConfirmation(revokedCount: number) {
  const [isOpen, setIsOpen] = useState(false);
  const resolverRef = useRef<((confirmed: boolean) => void) | null>(null);

  const settle = useCallback((confirmed: boolean) => {
    resolverRef.current?.(confirmed);
    resolverRef.current = null;
    setIsOpen(false);
  }, []);

  const ensureConfirmed = useCallback((): Promise<boolean> => {
    if (revokedCount === 0) return Promise.resolve(true);
    setIsOpen(true);
    return new Promise((resolve) => {
      resolverRef.current = resolve;
    });
  }, [revokedCount]);

  return { isOpen, ensureConfirmed, confirm: () => settle(true), cancel: () => settle(false) };
}

/**
 * Renovação da assinatura pelo master, no visual do checkout em fases: primeiro o prazo e os
 * itens, depois o pagamento. A forma de pagamento, o resumo e o envio ficam na lateral.
 */
export function BillingGracePaymentContainer() {
  const state = useBillingGracePaymentContext();
  const { isLoading, error, quote, payment, load, createPayment, createCardPayment, refreshPayment, resetPayment } = state;
  const card = useCardCheckout(quote?.cardCheckout?.provider ?? null);
  const params = useParams<{ supabaseId: string }>();
  const email = useOptionalUser()?.user?.email ?? null;
  const [now, setNow] = useState(() => Date.now());
  const [requestedMethod, setRequestedMethod] = useState<BillingGracePaymentMethod>("PIX");
  const [phaseIndex, setPhaseIndex] = useState(PLAN_PHASE);
  const [chosenCycle, setChosenCycle] = useState<string | null>(null);
  const [cycleToFocus, setCycleToFocus] = useState<string | null>(null);
  const [removedUserIds, setRemovedUserIds] = useState<ReadonlySet<string>>(() => new Set());
  const [addedUsers, setAddedUsers] = useState<AddedRenewalUserDraft[]>([]);
  const [removedTeamIds, setRemovedTeamIds] = useState<ReadonlySet<string>>(() => new Set());
  const [removedAddonIds, setRemovedAddonIds] = useState<ReadonlySet<string>>(() => new Set());
  const [addedTeams, setAddedTeams] = useState<AddedRenewalTeamDraft[]>([]);
  const [teamValidationError, setTeamValidationError] = useState<string | null>(null);
  const [payerOverride, setPayerOverride] = useState<BillingPayer | null>(null)
  const [payerErrors, setPayerErrors] = useState<BillingPayerErrors>({})
  const addedTeamSeqRef = useRef(0);
  const addedUserSeqRef = useRef(0);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!cycleToFocus) return;
    document.getElementById(renewalCycleRadioId(cycleToFocus))?.focus();
    setCycleToFocus(null);
  }, [cycleToFocus]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const cycle = payment?.cycle ?? chosenCycle ?? (quote ? defaultCycleOf(quote) : "");
  const cycleQuote = quote?.cycles.find((item) => item.cycle === cycle) ?? null;
  // Todos começam mantidos; o master desmarca quem não deve continuar.
  const keptUserIds = (cycleQuote?.accountUsers ?? []).map((user) => user.id).filter((id) => !removedUserIds.has(id));
  const keptTeamIds = (cycleQuote?.accountTeams ?? []).map((team) => team.id).filter((id) => !removedTeamIds.has(id));
  const keptAddonIds = (cycleQuote?.billedAddons ?? []).map((addon) => addon.id).filter((id) => !removedAddonIds.has(id));
  const addedTeamNames = addedTeams.map((team) => team.name.trim());
  const normalizedAddedUsers: BillingGraceAddedUserInput[] = addedUsers.map((user) => ({
    name: user.name.trim(),
    email: user.email.trim().toLowerCase(),
    role: user.role,
  }));
  const teamSelection = {
    keptTeamIds: new Set(keptTeamIds),
    keptAddonIds: new Set(keptAddonIds),
    addedTeamNames,
    addedUsers: normalizedAddedUsers,
  };
  const selected = cycleQuote ? applyKeptUsers(cycleQuote, new Set(keptUserIds), teamSelection) : null;
  const revokedUsers = selected ? revokedUsersOf(selected) : [];
  const revokedTeams = selected ? revokedTeamsOf(selected, teamSelection.keptTeamIds) : [];
  const confirmation = useRevokeConfirmation(revokedUsers.length + revokedTeams.length);

  const canPayByCard = Boolean(quote?.cardCheckout && selected?.cardTotal != null);
  const method = payment?.method ?? resolvePaymentMethod(requestedMethod, canPayByCard);
  const activeIndex = resolveActivePhase(Boolean(payment), phaseIndex);
  const isPaymentPhase = activeIndex === PAYMENT_PHASE;
  const installments = effectiveInstallments(card.installmentsChoice, selected?.maxInstallments ?? 1);
  const isBusy = isLoading || card.isTokenizing;
  const message = teamValidationError ?? card.cardError ?? error;
  const submitLabel = paymentSubmitLabel({ method, isBusy: isLoading, isTokenizing: card.isTokenizing });
  const cardTotal = selected?.cardTotal ?? null;
  const total = payment
    ? payment.amountCents / 100
    : selected
      ? method === "CREDIT_CARD" && cardTotal != null
        ? cardTotal
        : selected.pixTotal
      : null;
  const installmentCaption =
    method === "CREDIT_CARD" && installments > 1 && total != null
      ? `em ${installments}x de ${formatBRL(installmentAmounts(total, installments)[0])}`
      : null;
  const payer = payerOverride ?? quote?.payer ?? { name: "", email: "", taxId: "", cellphone: "" }

  // Erro do envio fica na lateral, que no celular está abaixo da dobra: leva o foco até ele.
  useEffect(() => {
    if (message) document.getElementById(SUBMIT_ERROR_ID)?.scrollIntoView({ block: "center" });
  }, [message]);

  if (payment?.status === "completed") {
    return <CheckoutSuccess variant="renewal" appHref={params?.supabaseId ? `/${params.supabaseId}/dashboard` : "/"} />;
  }
  if (!quote) {
    return error ? <SelfCheckoutLoadError message={error} onRetry={() => void load()} /> : <SelfCheckoutSkeleton />;
  }
  if (quote.cycles.length === 0) return <SelfCheckoutUnavailable />;

  const toggleUser = (userId: string, kept: boolean) => {
    setTeamValidationError(null);
    setRemovedUserIds((current) => {
      const next = new Set(current);
      if (kept) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };
  const addUser = () => {
    setTeamValidationError(null);
    addedUserSeqRef.current += 1;
    setAddedUsers((current) => [
      ...current,
      { key: `new-user-${addedUserSeqRef.current}`, name: "", email: "", role: "operator" },
    ]);
  };
  const changeAddedUser = (key: string, patch: Partial<BillingGraceAddedUserInput>) => {
    setTeamValidationError(null);
    setAddedUsers((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };
  const removeAddedUser = (key: string) => {
    setTeamValidationError(null);
    setAddedUsers((current) => current.filter((item) => item.key !== key));
  };
  const toggleTeam = (teamId: string, kept: boolean) => {
    setTeamValidationError(null);
    setRemovedTeamIds((current) => {
      const next = new Set(current);
      if (kept) next.delete(teamId);
      else next.add(teamId);
      return next;
    });
  };
  const toggleAddon = (addonId: string, kept: boolean) => {
    setTeamValidationError(null);
    setRemovedAddonIds((current) => {
      const next = new Set(current);
      if (kept) next.delete(addonId);
      else next.add(addonId);
      return next;
    });
  };
  const addTeam = () => {
    setTeamValidationError(null);
    addedTeamSeqRef.current += 1;
    setAddedTeams((current) => [...current, { key: `new-team-${addedTeamSeqRef.current}`, name: "" }]);
  };
  const changeAddedTeamName = (key: string, name: string) => {
    setTeamValidationError(null);
    setAddedTeams((current) => current.map((item) => (item.key === key ? { ...item, name } : item)));
  };
  const removeAddedTeam = (key: string) => {
    setTeamValidationError(null);
    setAddedTeams((current) => current.filter((item) => item.key !== key));
  };
  const validateSelectionsBeforeContinue = () => {
    if (addedTeamNames.some((name) => name.length === 0)) {
      setTeamValidationError("Informe o nome de todos os novos times antes de continuar.");
      return false;
    }
    if ((cycleQuote?.accountTeams ?? []).length > 0 && keptTeamIds.length + addedTeamNames.length < 1) {
      setTeamValidationError("Pelo menos 1 time precisa continuar ativo na conta.");
      return false;
    }
    if (selected && !selected.unlimitedUsers) {
      const seenEmails = new Set<string>(
        [email, ...(selected.accountUsers.map((u) => u.email))]
          .filter((value): value is string => Boolean(value))
          .map((value) => value.trim().toLowerCase()),
      );
      for (const user of normalizedAddedUsers) {
        if (!user.name) {
          setTeamValidationError("Informe o nome de todos os novos usuários antes de continuar.");
          return false;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)) {
          setTeamValidationError(`Informe um e-mail válido para ${user.name}.`);
          return false;
        }
        if (seenEmails.has(user.email)) {
          setTeamValidationError(`O e-mail ${user.email} já está na conta ou duplicado na lista.`);
          return false;
        }
        seenEmails.add(user.email);
      }
    }
    setTeamValidationError(null);
    return true;
  };
  const usePix = () => {
    resetPayment();
    setRequestedMethod("PIX");
  };
  const goNext = () => {
    if (activeIndex === PLAN_PHASE) {
      if (validateSelectionsBeforeContinue() && canOpenPaymentPhase(Boolean(selected))) {
        setPhaseIndex(PAYER_PHASE)
      }
      return
    }
    const errors = validateBillingPayer(payer)
    setPayerErrors(errors)
    const invalidField = firstInvalidBillingPayerField(errors)
    if (invalidField) {
      toast.error(errors[invalidField] ?? "Confira os dados do pagador.")
      document.getElementById(`billing-grace-payer-${invalidField}`)?.focus()
      return
    }
    setPhaseIndex(PAYMENT_PHASE)
  };
  const goBack = () => setPhaseIndex(Math.max(PLAN_PHASE, activeIndex - 1));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // O pagamento só começa na fase de pagamento; antes disso, o envio só avança a fase.
    if (!isPaymentPhase) {
      goNext();
      return;
    }
    if (payment || !selected || isBusy) return;
    if (!validateSelectionsBeforeContinue()) return;
    const invalidPayer = validateBillingPayer(payer)
    const invalidPayerField = firstInvalidBillingPayerField(invalidPayer)
    if (invalidPayerField) {
      setPhaseIndex(PAYER_PHASE)
      toast.error("Confira os dados obrigatórios do pagador antes de pagar.")
      document.getElementById(`billing-grace-payer-${invalidPayerField}`)?.focus()
      return
    }
    if (!(await confirmation.ensureConfirmed())) return;
    const effectiveAddedUsers = selected.unlimitedUsers ? [] : normalizedAddedUsers;
    const teamPayload = { keptTeamIds, keptAddonIds, addedTeamNames, addedUsers: effectiveAddedUsers };
    if (method === "PIX") {
      await createPayment(payer, cycle, keptUserIds, teamPayload);
      return;
    }
    const checkout = quote?.cardCheckout;
    if (!checkout) return;
    // O token do cartão vale 60 segundos: só é gerado depois das confirmações.
    const cardToken = await card.tokenizeCard({
      fullName: payer.name,
      email: payer.email,
      cnpj: payer.taxId,
      phone: payer.cellphone,
    });
    if (cardToken) {
      await createCardPayment({
        cycle,
        payer,
        keptUserIds,
        keptTeamIds,
        addedTeamNames,
        addedUsers: effectiveAddedUsers,
        cardToken,
        installments,
      });
    }
  }

  // Prazo que mantém usuários ilimitados (o anual): destino do aviso de quem os perde.
  const keepUnlimitedCycle = quote.cycles.find((item) => item.unlimitedUsers)?.cycle;
  // O aviso some ao escolher esse prazo (e o botão com ele): o foco vai para o prazo escolhido.
  const selectKeepUnlimitedCycle = (target: string) => {
    setChosenCycle(target);
    setCycleToFocus(target);
  };

  const planPhase = (
    <div className="flex flex-col gap-8">
      <BillingGraceCycleChoice
        cycles={quote.cycles.map((item) => applyKeptUsers(item, new Set(keptUserIds), teamSelection))}
        value={cycle}
        disabled={isLoading}
        onChange={setChosenCycle}
      />
      {selected ? (
        <BillingGraceBilledItems
          quote={selected}
          method={method}
          keptUserIds={new Set(keptUserIds)}
          addedUsers={addedUsers}
          keptTeamIds={new Set(keptTeamIds)}
          addedTeams={addedTeams}
          accountAddons={cycleQuote?.billedAddons ?? []}
          keptAddonIds={new Set(keptAddonIds)}
          disabled={isLoading}
          onToggleUser={toggleUser}
          onAddUser={addUser}
          onChangeAddedUser={changeAddedUser}
          onRemoveAddedUser={removeAddedUser}
          onToggleTeam={toggleTeam}
          onAddTeam={addTeam}
          onChangeAddedTeamName={changeAddedTeamName}
          onRemoveAddedTeam={removeAddedTeam}
          onToggleAddon={toggleAddon}
          onKeepUnlimited={keepUnlimitedCycle ? () => selectKeepUnlimitedCycle(keepUnlimitedCycle) : undefined}
        />
      ) : null}
    </div>
  );
  const payerPhase = (
    <section aria-labelledby="billing-grace-payer-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 id="billing-grace-payer-title" className="font-display text-xl leading-snug font-bold tracking-[-0.02em] text-foreground">
          Dados do pagador
        </h2>
        <p className="text-sm text-muted-foreground">
          Esses dados serão usados somente nesta cobrança e não alteram seu cadastro.
        </p>
      </div>
      <FieldGroup className="flex flex-col gap-5">
        {([
          ["name", "Nome completo", payer.name],
          ["email", "E-mail", payer.email],
          ["cellphone", "Telefone", maskPhone(payer.cellphone)],
          ["taxId", "CPF ou CNPJ", formatDocumentInput(payer.taxId)],
        ] as const).map(([field, label, value]) => {
          const inputType = field === "email" ? "email" : "text"
          return (
            <Field key={field} data-invalid={Boolean(payerErrors[field])}>
              <FieldLabel htmlFor={`billing-grace-payer-${field}`}>{label}</FieldLabel>
              <Input
                id={`billing-grace-payer-${field}`}
                name={field}
                type={inputType}
                inputMode={field === "cellphone" ? "tel" : field === "taxId" ? "numeric" : undefined}
                autoComplete={field === "name" ? "name" : field === "email" ? "email" : field === "cellphone" ? "tel" : undefined}
                value={value}
                required
                aria-required="true"
                aria-invalid={Boolean(payerErrors[field])}
                aria-describedby={payerErrors[field] ? `billing-grace-payer-${field}-error` : undefined}
                className="max-lg:h-11"
                onChange={(event) => {
                  const nextValue = field === "cellphone" || field === "taxId"
                    ? unmask(event.target.value)
                    : event.target.value
                  setPayerOverride((current) => ({ ...(current ?? quote.payer), [field]: nextValue }))
                  setPayerErrors((current) => ({ ...current, [field]: undefined }))
                }}
              />
              {payerErrors[field] ? (
                <p id={`billing-grace-payer-${field}-error`} className="text-sm text-destructive">
                  {payerErrors[field]}
                </p>
              ) : null}
            </Field>
          )
        })}
      </FieldGroup>
    </section>
  )

  // Resultado do pagamento já iniciado (PIX gerado, cartão em análise ou recusado).
  const paymentPhase = (() => {
    if (payment?.method === "CREDIT_CARD") {
      return payment.status === "failed" ? (
        <BillingGraceCardDeclined reason={payment.failureReason} onRetry={resetPayment} onUsePix={usePix} />
      ) : (
        <BillingGraceCardAnalysis />
      );
    }
    if (payment) {
      const instructions = payment.paymentInstructions;
      if (!instructions?.brCode) return <BillingGracePixIntro />;
      return (
        <CheckoutPixPayment
          pix={{
            payload: instructions.brCode,
            encodedImage: instructions.brCodeBase64 ?? "",
            expirationDate: instructions.expiresAt ?? null,
          }}
          email={payer.email}
          now={now}
          isExpired={isPixExpired(instructions.expiresAt, now)}
          isValidating={false}
          isRegenerating={isLoading}
          onValidate={() => void refreshPayment()}
          onRegenerate={() =>
            void createPayment(payer, payment.cycle ?? "", keptUserIds, {
              keptTeamIds,
              addedTeamNames,
              addedUsers: selected?.unlimitedUsers ? [] : normalizedAddedUsers,
            })
          }
        />
      );
    }
    if (method === "CREDIT_CARD" && quote.cardCheckout && selected?.cardTotal != null) {
      return (
        <BillingGraceCardForm
          cardFieldRef={card.cardFieldRef}
          provider={quote.cardCheckout.provider}
          publicKey={quote.cardCheckout.publicKey}
          amount={selected.cardTotal}
          maxInstallments={selected.maxInstallments}
          installments={installments}
          disabled={isBusy}
          onInstallmentsChange={card.setInstallmentsChoice}
        />
      );
    }
    return <BillingGracePixIntro />;
  })();

  const canSubmit = isPaymentPhase && !payment && Boolean(selected);

  return (
    <div className="flex w-full flex-col gap-8">
      <PageHeading
        title="Renove sua assinatura"
        description="Pague por PIX ou cartão para manter o acesso da sua equipe."
      />
      <form
        onSubmit={handleSubmit}
        noValidate
        className="relative grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]"
      >
        <div className="flex min-w-0 flex-col gap-6">
          <CheckoutStepper labels={BILLING_GRACE_PHASE_LABELS} currentIndex={activeIndex}>
            {isPaymentPhase ? paymentPhase : activeIndex === PAYER_PHASE ? payerPhase : planPhase}
          </CheckoutStepper>

          {payment ? null : (
            <CheckoutPhaseNav
              onBack={isPaymentPhase ? goBack : undefined}
              onNext={isPaymentPhase ? undefined : goNext}
              disabled={isBusy || !selected}
            />
          )}
        </div>

        <aside aria-label="Resumo do pedido" className="lg:sticky lg:top-6">
          <CheckoutOrderSummary
            footer={
              <>
                {message ? (
                  <p id={SUBMIT_ERROR_ID} role="alert" className="flex items-start gap-2 text-sm text-destructive">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {message}
                  </p>
                ) : null}
                {canSubmit ? <CheckoutTermsNotice /> : null}
                {canSubmit ? (
                  // No celular o envio fica na barra fixa, junto com o total.
                  <Button type="submit" size="lg" className="w-full max-lg:hidden" disabled={isBusy} aria-busy={isBusy}>
                    {isBusy ? <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden /> : null}
                    {submitLabel}
                  </Button>
                ) : null}
                <p className="flex items-center justify-center gap-1.5 text-center text-sm text-muted-foreground">
                  <Lock className="size-3.5 shrink-0" aria-hidden />
                  {method === "CREDIT_CARD"
                    ? "Seus dados do cartão são enviados com segurança e não ficam salvos conosco."
                    : "O QR Code vale por tempo limitado. O acesso volta sozinho após a confirmação."}
                </p>
              </>
            }
          >
            {canPayByCard && selected ? (
              <CheckoutPaymentMethod
                methods={PAYMENT_METHODS}
                value={method}
                pixTotal={selected.planPixTotal}
                cardTotal={selected.planCardTotal ?? selected.planPixTotal}
                pixSavings={Math.max(
                  0,
                  Math.round(((selected.planCardTotal ?? selected.planPixTotal) - selected.planPixTotal) * 100) / 100,
                )}
                maxInstallments={selected.maxInstallments}
                disabled={isBusy || Boolean(payment)}
                onChange={setRequestedMethod}
              />
            ) : null}

            <dl className="flex flex-col gap-2.5 rounded-xl bg-muted/50 p-4 text-sm">
              <SummaryRow label="Plano" value={selected ? selected.label : "—"} />
              {selected ? <SummaryRow label="Período" value={formatPeriod(selected)} /> : null}
              {selected ? (
                <SummaryRow
                  label="Valor do plano"
                  value={formatBRL(
                    method === "CREDIT_CARD" && selected.planCardTotal != null
                      ? selected.planCardTotal
                      : selected.planPixTotal,
                  )}
                />
              ) : null}
              {selected && selected.extraUsersTotal > 0 ? (
                <SummaryRow
                  label={`Usuários adicionais (${selected.billedUsers.length})`}
                  value={`+ ${formatBRL(selected.extraUsersTotal)}`}
                />
              ) : null}
              {selected && selected.extraTeamsTotal > 0 ? (
                <SummaryRow
                  label={`Times adicionais (${selected.billedTeams.length})`}
                  value={`+ ${formatBRL(selected.extraTeamsTotal)}`}
                />
              ) : null}
              {selected && (selected.billedAddons?.length ?? 0) > 0
                ? selected.billedAddons!.map((addon) => (
                    <SummaryRow
                      key={addon.id}
                      label={addon.label}
                      value={`+ ${formatBRL(addon.monthlyPrice * selected.months)}`}
                    />
                  ))
                : null}
              <SummaryRow label="Forma de pagamento" value={METHOD_LABEL[method]} />
            </dl>

            <div className="flex flex-col gap-1 border-t border-border pt-3">
              <div className="flex items-end justify-between gap-4">
                <span className="text-sm font-semibold text-foreground">Total</span>
                <span className="font-display text-[28px] leading-none font-extrabold tracking-[-0.03em] text-foreground tabular-nums">
                  {total == null ? "—" : formatBRL(total)}
                </span>
              </div>
              {installmentCaption ? (
                <p className="text-right text-xs text-muted-foreground tabular-nums">{installmentCaption}</p>
              ) : null}
            </div>
          </CheckoutOrderSummary>
        </aside>

        {/* Celular: total e ação sempre à vista. Nas fases intermediárias a ação é Continuar. */}
        {payment || !selected || total == null ? null : (
          <CheckoutMobilePayBar
            total={total}
            caption={paymentCaption(method, installments)}
            label={isPaymentPhase ? submitLabel : "Continuar"}
            isBusy={isBusy}
            disabled={isBusy}
            onContinue={isPaymentPhase ? undefined : goNext}
          />
        )}
      </form>

      <BillingGraceRevokeDialog
        revokedUsers={revokedUsers}
        revokedTeams={revokedTeams}
        open={confirmation.isOpen}
        onOpenChange={(open) => {
          if (!open) confirmation.cancel();
        }}
        onConfirm={confirmation.confirm}
      />

      <footer className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border pt-6 text-sm text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-2 font-medium text-foreground">
            <ShieldCheck className="size-4 text-primary" aria-hidden />
            Ambiente seguro
          </span>
          {quote.paymentProvider ? (
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Processado por</span>
              {quote.paymentProvider.logoUrl ? (
                <Image
                  src={quote.paymentProvider.logoUrl}
                  alt={quote.paymentProvider.logoAlt ?? quote.paymentProvider.label}
                  width={88}
                  height={20}
                  className="h-5 w-auto object-contain"
                  unoptimized
                />
              ) : null}
              <span className="font-medium text-foreground">{quote.paymentProvider.label}</span>
            </span>
          ) : null}
        </div>
        <span>
          Cobrado por <span className="font-semibold text-foreground">Corretor Studio</span>
        </span>
      </footer>
    </div>
  );
}
