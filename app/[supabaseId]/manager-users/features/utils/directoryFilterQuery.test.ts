import { expect, test } from "bun:test"
import { queryToTeamFilters, queryToUserFilters, teamFiltersToQuery, userFiltersToQuery } from "./directoryFilterQuery"
import { NO_FILTERS } from "./directoryUsers"
import { NO_TEAM_FILTERS } from "./teamCards"

test("filtros de usuários e de times sobrevivem à ida e volta pelo componente de filtros", () => {
  const users = { teams: ["t1"], levels: ["master", "manager"], permissions: [], situations: ["active"] }
  expect(queryToUserFilters(userFiltersToQuery(users))).toEqual(users)
  expect(queryToUserFilters(userFiltersToQuery(NO_FILTERS))).toEqual(NO_FILTERS)

  const teams = { levels: ["operator"], joined: { from: "2026-05-01", to: "2026-05-31" } }
  expect(queryToTeamFilters(teamFiltersToQuery(teams))).toEqual(teams)
  expect(queryToTeamFilters(teamFiltersToQuery(NO_TEAM_FILTERS))).toEqual(NO_TEAM_FILTERS)
})
