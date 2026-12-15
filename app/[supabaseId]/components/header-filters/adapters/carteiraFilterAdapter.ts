import type { FilterQuery, FilterRule } from "@/components/reui/filters/filters-types";
import {
  DEFAULT_CARTEIRA_FILTERS,
  type CarteiraFiltersState,
} from "@/app/[supabaseId]/carteira/features/context/CarteiraTypes";
import {
  buildQueryFromRules,
  extractDateRangePair,
  extractMultiStringValues,
  getFlatRules,
  makeRule,
} from "./adapterHelpers";

export function carteiraStateToFilterQuery(state: CarteiraFiltersState): FilterQuery {
  const rules: FilterRule[] = [];

  if (state.portfolioStatuses.length > 0) {
    rules.push(
      makeRule(["portfolioStatuses"], "is_any_of", state.portfolioStatuses, "carteira")
    );
  }
  if (state.sources.length > 0) {
    rules.push(makeRule(["sources"], "is_any_of", state.sources, "carteira"));
  }
  if (state.sdrIds.length > 0) {
    rules.push(makeRule(["sdrIds"], "is_any_of", state.sdrIds, "carteira"));
  }
  if (state.closerIds.length > 0) {
    rules.push(makeRule(["closerIds"], "is_any_of", state.closerIds, "carteira"));
  }
  if (state.operadoras.length > 0) {
    rules.push(makeRule(["operadoras"], "is_any_of", state.operadoras, "carteira"));
  }
  if (state.contractDateStart || state.contractDateEnd) {
    rules.push(
      makeRule(
        ["contractDate"],
        "between",
        { from: state.contractDateStart, to: state.contractDateEnd },
        "carteira"
      )
    );
  }
  if (state.dueDateStart || state.dueDateEnd) {
    rules.push(
      makeRule(
        ["dueDate"],
        "between",
        { from: state.dueDateStart, to: state.dueDateEnd },
        "carteira"
      )
    );
  }

  return buildQueryFromRules(rules);
}

export function filterQueryToCarteiraState(
  query: FilterQuery,
  currentState: CarteiraFiltersState
): CarteiraFiltersState {
  const rules = getFlatRules(query);
  const contractDate = extractDateRangePair(rules, ["contractDate"]);
  const dueDate = extractDateRangePair(rules, ["dueDate"]);

  return {
    ...currentState,
    portfolioStatuses: extractMultiStringValues(rules, ["portfolioStatuses"]),
    sources: extractMultiStringValues(rules, ["sources"]),
    sdrIds: extractMultiStringValues(rules, ["sdrIds"]),
    closerIds: extractMultiStringValues(rules, ["closerIds"]),
    operadoras: extractMultiStringValues(rules, ["operadoras"]),
    contractDateStart: contractDate.from,
    contractDateEnd: contractDate.to,
    dueDateStart: dueDate.from,
    dueDateEnd: dueDate.to,
    page: 1,
    pageSize: currentState.pageSize || DEFAULT_CARTEIRA_FILTERS.pageSize,
  };
}
