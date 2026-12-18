import { describe, expect, it } from "bun:test"
import type { TeamMcpGrantItem } from "../services/mcpIntegrationService"
import {
  ALL_ROLES,
  filterMemberGrants,
  pageCountOf,
  pageNumbers,
  paginate,
} from "./mcpMembersTable"

const grant = (overrides: Partial<TeamMcpGrantItem> & { id: string }): TeamMcpGrantItem => ({
  clientId: overrides.id,
  scopes: [],
  createdAt: "2026-12-10T12:00:00.000Z",
  lastUsedAt: null,
  memberRole: "operator",
  memberFunctions: [],
  ...overrides,
})

const noFilters = { role: ALL_ROLES, connectedAt: undefined, lastUsedAt: undefined }

describe("filterMemberGrants", () => {
  const rows = [
    grant({ id: "manager", memberRole: "manager", createdAt: "2026-12-01T10:00:00.000Z", lastUsedAt: "2026-12-15T10:00:00.000Z" }),
    grant({ id: "sdr", memberRole: "operator", memberFunctions: ["SDR"], createdAt: "2026-12-10T10:00:00.000Z" }),
    grant({ id: "closer", memberRole: "operator", memberFunctions: ["CLOSER"], createdAt: "2026-12-12T10:00:00.000Z" }),
  ]

  it("sem filtro devolve tudo", () => {
    expect(filterMemberGrants(rows, noFilters)).toHaveLength(3)
  })

  it("filtra pela função exibida", () => {
    expect(filterMemberGrants(rows, { ...noFilters, role: "SDR" }).map((g) => g.id)).toEqual(["sdr"])
    expect(filterMemberGrants(rows, { ...noFilters, role: "Manager" }).map((g) => g.id)).toEqual(["manager"])
  })

  it("filtra pela data de conexão, com o dia final incluído", () => {
    const range = { from: new Date(2026, 11, 10), to: new Date(2026, 11, 12) }
    const result = filterMemberGrants(rows, { ...noFilters, connectedAt: range })
    expect(result.map((g) => g.id).sort()).toEqual(["closer", "sdr"])
  })

  it("filtro de último uso exclui quem nunca usou", () => {
    const range = { from: new Date(2026, 11, 1), to: undefined }
    expect(filterMemberGrants(rows, { ...noFilters, lastUsedAt: range }).map((g) => g.id)).toEqual(["manager"])
  })
})

describe("paginação", () => {
  it("conta páginas e nunca retorna zero", () => {
    expect(pageCountOf(0, 10)).toBe(1)
    expect(pageCountOf(21, 10)).toBe(3)
  })

  it("recorta a página pedida", () => {
    expect(paginate([1, 2, 3, 4, 5], 1, 2)).toEqual([3, 4])
    expect(paginate([1, 2, 3], 5, 2)).toEqual([])
  })

  it("lista todas as páginas quando há poucas", () => {
    expect(pageNumbers(0, 4)).toEqual([1, 2, 3, 4])
  })

  it("usa reticências nas lacunas e mantém primeira e última", () => {
    expect(pageNumbers(0, 10)).toEqual([1, 2, "…", 10])
    expect(pageNumbers(5, 10)).toEqual([1, "…", 5, 6, 7, "…", 10])
    expect(pageNumbers(9, 10)).toEqual([1, "…", 9, 10])
  })
})
