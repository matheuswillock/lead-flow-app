import type { FilterQuery, FilterRule } from "@/components/reui/filters/filters-types";
import type { PerformanceFiltersState } from "@/app/[supabaseId]/performance/features/context/PerformanceTypes";
import type { MeetingsHeldFiltersState } from "@/app/[supabaseId]/performance/reunioes-realizadas/features/context/MeetingsHeldTypes";
import {
  buildQueryFromRules,
  extractDateRangePair,
  extractSingleStringValue,
  getFlatRules,
  makeRule,
} from "./adapterHelpers";

export function performanceStateToFilterQuery(
  state: PerformanceFiltersState
): FilterQuery {
  const rules: FilterRule[] = [];

  if (state.startDate || state.endDate) {
    rules.push(
      makeRule(
        ["period"],
        "between",
        { from: state.startDate, to: state.endDate },
        "perf"
      )
    );
  }
  if (state.sdrId) {
    rules.push(makeRule(["sdrId"], "is", state.sdrId, "perf"));
  }
  if (state.closerId) {
    rules.push(makeRule(["closerId"], "is", state.closerId, "perf"));
  }

  return buildQueryFromRules(rules);
}

export function filterQueryToPerformanceState(
  query: FilterQuery,
  currentState: PerformanceFiltersState
): PerformanceFiltersState {
  const rules = getFlatRules(query);
  const period = extractDateRangePair(rules, ["period"]);

  return {
    ...currentState,
    startDate: period.from,
    endDate: period.to,
    sdrId: extractSingleStringValue(rules, ["sdrId"]),
    closerId: extractSingleStringValue(rules, ["closerId"]),
    page: 1,
  };
}

export function meetingsHeldStateToFilterQuery(
  state: Pick<MeetingsHeldFiltersState, "sdrId" | "closerId">
): FilterQuery {
  const rules: FilterRule[] = [];
  if (state.sdrId) {
    rules.push(makeRule(["sdrId"], "is", state.sdrId, "mh"));
  }
  if (state.closerId) {
    rules.push(makeRule(["closerId"], "is", state.closerId, "mh"));
  }
  return buildQueryFromRules(rules);
}

export function filterQueryToMeetingsHeldState(
  query: FilterQuery
): Pick<MeetingsHeldFiltersState, "sdrId" | "closerId"> {
  const rules = getFlatRules(query);
  return {
    sdrId: extractSingleStringValue(rules, ["sdrId"]),
    closerId: extractSingleStringValue(rules, ["closerId"]),
  };
}
