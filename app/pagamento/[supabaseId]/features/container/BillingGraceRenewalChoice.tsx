'use client';

import { AlertTriangle, Infinity as InfinityIcon, Info, Layers, Plus, Trash2, UserRound } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/reui/alert-dialog";
import { Button } from "@/components/reui/button";
import { Input } from "@/components/reui/input";
import { RadioGroup, RadioGroupItem } from "@/components/reui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select";
import { cn } from "@/lib/utils";
import type { BillingGraceAddedUserInput, BillingGraceCycleQuote } from "../context/BillingGracePaymentTypes";
import { resolveUnlimitedLossNotice, type UnlimitedLossNotice } from "../utils/billingGraceUnlimitedLoss";

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const DATE = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });

export const formatBRL = (value: number) => BRL.format(value);
export const formatPeriod = (quote: Pick<BillingGraceCycleQuote, "periodStart" | "periodEnd">) =>
  `${DATE.format(new Date(quote.periodStart))} a ${DATE.format(new Date(quote.periodEnd))}`;

/** Id do botão de escolha de um prazo; permite devolver o foco a ele quando outro controle o seleciona. */
export const renewalCycleRadioId = (cycle: string) => `renewal-cycle-radio-${cycle}`;

/** Prazo da renovação: cada opção mostra o total no PIX e o equivalente por mês. */
export function BillingGraceCycleChoice({ cycles, value, disabled, onChange }: {
  cycles: BillingGraceCycleQuote[]
  value: string
  disabled: boolean
  onChange: (cycle: string) => void
}) {
  return (
    <section aria-labelledby="renewal-cycle-title" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="renewal-cycle-title" className="font-display text-xl leading-tight font-extrabold tracking-[-0.02em] text-foreground">Período do plano</h2>
        <p className="text-sm text-muted-foreground">
          O novo período começa no seu último vencimento. Com atraso maior que o período escolhido, começa no dia do pagamento.
        </p>
      </div>
      <RadioGroup
        aria-labelledby="renewal-cycle-title"
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        className="grid-cols-1 gap-2.5 sm:grid-cols-2"
      >
        {cycles.map((quote) => {
          const selected = quote.cycle === value;
          const labelId = `renewal-cycle-${quote.cycle}`;
          const displayTotal = quote.planPixTotal;
          return (
            <div
              key={quote.cycle}
              className={cn(
                "relative flex min-w-0 flex-col gap-1 rounded-xl border bg-card px-4 py-3.5 transition-colors duration-[var(--motion-duration-base)]",
                selected ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:border-primary/40",
                disabled && "opacity-60",
              )}
            >
              <span className="flex items-baseline justify-between gap-3">
                <span id={labelId} className="text-sm font-semibold text-foreground">{quote.label}</span>
                <span className="font-display text-base font-bold tracking-[-0.01em] text-foreground tabular-nums">
                  {formatBRL(displayTotal)}
                </span>
              </span>
              <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-muted-foreground">
                <span>{formatPeriod(quote)}</span>
                {quote.months > 1 ? <span className="tabular-nums">{formatBRL(displayTotal / quote.months)}/mês</span> : null}
              </span>
              {quote.unlimitedUsers ? (
                <span className="mt-1 inline-flex w-fit items-center gap-1 text-xs font-semibold text-semantic-success">
                  <InfinityIcon className="size-3.5" aria-hidden />
                  Usuários ilimitados
                </span>
              ) : quote.losesUnlimitedUsers && quote.billedUsers.length > 0 && quote.extraUsersTotal > 0 ? (
                <span className="mt-1 text-xs text-muted-foreground tabular-nums">
                  Inclui {formatBRL(quote.extraUsersTotal)} de usuários adicionais
                </span>
              ) : null}
              <RadioGroupItem
                id={renewalCycleRadioId(quote.cycle)}
                value={quote.cycle}
                aria-labelledby={labelId}
                className="absolute inset-0 aspect-auto size-full rounded-xl border-0 text-transparent disabled:cursor-not-allowed"
              />
            </div>
          );
        })}
      </RadioGroup>
    </section>
  );
}

