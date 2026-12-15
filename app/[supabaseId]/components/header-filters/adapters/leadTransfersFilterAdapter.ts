import type { FilterQuery, FilterRule } from "@/components/reui/filters/filters-types";
import type {
  LeadTransfersFiltersState,
  LeadTransferStateFilter,
} from "@/app/[supabaseId]/lead-transfers/features/context/LeadTransfersTypes";
import {
  buildQueryFromRules,
  extractBooleanFlag,
  extractDateRangePair,
  extractMultiStringValues,
  getFlatRules,
  makeRule,
} from "./adapterHelpers";

export function leadTransfersStateToFilterQuery(
  state: LeadTransfersFiltersState
): FilterQuery {
  const rules: FilterRule[] = [];

  if (state.transferStatuses.length > 0) {
    rules.push(
      makeRule(["transferStatuses"], "is_any_of", state.transferStatuses, "lt")
    );
  }
  if (state.multiskillOnly) {
    rules.push(makeRule(["multiskillOnly"], "is", true, "lt"));
  }
  if (state.sdrProfileIds.length > 0) {
    rules.push(makeRule(["sdrProfileIds"], "is_any_of", state.sdrProfileIds, "lt"));
  }
  if (state.closerProfileIds.length > 0) {
    rules.push(
      makeRule(["closerProfileIds"], "is_any_of", state.closerProfileIds, "lt")
    );
  }
  if (state.toTeamIds.length > 0) {
    rules.push(makeRule(["toTeamIds"], "is_any_of", state.toTeamIds, "lt"));
  }
  if (state.transferredByProfileIds.length > 0) {
    rules.push(
      makeRule(
        ["transferredByProfileIds"],
        "is_any_of",
        state.transferredByProfileIds,
        "lt"
      )
    );
  }
  if (state.transferDateFrom || state.transferDateTo) {
    rules.push(
      makeRule(
        ["transferDate"],
        "between",
        { from: state.transferDateFrom, to: state.transferDateTo },
        "lt"
      )
    );
  }
  if (state.preScheduledDateFrom || state.preScheduledDateTo) {
    rules.push(
      makeRule(
        ["preScheduledDate"],
        "between",
        { from: state.preScheduledDateFrom, to: state.preScheduledDateTo },
        "lt"
      )
    );
  }
  if (state.scheduledDateFrom || state.scheduledDateTo) {
    rules.push(
      makeRule(
        ["scheduledDate"],
        "between",
        { from: state.scheduledDateFrom, to: state.scheduledDateTo },
        "lt"
      )
    );
  }

  return buildQueryFromRules(rules);
}

export function filterQueryToLeadTransfersState(
  query: FilterQuery,
  currentState: LeadTransfersFiltersState
): LeadTransfersFiltersState {
  const rules = getFlatRules(query);
  const transferDate = extractDateRangePair(rules, ["transferDate"]);
  const preScheduledDate = extractDateRangePair(rules, ["preScheduledDate"]);
  const scheduledDate = extractDateRangePair(rules, ["scheduledDate"]);

  const transferStatuses = extractMultiStringValues(rules, ["transferStatuses"]).filter(
    (value): value is LeadTransferStateFilter =>
      value === "pending" || value === "completed"
  );

  return {
    ...currentState,
    transferStatuses,
    multiskillOnly: extractBooleanFlag(rules, ["multiskillOnly"]),
    sdrProfileIds: extractMultiStringValues(rules, ["sdrProfileIds"]),
    closerProfileIds: extractMultiStringValues(rules, ["closerProfileIds"]),
    toTeamIds: extractMultiStringValues(rules, ["toTeamIds"]),
    transferredByProfileIds: extractMultiStringValues(rules, ["transferredByProfileIds"]),
    transferDateFrom: transferDate.from,
    transferDateTo: transferDate.to,
    preScheduledDateFrom: preScheduledDate.from,
    preScheduledDateTo: preScheduledDate.to,
    scheduledDateFrom: scheduledDate.from,
    scheduledDateTo: scheduledDate.to,
    page: 1,
  };
}
