import type { FilterOperator, FilterQuery, FilterRule } from "@/components/reui/filters/filters-types";
import type { LeadCustomFieldDefinitionDTO } from "@/lib/leadCustomFields/types";
import { MAX_CUSTOM_FIELD_FILTERS, type CustomFieldFilterOperator } from "@/lib/leadCustomFields/customFieldQuery";
import { parseLeadOriginFilter, resolveLeadOriginFilter } from "@/lib/leads/origin-filter";
import type { CrmFiltersState } from "@/app/[supabaseId]/crm/features/context/CrmTypes";
import type { CustomFieldFilterState } from "@/app/[supabaseId]/components/leads-filters/customFieldFilterTypes";
import {
  buildQueryFromRules,
  extractBooleanFlag,
  extractDateRangePair,
  extractMultiStringValues,
  extractSingleStringValue,
  getFlatRules,
  makeRule,
} from "./adapterHelpers";

export const CRM_CUSTOM_FIELD_OPERATORS_BY_TYPE: Record<
  LeadCustomFieldDefinitionDTO["type"],
  FilterOperator[]
> = {
  text: [
    { value: "eq", label: "é igual a", arity: "one" },
    { value: "neq", label: "é diferente de", arity: "one" },
    { value: "contains", label: "contém", arity: "one" },
    { value: "is_empty", label: "está vazio", arity: "none" },
    { value: "not_empty", label: "não está vazio", arity: "none" },
  ],
  date: [
    { value: "eq", label: "é igual a", arity: "one" },
    { value: "neq", label: "é diferente de", arity: "one" },
    { value: "contains", label: "contém", arity: "one" },
    { value: "is_empty", label: "está vazio", arity: "none" },
    { value: "not_empty", label: "não está vazio", arity: "none" },
  ],
  select: [
    { value: "eq", label: "é igual a", arity: "one" },
    { value: "neq", label: "é diferente de", arity: "one" },
    { value: "contains", label: "contém", arity: "one" },
    { value: "is_empty", label: "está vazio", arity: "none" },
    { value: "not_empty", label: "não está vazio", arity: "none" },
  ],
  multi_select: [
    { value: "eq", label: "é igual a", arity: "one" },
    { value: "neq", label: "é diferente de", arity: "one" },
    { value: "contains", label: "contém", arity: "one" },
    { value: "is_empty", label: "está vazio", arity: "none" },
    { value: "not_empty", label: "não está vazio", arity: "none" },
  ],
  number: [
    { value: "eq", label: "é igual a", arity: "one" },
    { value: "neq", label: "é diferente de", arity: "one" },
    { value: "is_empty", label: "está vazio", arity: "none" },
    { value: "not_empty", label: "não está vazio", arity: "none" },
  ],
  boolean: [
    { value: "eq", label: "é igual a", arity: "one" },
    { value: "neq", label: "é diferente de", arity: "one" },
    { value: "is_empty", label: "está vazio", arity: "none" },
    { value: "not_empty", label: "não está vazio", arity: "none" },
  ],
};

function encodeCustomFieldValueForRule(
  def: LeadCustomFieldDefinitionDTO | undefined,
  value: unknown
): unknown {
  if (value === undefined || value === null) return undefined;
  if (def?.type === "multi_select" && Array.isArray(value)) {
    return typeof value[0] === "string" ? value[0] : "";
  }
  if (def?.type === "number" && typeof value === "number") {
    return value;
  }
  return value;
}

function decodeCustomFieldValueFromRule(
  def: LeadCustomFieldDefinitionDTO | undefined,
  operator: CustomFieldFilterOperator,
  rawValue: unknown
): { valid: boolean; value?: unknown } {
  if (operator === "is_empty" || operator === "not_empty") {
    return { valid: true };
  }
  if (rawValue === undefined || rawValue === null) {
    return { valid: false };
  }
  if (def?.type === "multi_select") {
    const str = Array.isArray(rawValue) ? String(rawValue[0] ?? "") : String(rawValue);
    return str ? { valid: true, value: [str] } : { valid: false };
  }
  if (def?.type === "boolean") {
    if (typeof rawValue === "boolean") return { valid: true, value: rawValue };
    if (rawValue === "true" || rawValue === "false") {
      return { valid: true, value: rawValue === "true" };
    }
    return { valid: false };
  }
  if (def?.type === "number") {
    const num = typeof rawValue === "number" ? rawValue : Number(rawValue);
    if (String(rawValue).trim() === "" || Number.isNaN(num)) {
      return { valid: false };
    }
    return { valid: true, value: num };
  }
  const str = String(rawValue).trim();
  return str ? { valid: true, value: str } : { valid: false };
}