function ChargeGroup({ icon, title, total, children }: {
  icon: React.ReactNode
  title: string
  total: number
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="flex items-center gap-2 font-semibold text-foreground">{icon}{title}</span>
        <span className="font-semibold text-foreground tabular-nums">{formatBRL(total)}</span>
      </div>
      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">{children}</ul>
    </div>
  );
}

const ROLE_LABEL: Record<string, string> = { manager: "Manager", backoffice: "Backoffice", operator: "Operador" };

export type AddedRenewalTeamDraft = {
  key: string
  name: string
}

export type AddedRenewalUserDraft = BillingGraceAddedUserInput & {
  key: string
}

/**
 * Valores do prazo com os usuários e times escolhidos pelo master. O servidor recalcula o mesmo
 * valor ao gerar a cobrança; aqui é só para a tela acompanhar a escolha.
 */
export function applyKeptUsers(
  quote: BillingGraceCycleQuote,
  keptUserIds: ReadonlySet<string>,
  selection?: {
    keptTeamIds: ReadonlySet<string>
    keptAddonIds?: ReadonlySet<string>
    addedTeamNames: readonly string[]
    addedUsers?: readonly BillingGraceAddedUserInput[]
  },
): BillingGraceCycleQuote {
  const round = (value: number) => Math.round(value * 100) / 100;

  const keptBilledUsers = quote.unlimitedUsers
    ? []
    : (quote.accountUsers ?? []).filter((user) => keptUserIds.has(user.id));
  const addedBilledUsers = quote.unlimitedUsers
    ? []
    : (selection?.addedUsers ?? []).map((user, index) => ({
        id: `new-user-${index}`,
        name: user.name.trim() || "Novo usuário",
        email: user.email.trim(),
        role: user.role,
      }));
  const billedUsers = quote.unlimitedUsers ? quote.billedUsers : [...keptBilledUsers, ...addedBilledUsers];
  // extraUserPrice é o valor mensal do usuário: cobra-se vezes os meses do prazo.
  const extraUsersTotal = quote.unlimitedUsers
    ? quote.extraUsersTotal
    : round(billedUsers.length * quote.extraUserPrice * quote.months);

  const accountTeams = quote.accountTeams ?? [];
  const keptTeams = selection
    ? accountTeams.filter((team) => selection.keptTeamIds.has(team.id))
    : accountTeams;
  const addedTeams = (selection?.addedTeamNames ?? []).map((name) => ({ name: name.trim() || "Novo time" }));
  const billedTeams = accountTeams.length > 0 || (selection?.addedTeamNames?.length ?? 0) > 0
    ? [...keptTeams, ...addedTeams].slice(1)
    : quote.billedTeams;
  const extraTeamsTotal = round(billedTeams.length * quote.extraTeamPrice);

  const keptTeamIdsSet = new Set(keptTeams.map((team) => team.id));
  const billedAddons = (quote.billedAddons ?? []).filter(
    (addon) =>
      keptTeamIdsSet.has(addon.teamId) &&
      (!selection?.keptAddonIds || selection.keptAddonIds.has(addon.id)),
  );
  const addonsTotal = round(
    billedAddons.reduce((sum, addon) => sum + addon.monthlyPrice * quote.months, 0),
  );

  const difference = round(
    (extraUsersTotal - quote.extraUsersTotal)
      + (extraTeamsTotal - quote.extraTeamsTotal)
      + (addonsTotal - (quote.addonsTotal ?? 0)),
  );
  return {
    ...quote,
    billedUsers,
    billedTeams,
    extraUsersTotal,
    extraTeamsTotal,
    billedAddons,
    addonsTotal,
    pixTotal: round(quote.pixTotal + difference),
    cardTotal: quote.cardTotal == null ? null : round(quote.cardTotal + difference),
  };
}

