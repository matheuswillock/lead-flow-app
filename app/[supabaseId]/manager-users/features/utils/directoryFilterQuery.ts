import {
  buildQueryFromRules,
  extractDateRangePair,
  extractMultiStringValues,
  getFlatRules,
  makeRule,
} from "@/app/[supabaseId]/components/header-filters/adapters/adapterHelpers"
import type { FilterQuery } from "@/components/reui/filters/filters-types"
import type { UserFilters } from "./directoryUsers"
import type { TeamFilters } from "./teamCards"

const USER_FILTER_KEYS = ["teams", "levels", "permissions", "situations"] as const satisfies ReadonlyArray<keyof UserFilters>

export function userFiltersToQuery(filters: UserFilters): FilterQuery {
  return buildQueryFromRules(
    USER_FILTER_KEYS.filter((key) => filters[key].length > 0).map((key) => makeRule([key], "is_any_of", filters[key], "user"))
  )
}

export function queryToUserFilters(query: FilterQuery): UserFilters {
  const rules = getFlatRules(query)
  return {
    teams: extractMultiStringValues(rules, ["teams"]),
    levels: extractMultiStringValues(rules, ["levels"]),
    permissions: extractMultiStringValues(rules, ["permissions"]),
    situations: extractMultiStringValues(rules, ["situations"]),
  }
}

export function teamFiltersToQuery({ levels, joined }: TeamFilters): FilterQuery {
  return buildQueryFromRules([
    ...(levels.length > 0 ? [makeRule(["levels"], "is_any_of", levels, "team")] : []),
    ...(joined.from ? [makeRule(["joined"], "between", joined, "team")] : []),
  ])
}

export function queryToTeamFilters(query: FilterQuery): TeamFilters {
  const rules = getFlatRules(query)
  return { levels: extractMultiStringValues(rules, ["levels"]), joined: extractDateRangePair(rules, ["joined"]) }
}
