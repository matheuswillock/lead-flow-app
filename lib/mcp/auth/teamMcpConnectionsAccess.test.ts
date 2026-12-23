import { describe, expect, it } from "bun:test"
import { canManageTeamMcpConnections } from "./teamMcpConnectionsAccess"

describe("canManageTeamMcpConnections", () => {
  it("libera o dono da conta mesmo sem papel de manager", () => {
    expect(canManageTeamMcpConnections({ isMaster: true, teamMemberRole: "operator" })).toBe(true)
  })

  it("libera manager do time", () => {
    expect(canManageTeamMcpConnections({ isMaster: false, teamMemberRole: "manager" })).toBe(true)
    expect(canManageTeamMcpConnections({ isMaster: false, teamMemberRole: " Manager " })).toBe(true)
  })

  it("nega operador", () => {
    expect(canManageTeamMcpConnections({ isMaster: false, teamMemberRole: "operator" })).toBe(false)
  })

  it("nega backoffice de suporte, que não é manager do time", () => {
    expect(canManageTeamMcpConnections({ isMaster: false, teamMemberRole: "backoffice" })).toBe(false)
  })

  it("nega quando não há papel no time", () => {
    expect(canManageTeamMcpConnections({ isMaster: false, teamMemberRole: null })).toBe(false)
  })
})