/** Uma linha por time ativo no CRM: marcado segue ativo; desmarcado é desativado ao confirmar. */
function KeepTeamRow({ team, isIncluded, canUncheck, price, kept, disabled, onToggle }: {
  team: BillingGraceCycleQuote["accountTeams"][number]
  isIncluded: boolean
  canUncheck: boolean
  price: number
  kept: boolean
  disabled: boolean
  onToggle: (kept: boolean) => void
}) {
  const inputId = `renewal-keep-team-${team.id}`;
  const checkboxDisabled = disabled || (kept && !canUncheck);
  return (
    <li className={cn("flex items-start gap-3 px-4 py-3 text-sm", !kept && "bg-muted/40")}>
      <input
        id={inputId}
        type="checkbox"
        checked={kept}
        disabled={checkboxDisabled}
        onChange={(event) => onToggle(event.target.checked)}
        className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed"
      />
      <label htmlFor={inputId} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-x-2 font-medium text-foreground [overflow-wrap:anywhere]">
          {team.name}
          {kept && isIncluded ? (
            <span className="text-xs font-normal text-muted-foreground">Incluído no plano</span>
          ) : null}
        </span>
        {!kept ? (
          <span className="text-xs font-medium text-destructive">Será desativado quando o pagamento for confirmado</span>
        ) : !canUncheck ? (
          <span className="text-xs text-muted-foreground">Pelo menos 1 time permanece ativo na conta</span>
        ) : null}
      </label>
      <span className={cn("shrink-0 tabular-nums", kept ? "text-muted-foreground" : "text-muted-foreground line-through")}>
        {kept && isIncluded ? "Incluído" : formatBRL(price)}
      </span>
    </li>
  );
}

/** Uma linha por usuário: marcado segue na conta e é cobrado; desmarcado sai ao confirmar o pagamento. */
function KeepUserRow({ user, price, kept, disabled, onToggle }: {
  user: BillingGraceCycleQuote["accountUsers"][number]
  price: number
  kept: boolean
  disabled: boolean
  onToggle: (kept: boolean) => void
}) {
  const inputId = `renewal-keep-${user.id}`;
  return (
    <li className={cn("flex items-start gap-3 px-4 py-3 text-sm", !kept && "bg-muted/40")}>
      <input
        id={inputId}
        type="checkbox"
        checked={kept}
        disabled={disabled}
        onChange={(event) => onToggle(event.target.checked)}
        className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed"
      />
      <label htmlFor={inputId} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-x-2 font-medium text-foreground [overflow-wrap:anywhere]">
          {user.name}
          <span className="text-xs font-normal text-muted-foreground">{ROLE_LABEL[user.role] ?? "Usuário"}</span>
        </span>
        <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{user.email}</span>
        {kept ? null : (
          <span className="text-xs font-medium text-destructive">Perde o acesso quando o pagamento for confirmado</span>
        )}
      </label>
      <span className={cn("shrink-0 tabular-nums", kept ? "text-muted-foreground" : "text-muted-foreground line-through")}>
        {formatBRL(price)}
      </span>
    </li>
  );
}

const ONLY_ANNUAL_INCLUDES_UNLIMITED = "Só o plano anual inclui usuários ilimitados.";

function LossNoticeText({ notice }: { notice: UnlimitedLossNotice }) {
  if (notice.kind === "no_extra_users") {
    return <>{`${ONLY_ANNUAL_INCLUDES_UNLIMITED} Como você não tem usuários adicionais, não há cobrança extra agora. Quem você adicionar depois será cobrado por usuário.`}</>;
  }
  if (notice.kind === "all_removed") {
    return <>{`${ONLY_ANNUAL_INCLUDES_UNLIMITED} Com todos os usuários adicionais desmarcados, nada é cobrado por eles, e eles perdem o acesso quando o pagamento for confirmado.`}</>;
  }
  const who = notice.userCount === 1 ? "1 usuário adicional passa a ser cobrado" : `${notice.userCount} usuários adicionais passam a ser cobrados`;
  // No mensal o total do prazo é o próprio valor do mês; repetir os dois só confunde.
  const isMonthly = notice.months === 1;
  return (
    <>
      {`${ONLY_ANNUAL_INCLUDES_UNLIMITED} Neste prazo, ${who}: ${formatBRL(notice.monthlyPrice)} por usuário${isMonthly ? "" : " por mês"}, `}
      <strong className="font-semibold text-foreground tabular-nums">{formatBRL(notice.periodTotal)}</strong>
      {isMonthly ? " por mês." : ` nos ${notice.months} meses.`}
    </>
  );
}

