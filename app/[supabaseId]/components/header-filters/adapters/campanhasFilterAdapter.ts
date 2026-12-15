import type { FilterQuery, FilterRule } from "@/components/reui/filters/filters-types";
import {
  buildQueryFromRules,
  extractDateRangePair,
  extractMultiStringValues,
  getFlatRules,
  makeRule,
} from "./adapterHelpers";

export interface CampanhasFiltersState {
  statusFilter: string[];
  dateFrom: string;
  dateTo: string;
}

export function campanhasStateToFilterQuery(state: CampanhasFiltersState): FilterQuery {
  const rules: FilterRule[] = [];

  if (state.statusFilter.length > 0) {
    rules.push(makeRule(["status"], "is_any_of", state.statusFilter, "camp"));
  }
  if (state.dateFrom || state.dateTo) {
    rules.push(
      makeRule(
        ["createdAt"],
        "between",
        { from: state.dateFrom, to: state.dateTo },
        "camp"
      )
    );
  }

  return buildQueryFromRules(rules);
}

export function filterQueryToCampanhasState(
  query: FilterQuery
): CampanhasFiltersState {
  const rules = getFlatRules(query);
  const createdAt = extractDateRangePair(rules, ["createdAt"]);

  return {
    statusFilter: extractMultiStringValues(rules, ["status"]),
    dateFrom: createdAt.from,
    dateTo: createdAt.to,
  };
}

export function campaignLogsStateToFilterQuery(statusFilter: string[]): FilterQuery {
  const rules: FilterRule[] = [];
  if (statusFilter.length > 0) {
    rules.push(makeRule(["status"], "is_any_of", statusFilter, "camp-log"));
  }
  return buildQueryFromRules(rules);
}

export function filterQueryToCampaignLogsStatuses(query: FilterQuery): string[] {
  return extractMultiStringValues(getFlatRules(query), ["status"]);
}