export function crmStateToFilterQuery(
  state: CrmFiltersState,
  definitions: readonly LeadCustomFieldDefinitionDTO[]
): FilterQuery {
  const rules: FilterRule[] = [];
  const defById = new Map(definitions.map((d) => [d.id, d] as const));

  if (state.statusFilter.length > 0) {
    rules.push(makeRule(["status"], "is_any_of", state.statusFilter, "crm"));
  }

  const originFilter = resolveLeadOriginFilter(state.originFilter, state.onlyTransfer);
  if (originFilter) {
    rules.push(makeRule(["origin"], "is", originFilter, "crm"));
  }

  if (state.assignedUsers.length > 0) {
    rules.push(makeRule(["assignedUsers"], "is_any_of", state.assignedUsers, "crm"));
  }

  if (state.closerFilter.length > 0) {
    rules.push(makeRule(["closerFilter"], "is_any_of", state.closerFilter, "crm"));
  }

  if (state.periodStart || state.periodEnd) {
    rules.push(
      makeRule(
        ["createdPeriod"],
        "between",
        { from: state.periodStart, to: state.periodEnd },
        "crm"
      )
    );
  }

  if (state.scheduledPeriodStart || state.scheduledPeriodEnd) {
    rules.push(
      makeRule(
        ["scheduledPeriod"],
        "between",
        { from: state.scheduledPeriodStart, to: state.scheduledPeriodEnd },
        "crm"
      )
    );
  }

  if (state.updatedPeriodStart || state.updatedPeriodEnd) {
    rules.push(
      makeRule(
        ["updatedPeriod"],
        "between",
        { from: state.updatedPeriodStart, to: state.updatedPeriodEnd },
        "crm"
      )
    );
  }

  if (state.onlyMeetingsHeld) {
    rules.push(makeRule(["flags", "onlyMeetingsHeld"], "is", true, "crm"));
  }
  if (state.onlyDraft) {
    rules.push(makeRule(["flags", "onlyDraft"], "is", true, "crm"));
  }
  if (state.onlyNeedsReschedule) {
    rules.push(makeRule(["flags", "onlyNeedsReschedule"], "is", true, "crm"));
  }

  state.customFieldFilters.forEach((cf, index) => {
    const def = defById.get(cf.definitionId);
    rules.push(
      makeRule(
        ["customFields", cf.definitionId],
        cf.operator,
        encodeCustomFieldValueForRule(def, cf.value),
        `crm-cf-${index}`
      )
    );
  });

  return buildQueryFromRules(rules);
}

export function filterQueryToCrmState(
  query: FilterQuery,
  currentState: CrmFiltersState,
  definitions: readonly LeadCustomFieldDefinitionDTO[]
): CrmFiltersState {
  const rules = getFlatRules(query);
  const defById = new Map(definitions.map((d) => [d.id, d] as const));

  const originFilter = parseLeadOriginFilter(extractSingleStringValue(rules, ["origin"]));
  const createdPeriod = extractDateRangePair(rules, ["createdPeriod"]);
  const scheduledPeriod = extractDateRangePair(rules, ["scheduledPeriod"]);
  const updatedPeriod = extractDateRangePair(rules, ["updatedPeriod"]);

  const customFieldFilters: CustomFieldFilterState[] = [];
  for (const rule of rules) {
    if (rule.path[0] !== "customFields" || !rule.path[1] || !rule.operator) continue;
    if (customFieldFilters.length >= MAX_CUSTOM_FIELD_FILTERS) break;
    const definitionId = rule.path[1];
    const operator = rule.operator as CustomFieldFilterOperator;
    const decoded = decodeCustomFieldValueFromRule(defById.get(definitionId), operator, rule.value);
    if (!decoded.valid) continue;
    customFieldFilters.push({
      id: rule.id,
      definitionId,
      operator,
      ...(decoded.value !== undefined ? { value: decoded.value } : {}),
    });
  }

  return {
    ...currentState,
    statusFilter: extractMultiStringValues(rules, ["status"]),
    originFilter,
    onlyTransfer: originFilter === "transfer",
    assignedUsers: extractMultiStringValues(rules, ["assignedUsers"]),
    closerFilter: extractMultiStringValues(rules, ["closerFilter"]),
    periodStart: createdPeriod.from,
    periodEnd: createdPeriod.to,
    scheduledPeriodStart: scheduledPeriod.from,
    scheduledPeriodEnd: scheduledPeriod.to,
    updatedPeriodStart: updatedPeriod.from,
    updatedPeriodEnd: updatedPeriod.to,
    onlyMeetingsHeld: extractBooleanFlag(rules, ["flags", "onlyMeetingsHeld"]),
    onlyDraft: extractBooleanFlag(rules, ["flags", "onlyDraft"]),
    onlyNeedsReschedule: extractBooleanFlag(rules, ["flags", "onlyNeedsReschedule"]),
    customFieldFilters,
  };
}
