import type { FilterQuery, FilterRule } from "@/components/reui/filters/filters-types";
import {
  buildQueryFromRules,
  extractMultiStringValues,
  getFlatRules,
  makeRule,
} from "./adapterHelpers";

export type CalendarSourceFilterValue = "meetings" | "tasks";
export type CalendarPriorityFilterValue = "urgent" | "overdue";
export type CalendarMeetingStatusFilterValue =
  | "scheduled"
  | "completed"
  | "canceled"
  | "overdue";

export interface CalendarFiltersState {
  closerFilter: string[];
  sourceFilter: CalendarSourceFilterValue[];
  priorityFilter: CalendarPriorityFilterValue[];
  meetingStatusFilter: CalendarMeetingStatusFilterValue[];
}

export const DEFAULT_CALENDAR_FILTERS: CalendarFiltersState = {
  closerFilter: [],
  sourceFilter: ["meetings", "tasks"],
  priorityFilter: [],
  meetingStatusFilter: [],
};

export function isCalendarFiltersChanged(
  filters: CalendarFiltersState,
  searchQuery: string
): boolean {
  const hasNarrowedSource =
    filters.sourceFilter.length > 0 && filters.sourceFilter.length < 2;
  return (
    searchQuery.trim().length > 0 ||
    filters.closerFilter.length > 0 ||
    hasNarrowedSource ||
    filters.priorityFilter.length > 0 ||
    filters.meetingStatusFilter.length > 0
  );
}

export function serializeCalendarFilters(state: CalendarFiltersState): string {
  return JSON.stringify({
    closerFilter: [...state.closerFilter].sort(),
    sourceFilter: [...state.sourceFilter].sort(),
    priorityFilter: [...state.priorityFilter].sort(),
    meetingStatusFilter: [...state.meetingStatusFilter].sort(),
  });
}

export function calendarStateToFilterQuery(state: CalendarFiltersState): FilterQuery {
  const rules: FilterRule[] = [];

  if (state.closerFilter.length > 0) {
    rules.push(makeRule(["closer"], "is_any_of", state.closerFilter, "cal"));
  }

  if (state.sourceFilter.length === 1) {
    rules.push(makeRule(["source"], "is_any_of", state.sourceFilter, "cal"));
  }

  if (state.priorityFilter.length > 0) {
    rules.push(makeRule(["priority"], "is_any_of", state.priorityFilter, "cal"));
  }

  if (state.meetingStatusFilter.length > 0) {
    rules.push(
      makeRule(["meetingStatus"], "is_any_of", state.meetingStatusFilter, "cal")
    );
  }

  return buildQueryFromRules(rules);
}

export function filterQueryToCalendarState(
  query: FilterQuery
): CalendarFiltersState {
  const rules = getFlatRules(query);

  const rawSources = extractMultiStringValues(rules, ["source"]).filter(
    (value): value is CalendarSourceFilterValue =>
      value === "meetings" || value === "tasks"
  );

  const priorityFilter = extractMultiStringValues(rules, ["priority"]).filter(
    (value): value is CalendarPriorityFilterValue =>
      value === "urgent" || value === "overdue"
  );

  const meetingStatusFilter = extractMultiStringValues(rules, ["meetingStatus"]).filter(
    (value): value is CalendarMeetingStatusFilterValue =>
      value === "scheduled" ||
      value === "completed" ||
      value === "canceled" ||
      value === "overdue"
  );

  return {
    closerFilter: extractMultiStringValues(rules, ["closer"]),
    sourceFilter: rawSources.length > 0 ? rawSources : ["meetings", "tasks"],
    priorityFilter,
    meetingStatusFilter,
  };
}
