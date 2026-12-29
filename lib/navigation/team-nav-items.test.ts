import { describe, expect, it } from "bun:test"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { buildTeamNavItems, canShowTeamNavItem, type TeamNavPermissions } from "./team-nav-items"

function permissions(overrides: Partial<TeamNavPermissions> = {}): TeamNavPermissions {
  return {
    isManager: false,
    isTeamMaster: false,
    canCreateAccountUsers: false,
    canManageAccountTeams: false,
    hasAccess: () => true,
    ...overrides,
  }
}

const items = buildTeamNavItems("abc")
const canShow = (overrides: Partial<TeamNavPermissions>) => canShowTeamNavItem(items[0], permissions(overrides))

describe("canShowTeamNavItem", () => {
  it("usuários e times são um item só, na conta certa", () => {
    expect(items.map(({ title, url }) => ({ title, url }))).toEqual([
      { title: "Usuários e times", url: "/abc/manager-users" },
    ])
  })

  it("master vê; manager vê com qualquer uma das delegações", () => {
    expect(canShow({ isTeamMaster: true })).toBe(true)
    expect(canShow({ isManager: true, canCreateAccountUsers: true })).toBe(true)
    expect(canShow({ isManager: true, canManageAccountTeams: true })).toBe(true)
    expect(canShow({ isManager: true })).toBe(false)
  })

  it("operator não vê, mesmo com a delegação marcada", () => {
    expect(canShow({ canCreateAccountUsers: true, canManageAccountTeams: true })).toBe(false)
  })

  it("a delegação só vale com a funcionalidade correspondente liberada", () => {
    const onlyTeams = (slug: string) => slug === FEATURE_SLUGS.CRM_TIME_MANAGE_TEAMS
    expect(canShow({ isTeamMaster: true, hasAccess: () => false })).toBe(false)
    expect(canShow({ isManager: true, canCreateAccountUsers: true, hasAccess: onlyTeams })).toBe(false)
    expect(canShow({ isManager: true, canManageAccountTeams: true, hasAccess: onlyTeams })).toBe(true)
  })
})
