import { describe, expect, test } from "bun:test"
import type { TeamSummary } from "@/app/context/TeamContext"
import type { DirectoryTeam } from "@/lib/teams/team-directory"
import { buildTeamCards, filterTeamCards, NO_TEAM_FILTERS, resolveTeamCapabilities } from "./teamCards"

const managed: DirectoryTeam = {
  id: "sales",
  name: "Comercial São Paulo",
  color: "blue",
  icon: "target",
  memberCount: 2,
  sdrCount: 1,
  closerCount: 1,
  canManageUsers: true,
  canEdit: true,
}

function membership(id: string, overrides: Partial<TeamSummary> = {}): TeamSummary {
  return {
    id,
    name: id,
    masterId: "other-master",
    isAssociateAccount: false,
    isDefault: false,
    role: "operator",
    functions: [],
    canManageAccountTeams: false,
    membershipCreatedAt: "2026-05-10T12:00:00.000Z",
    isPending: false,
    ...overrides,
  } as TeamSummary
}

describe("buildTeamCards", () => {
  test("junta os times administrados e os de que a pessoa só participa, sem repetir nem mostrar os não pagos", () => {
    const cards = buildTeamCards(
      [managed],
      [membership("sales", { masterId: "me" }), membership("partner"), membership("unpaid", { isPending: true })],
      "me"
    )
    expect(cards.map(({ id, level }) => [id, level])).toEqual([
      ["sales", "master"],
      ["partner", "operator"],
    ])
  })
})

describe("filterTeamCards", () => {
  const cards = buildTeamCards([managed], [membership("sales", { masterId: "me" }), membership("partner")], "me")

  test("busca sem acento e filtra pelo nível", () => {
    expect(filterTeamCards(cards, "sao", NO_TEAM_FILTERS).map(({ id }) => id)).toEqual(["sales"])
    expect(filterTeamCards(cards, "", { ...NO_TEAM_FILTERS, levels: ["operator"] }).map(({ id }) => id)).toEqual(["partner"])
  })

  test("o período usa o dia no horário de São Paulo e inclui as duas pontas", () => {
    const late = buildTeamCards([], [membership("late", { membershipCreatedAt: "2026-05-11T01:30:00.000Z" })], "me")
    const on = (from: string, to: string) => filterTeamCards(late, "", { levels: [], joined: { from, to } }).length
    expect(on("2026-05-10", "2026-05-10")).toBe(1)
    expect(on("2026-05-11", "2026-05-11")).toBe(0)
  })
})

describe("resolveTeamCapabilities", () => {
  const only = (overrides: Partial<TeamSummary>) => buildTeamCards([], [membership("team", overrides)], "me")[0]

  test("operator não abre o time; backoffice configura regras, mas não a agenda", () => {
    expect(resolveTeamCapabilities(only({}), false).canOpen).toBe(false)
    expect(resolveTeamCapabilities(only({ role: "backoffice" }), false)).toMatchObject({
      canConfigure: true,
      canSchedule: false,
      canEdit: false,
      isOwner: false,
    })
  })

  test("ser master da própria conta não dá poder sobre o time de outra conta", () => {
    expect(resolveTeamCapabilities(only({ role: "operator" }), true)).toMatchObject({ isOwner: false, canOpen: false })
  })
})
