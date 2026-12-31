export const STATUS_OPTIONS = [
  { value: "new_opportunity", label: "Nova oportunidade" },
  { value: "scheduled", label: "Agendado" },
  { value: "no_show", label: "No Show" },
  { value: "pricingRequest", label: "Cotação" },
  { value: "future_sale", label: "Venda Futura" },
  { value: "offerNegotiation", label: "Negociação" },
  { value: "pending_documents", label: "Documentos pendentes" },
  { value: "offerSubmission", label: "Proposta" },
  { value: "dps_agreement", label: "DPS | Contrato" },
  { value: "invoicePayment", label: "Boleto" },
  { value: "disqualified", label: "Desqualificado" },
  { value: "opportunityLost", label: "Perdido" },
  { value: "operator_denied", label: "Negado operadora" },
  { value: "contract_finalized", label: "Negócio fechado" },
] as const

/** Limite aceito pela API. */
export const MAX_CONFIRMATION_LENGTH = 400

export type LeadTimeUnit = "hours" | "days"

type CombinedRule = {
  targetStatus: string
  requiredStatus: string
  requireConfirmation: boolean
  confirmationMessage: string | null
  isEnabled: boolean
}

/** Como a API devolve. */
export type StatusRules = {
  disabledStatuses: string[]
  leadTimeRules: Array<{ status: string; leadTimeValue: number; leadTimeUnit: LeadTimeUnit }>
  combinedRules: Array<CombinedRule & { id: string }>
}

/** Como a API recebe: sem ids, porque o conjunto inteiro é substituído. */
export type StatusRulesPayload = Omit<StatusRules, "combinedRules"> & { combinedRules: CombinedRule[] }

/** Como a tela edita: o prazo é texto enquanto a pessoa digita. */
export type LeadTimeDraft = { value: string; unit: LeadTimeUnit }
export type CombinedRuleDraft = Omit<CombinedRule, "confirmationMessage"> & { id: string; confirmationMessage: string }
export type StatusRulesDraft = {
  disabledStatuses: string[]
  leadTimes: Record<string, LeadTimeDraft>
  combinedRules: CombinedRuleDraft[]
}

export function toRulesDraft(rules: Partial<StatusRules>): StatusRulesDraft {
  return {
    disabledStatuses: rules.disabledStatuses ?? [],
    leadTimes: Object.fromEntries(
      (rules.leadTimeRules ?? []).map((rule) => [
        rule.status,
        { value: String(rule.leadTimeValue), unit: rule.leadTimeUnit === "days" ? "days" : "hours" },
      ])
    ),
    combinedRules: (rules.combinedRules ?? []).map((rule) => ({
      ...rule,
      confirmationMessage: rule.confirmationMessage ?? "",
    })),
  }
}

export function newCombinedRule(id: string): CombinedRuleDraft {
  return {
    id,
    targetStatus: "invoicePayment",
    requiredStatus: "dps_agreement",
    requireConfirmation: false,
    confirmationMessage: "",
    isEnabled: true,
  }
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0
}

/** Conteúdo em ordem estável: serve para enviar e para saber se algo mudou. */
export function toRulesPayload(draft: StatusRulesDraft): StatusRulesPayload {
  return {
    disabledStatuses: [...new Set(draft.disabledStatuses)].sort(),
    leadTimeRules: Object.entries(draft.leadTimes)
      .map(([status, { value, unit }]) => ({ status, leadTimeValue: Number(value), leadTimeUnit: unit }))
      .filter((rule) => isPositiveInteger(rule.leadTimeValue))
      .sort((left, right) => left.status.localeCompare(right.status)),
    combinedRules: draft.combinedRules
      .map(({ targetStatus, requiredStatus, requireConfirmation, confirmationMessage, isEnabled }) => ({
        targetStatus,
        requiredStatus,
        requireConfirmation,
        confirmationMessage: confirmationMessage.trim() || null,
        isEnabled,
      }))
      .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right))),
  }
}

export function haveRulesChanged(before: StatusRulesDraft, after: StatusRulesDraft): boolean {
  return JSON.stringify(toRulesPayload(before)) !== JSON.stringify(toRulesPayload(after))
}

/** Status marcado sem prazo válido: gravar assim apagaria a regra sem avisar. */
export function findInvalidLeadTimes(draft: StatusRulesDraft): string[] {
  return Object.entries(draft.leadTimes)
    .filter(([, { value }]) => !isPositiveInteger(Number(value)))
    .map(([status]) => status)
}