/**
 * Quem estava no anual tinha usuários ilimitados. Ao escolher outro prazo, a tela diz o que muda e
 * quanto passa a custar, e oferece voltar ao anual. Com valor a pagar usa o tom de atenção; sem
 * valor (conta sem usuários adicionais, todos desmarcados) é só informativo.
 */
function BillingGraceUnlimitedLossNotice({ notice, disabled, onKeepUnlimited }: {
  notice: UnlimitedLossNotice | null
  disabled: boolean
  onKeepUnlimited?: () => void
}) {
  if (!notice) return null;
  const charged = notice.kind === "charged";
  const Icon = charged ? AlertTriangle : Info;
  return (
    <div
      role="status"
      className={cn(
        "flex flex-col gap-3 rounded-xl border px-4 py-3 text-sm text-foreground",
        charged
          ? "border-semantic-warning-border bg-semantic-warning-surface"
          : "border-semantic-info-border bg-semantic-info-surface",
      )}
    >
      <div className="flex items-start gap-2">
        <Icon
          className={cn(
            "mt-0.5 size-4 shrink-0",
            // O tom puro do token não chega a 3:1 sobre a superfície clara: mistura com o primeiro plano.
            charged
              ? "text-[color-mix(in_oklab,var(--semantic-warning)_55%,var(--foreground))]"
              : "text-[color-mix(in_oklab,var(--semantic-info)_55%,var(--foreground))]",
          )}
          aria-hidden
        />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-semibold">Você deixa de ter usuários ilimitados</p>
          <p className="text-pretty text-foreground/80 [overflow-wrap:anywhere]">
            <LossNoticeText notice={notice} />
          </p>
        </div>
      </div>
      {onKeepUnlimited ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={onKeepUnlimited}
          className="h-auto min-h-8 w-full whitespace-normal py-1.5 max-lg:min-h-11 sm:w-fit"
        >
          <InfinityIcon className="size-4" aria-hidden />
          Manter usuários ilimitados (plano anual)
        </Button>
      ) : null}
    </div>
  );
}

function KeepAddonRow({
  addon,
  months,
  kept,
  teamKept,
  disabled,
  onToggle,
}: {
  addon: NonNullable<BillingGraceCycleQuote["billedAddons"]>[number]
  months: number
  kept: boolean
  teamKept: boolean
  disabled: boolean
  onToggle: (kept: boolean) => void
}) {
  const inputId = `renewal-keep-addon-${addon.id}`;
  const effectiveKept = kept && teamKept;
  const checkboxDisabled = disabled || !teamKept;
  const total = Math.round(addon.monthlyPrice * months * 100) / 100;
  return (
    <li className={cn("flex items-start gap-3 px-4 py-3 text-sm", !effectiveKept && "bg-muted/40")}>
      <input
        id={inputId}
        type="checkbox"
        checked={effectiveKept}
        disabled={checkboxDisabled}
        onChange={(event) => onToggle(event.target.checked)}
        className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed"
      />
      <label htmlFor={inputId} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5">
        <span className="font-medium text-foreground [overflow-wrap:anywhere]">{addon.label}</span>
        <span className="text-xs text-muted-foreground">
          Time: {addon.teamName} · {formatBRL(addon.monthlyPrice)}/mês × {months}{" "}
          {months === 1 ? "mês" : "meses"}
        </span>
        {!teamKept ? (
          <span className="text-xs font-medium text-destructive">
            Desativado com a remoção do time
          </span>
        ) : !kept ? (
          <span className="text-xs font-medium text-destructive">
            Será cancelado quando o pagamento for confirmado
          </span>
        ) : null}
      </label>
      <span
        className={cn(
          "shrink-0 font-medium tabular-nums",
          effectiveKept ? "text-foreground" : "text-muted-foreground line-through",
        )}
      >
        {formatBRL(total)}
      </span>
    </li>
  );
}

