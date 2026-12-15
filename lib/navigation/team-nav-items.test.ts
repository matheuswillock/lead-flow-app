import { describe, expect, it } from "bun:test"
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

const [users, teams] = buildTeamNavItems("abc")

describe("canShowTeamNavItem", () => {
  it("master vê Usuários e Times", () => {
    expect(canShowTeamNavItem(users, permissions({ isTeamMaster: true }))).toBe(true)
    expect(canShowTeamNavItem(teams, permissions({ isTeamMaster: true }))).toBe(true)
  })

  it("manager só vê o item da delegação que recebeu", () => {
    const manager = { isManager: true }
    expect(canShowTeamNavItem(users, permissions({ ...manager, canCreateAccountUsers: true }))).toBe(true)
    expect(canShowTeamNavItem(teams, permissions({ ...manager, canCreateAccountUsers: true }))).toBe(false)
    expect(canShowTeamNavItem(teams, permissions({ ...manager, canManageAccountTeams: true }))).toBe(true)
    expect(canShowTeamNavItem(users, permissions({ ...manager, canManageAccountTeams: true }))).toBe(false)
  })

  it("manager sem delegação não vê nada", () => {
    expect(canShowTeamNavItem(users, permissions({ isManager: true }))).toBe(false)
    expect(canShowTeamNavItem(teams, permissions({ isManager: true }))).toBe(false)
  })

  it("operator não vê, mesmo com a delegação marcada", () => {
    const operator = permissions({ canCreateAccountUsers: true, canManageAccountTeams: true })
    expect(canShowTeamNavItem(users, operator)).toBe(false)
    expect(canShowTeamNavItem(teams, operator)).toBe(false)
  })

  it("esconde o item quando a feature não está liberada", () => {
    expect(canShowTeamNavItem(users, permissions({ isTeamMaster: true, hasAccess: () => false }))).toBe(false)
  })

  it("monta as URLs com o supabaseId da conta", () => {
    expect(users.url).toBe("/abc/manager-users")
    expect(teams.url).toBe("/abc/teams")
  })
})
