import {
  buildQueryFromRules,
  extractDateRangePair,
  extractSingleStringValue,
  getFlatRules,
  makeRule,
} from "@/app/[supabaseId]/components/header-filters/adapters/adapterHelpers"
import type { FilterQuery, FilterRule } from "@/components/reui/filters/filters-types"

/** Valores dos filtros como a tela os guarda. Vazio = sem filtro. */
export type DeletedLeadFilterValues = {
  q: string
  from: string
  to: string
  deletedBy: string
  sdr: string
  closer: string
  status: string
  source: string
  expiresInDays: number | null
}

/** Campos que viram etiqueta na barra. A busca (`q`) tem campo próprio. */
export type DeletedLeadRuleValues = Omit<DeletedLeadFilterValues, "q">

export const DELETED_LEAD_PERIOD_FIELD = "period"
export const DELETED_LEAD_EXPIRY_FIELD = "expiresInDays"
const SINGLE_FIELDS = ["deletedBy", "sdr", "closer", "status", "source"] as const
const RULE_PREFIX = "deleted-leads"

export function deletedLeadValuesToFilterQuery(values: DeletedLeadRuleValues): FilterQuery {
  const rules: FilterRule[] = []
  if (values.from || values.to) {
    rules.push(makeRule([DELETED_LEAD_PERIOD_FIELD], "between", { from: values.from, to: values.to }, RULE_PREFIX))
  }
  for (const field of SINGLE_FIELDS) {
    if (values[field]) rules.push(makeRule([field], "is", values[field], RULE_PREFIX))
  }
  if (values.expiresInDays !== null) {
    rules.push(makeRule([DELETED_LEAD_EXPIRY_FIELD], "is", String(values.expiresInDays), RULE_PREFIX))
  }
  return buildQueryFromRules(rules)
}

/** Regra ainda sem valor (a pessoa está escolhendo) conta como filtro vazio. */
export function filterQueryToDeletedLeadValues(query: FilterQuery): DeletedLeadRuleValues {
  const rules = getFlatRules(query)
  const period = extractDateRangePair(rules, [DELETED_LEAD_PERIOD_FIELD])
  const expiry = extractSingleStringValue(rules, [DELETED_LEAD_EXPIRY_FIELD])
  const single = (field: (typeof SINGLE_FIELDS)[number]) => extractSingleStringValue(rules, [field])
  return {
    from: period.from,
    to: period.to,
    deletedBy: single("deletedBy"),
    sdr: single("sdr"),
    closer: single("closer"),
    status: single("status"),
    source: single("source"),
    expiresInDays: expiry === "" ? null : Number(expiry),
  }
}

/** Chave de comparação sem a busca: digitar não pode descartar um filtro que está sendo montado. */
export function serializeDeletedLeadRuleValues(values: DeletedLeadRuleValues): string {
  const { from, to, deletedBy, sdr, closer, status, source, expiresInDays } = values
  return JSON.stringify([from, to, deletedBy, sdr, closer, status, source, expiresInDays])
}