/**
 * Tudo o que entra na renovação, pelo nome: o plano, cada usuário adicional (nome e e-mail) e
 * cada time adicional. Quando o prazo tem ilimitado, os usuários aparecem como incluídos.
 */
export function BillingGraceBilledItems({
  quote,
  method = "PIX",
  keptUserIds,
  addedUsers,
  keptTeamIds,
  addedTeams,
  accountAddons = [],
  keptAddonIds,
  disabled,
  onToggleUser,
  onAddUser,
  onChangeAddedUser,
  onRemoveAddedUser,
  onToggleTeam,
  onAddTeam,
  onChangeAddedTeamName,
  onRemoveAddedTeam,
  onToggleAddon,
  onKeepUnlimited,
}: {
  quote: BillingGraceCycleQuote
  method?: "PIX" | "CREDIT_CARD"
  keptUserIds: ReadonlySet<string>
  addedUsers: AddedRenewalUserDraft[]
  keptTeamIds: ReadonlySet<string>
  addedTeams: AddedRenewalTeamDraft[]
  accountAddons?: NonNullable<BillingGraceCycleQuote["billedAddons"]>
  keptAddonIds?: ReadonlySet<string>
  disabled: boolean
  onToggleUser: (userId: string, kept: boolean) => void
  onAddUser: () => void
  onChangeAddedUser: (key: string, patch: Partial<BillingGraceAddedUserInput>) => void
  onRemoveAddedUser: (key: string) => void
  onToggleTeam: (teamId: string, kept: boolean) => void
  onAddTeam: () => void
  onChangeAddedTeamName: (key: string, name: string) => void
  onRemoveAddedTeam: (key: string) => void
  onToggleAddon?: (addonId: string, kept: boolean) => void
  /** Seleciona o prazo que mantém usuários ilimitados; ausente quando não há esse prazo. */
  onKeepUnlimited?: () => void
}) {
  const accountTeams = quote.accountTeams ?? [];
  const keptTeams = accountTeams.filter((team) => keptTeamIds.has(team.id));
  const includedExistingTeamId = keptTeams[0]?.id ?? null;
  const totalActiveTeamsAfterRenewal = keptTeams.length + addedTeams.length;
  const canUncheckKeptTeam = totalActiveTeamsAfterRenewal > 1;
  const userPeriodPrice = Math.round(quote.extraUserPrice * quote.months * 100) / 100;
  const totalUsersAfterRenewal = quote.billedUsers.length;

  return (
    <section aria-labelledby="renewal-items-title" className="flex flex-col gap-5 border-t border-border pt-6">
      <div className="flex flex-col gap-1">
        <h2 id="renewal-items-title" className="font-display text-xl leading-tight font-extrabold tracking-[-0.02em] text-foreground">
          O que está sendo renovado
        </h2>
        <p className="text-sm text-muted-foreground">Plano {quote.label.toLowerCase()} com 1 usuário e 1 time incluídos.</p>
      </div>

      <div className="flex items-baseline justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm">
        <span className="font-semibold text-foreground">Plano {quote.label}</span>
        <span className="font-semibold text-foreground tabular-nums">
          {formatBRL(
            method === "CREDIT_CARD" && quote.planCardTotal != null
              ? quote.planCardTotal
              : quote.planPixTotal,
          )}
        </span>
      </div>

      {quote.unlimitedUsers ? (
        <p className="flex items-start gap-2 rounded-xl border border-semantic-success-border bg-semantic-success-surface px-4 py-3 text-sm text-foreground">
          <InfinityIcon className="mt-0.5 size-4 shrink-0 text-semantic-success" aria-hidden />
          Usuários ilimitados incluídos neste prazo, sem cobrança por usuário.
        </p>
      ) : (
        <>
          <BillingGraceUnlimitedLossNotice
            notice={resolveUnlimitedLossNotice(quote)}
            disabled={disabled}
            onKeepUnlimited={onKeepUnlimited}
          />
          <div className="flex flex-col gap-3">
            <ChargeGroup
              icon={<UserRound className="size-4 text-primary" aria-hidden />}
              title={`Usuários adicionais (${totalUsersAfterRenewal})`}
              total={quote.extraUsersTotal}
            >
              {quote.accountUsers.length === 0 && addedUsers.length === 0 ? (
                <li className="px-4 py-3 text-sm text-muted-foreground">
                  Nenhum usuário adicional ativo além do master.
                </li>
              ) : null}
              {quote.accountUsers.map((user) => (
                <KeepUserRow
                  key={user.id}
                  user={user}
                  price={userPeriodPrice}
                  kept={keptUserIds.has(user.id)}
                  disabled={disabled}
                  onToggle={(kept) => onToggleUser(user.id, kept)}
                />
              ))}
              {addedUsers.map((user, index) => (
                <li key={user.key} className="flex flex-col gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center">
                  <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_120px]">
                    <Input
                      value={user.name}
                      disabled={disabled}
                      onChange={(event) => onChangeAddedUser(user.key, { name: event.target.value })}
                      placeholder="Nome completo"
                      aria-label={`Nome do novo usuário ${index + 1}`}
                      className="h-9"
                    />
                    <Input
                      type="email"
                      value={user.email}
                      disabled={disabled}
                      onChange={(event) => onChangeAddedUser(user.key, { email: event.target.value })}
                      placeholder="E-mail de acesso"
                      aria-label={`E-mail do novo usuário ${index + 1}`}
                      className="h-9"
                    />
                    <Select
                      value={user.role}
                      disabled={disabled}
                      onValueChange={(value) =>
                        onChangeAddedUser(user.key, { role: value === "manager" ? "manager" : "operator" })
                      }
                    >
                      <SelectTrigger aria-label={`Papel do novo usuário ${index + 1}`} className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="operator">Operador</SelectItem>
                        <SelectItem value="manager">Manager</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <span className="shrink-0 text-muted-foreground tabular-nums">{formatBRL(userPeriodPrice)}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={disabled}
                      onClick={() => onRemoveAddedUser(user.key)}
                      aria-label={`Remover novo usuário ${user.name || index + 1}`}
                      className="size-8 shrink-0 text-muted-foreground hover:text-destructive max-lg:size-11"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </li>
              ))}
            </ChargeGroup>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={onAddUser}
              className="w-fit max-lg:min-h-11"
            >
              <Plus className="size-4" data-icon="inline-start" aria-hidden />
              Adicionar usuário
            </Button>
          </div>
        </>
      )}

      <div className="flex flex-col gap-3">
        <ChargeGroup
          icon={<Layers className="size-4 text-primary" aria-hidden />}
          title={`Times ativos no CRM (${totalActiveTeamsAfterRenewal} ${totalActiveTeamsAfterRenewal === 1 ? "time" : "times"})`}
          total={quote.extraTeamsTotal}
        >
          {accountTeams.map((team) => (
            <KeepTeamRow
              key={team.id}
              team={team}
              isIncluded={team.id === includedExistingTeamId}
              canUncheck={canUncheckKeptTeam}
              price={quote.extraTeamPrice}
              kept={keptTeamIds.has(team.id)}
              disabled={disabled}
              onToggle={(kept) => onToggleTeam(team.id, kept)}
            />
          ))}
          {addedTeams.map((team, index) => {
            const isIncluded = !includedExistingTeamId && index === 0;
            return (
              <li key={team.key} className="flex items-center gap-3 px-4 py-3 text-sm">
                <Input
                  value={team.name}
                  disabled={disabled}
                  onChange={(event) => onChangeAddedTeamName(team.key, event.target.value)}
                  placeholder="Nome do novo time (ex.: Time Comercial)"
                  aria-label={`Nome do novo time ${index + 1}`}
                  className="h-9 min-w-0 flex-1"
                />
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {isIncluded ? "Incluído" : formatBRL(quote.extraTeamPrice)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={disabled}
                  onClick={() => onRemoveAddedTeam(team.key)}
                  aria-label={`Remover novo time ${team.name || index + 1}`}
                  className="size-8 shrink-0 text-muted-foreground hover:text-destructive max-lg:size-11"
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </li>
            );
          })}
        </ChargeGroup>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={onAddTeam}
          className="w-fit max-lg:min-h-11"
        >
          <Plus className="size-4" data-icon="inline-start" aria-hidden />
          Adicionar time
        </Button>
      </div>

      {accountAddons.length > 0 ? (
        <ChargeGroup
          icon={<Layers className="size-4 text-primary" aria-hidden />}
          title={`Adicionais ativos (${quote.billedAddons?.length ?? 0})`}
          total={quote.addonsTotal ?? 0}
        >
          {accountAddons.map((addon) => (
            <KeepAddonRow
              key={addon.id}
              addon={addon}
              months={quote.months}
              kept={!keptAddonIds || keptAddonIds.has(addon.id)}
              teamKept={keptTeamIds.has(addon.teamId)}
              disabled={disabled}
              onToggle={(kept) => onToggleAddon?.(addon.id, kept)}
            />
          ))}
        </ChargeGroup>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Cada usuário adicional é cobrado por mês ({formatBRL(quote.extraUserPrice)}) durante os {quote.months}{" "}
        {quote.months === 1 ? "mês" : "meses"} do prazo; os times têm preço único pelo prazo inteiro (1 time incluído no plano).
        Desmarque usuários ou times que não devem continuar: a alteração é aplicada quando o pagamento for confirmado.
      </p>
    </section>
  );
}

/** Usuários adicionais desmarcados: perdem o acesso quando o pagamento confirmar. */
export function revokedUsersOf(quote: BillingGraceCycleQuote): BillingGraceCycleQuote["accountUsers"] {
  if (quote.unlimitedUsers) return [];
  const kept = new Set(quote.billedUsers.map((user) => user.id));
  return quote.accountUsers.filter((user) => !kept.has(user.id));
}

/** Times desmarcados pelo master: serão desativados no CRM quando o pagamento confirmar. */
export function revokedTeamsOf(
  quote: Pick<BillingGraceCycleQuote, "accountTeams">,
  keptTeamIds: ReadonlySet<string>,
): BillingGraceCycleQuote["accountTeams"] {
  return (quote.accountTeams ?? []).filter((team) => !keptTeamIds.has(team.id));
}

/** "Tem certeza?" antes de pagar quando alguém vai perder o acesso ou algum time será desativado. */
export function BillingGraceRevokeDialog({ revokedUsers, revokedTeams, open, onOpenChange, onConfirm }: {
  revokedUsers: BillingGraceCycleQuote["accountUsers"]
  revokedTeams: BillingGraceCycleQuote["accountTeams"]
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}) {
  const userCount = revokedUsers.length;
  const teamCount = revokedTeams.length;
  const title = (() => {
    if (userCount > 0 && teamCount > 0) {
      return "Confirmar remoção de acessos e times?";
    }
    if (teamCount > 0) {
      return `Desativar ${teamCount === 1 ? "1 time" : `${teamCount} times`} na renovação?`;
    }
    return `Remover o acesso de ${userCount === 1 ? "1 pessoa" : `${userCount} pessoas`}?`;
  })();

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            Quando o pagamento for confirmado, as alterações abaixo serão aplicadas na conta.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {userCount > 0 ? (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Pessoas que perdem acesso
            </p>
            <ul className="flex flex-col gap-1 text-sm">
              {revokedUsers.map((user) => (
                <li key={user.id} className="flex min-w-0 flex-col">
                  <span className="font-medium text-foreground [overflow-wrap:anywhere]">{user.name}</span>
                  <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{user.email}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {teamCount > 0 ? (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Times que serão desativados
            </p>
            <ul className="flex flex-col gap-1 text-sm">
              {revokedTeams.map((team) => (
                <li key={team.id} className="font-medium text-foreground [overflow-wrap:anywhere]">
                  {team.name}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel className="max-lg:min-h-11">Voltar</AlertDialogCancel>
          <AlertDialogAction className="max-lg:min-h-11" onClick={onConfirm}>
            Sim, confirmar e continuar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
