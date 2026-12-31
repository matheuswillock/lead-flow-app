import { describe, expect, it } from "bun:test"
import type { DirectoryUser } from "@/lib/teams/team-directory"
import { formatElapsed, formatExpiration, initialsOf } from "./directoryFormat"
import {
  describeUserChanges,
  emptyAccess,
  filterUsers,
  matchesSearch,
  NO_FILTERS,
  resolveSituation,
  withLevel,
} from "./directoryUsers"

function user(overrides: Partial<DirectoryUser>): DirectoryUser {
  return {
    id: "u",
    name: "João Câmara",
    email: "joao@x.example",
    phone: "11900000002",
    avatarUrl: null,
    isMaster: false,
    isSelf: false,
    isLocked: false,
    canEditPerson: true,
    memberships: [{ teamId: "t1", role: "operator", functions: ["SDR"], permissions: [] }],
    hiddenTeamsCount: 0,
    ...overrides,
  }
}

describe("lista de usuários", () => {
  it("busca por nome sem acento, e-mail e telefone com máscara", () => {
    expect(["joao cam", "JOAO@X", "(11) 90000", ""].every((term) => matchesSearch(user({}), term))).toBe(true)
    expect(matchesSearch(user({}), "maria")).toBe(false)
  })

  it("combina filtros de colunas diferentes e soma opções da mesma coluna", () => {
    const users = [
      user({ id: "a" }),
      user({ id: "b", memberships: [{ teamId: "t2", role: "manager", functions: [], permissions: ["canViewAllTeams"] }] }),
      user({ id: "c", isMaster: true, memberships: [] }),
    ]
    const ids = (filters: Partial<typeof NO_FILTERS>) =>
      filterUsers({ users, search: "", filters: { ...NO_FILTERS, ...filters }, situationOf: () => "active" }).map(({ id }) => id)
    expect(ids({ teams: ["t1", "t2"] })).toEqual(["a", "b"])
    expect(ids({ teams: ["t1", "t2"], levels: ["manager"] })).toEqual(["b"])
    expect(ids({ levels: ["master"] })).toEqual(["c"])
    expect(ids({ permissions: ["canViewAllTeams"] })).toEqual(["b"])
    expect(ids({ situations: ["invited"] })).toEqual([])
  })

  it("situação: quem já entrou está ativo mesmo com e-mail antigo devolvido", () => {
    const bounced = { status: "bounced" as const, createdAt: "2026-12-01T00:00:00Z" }
    expect(resolveSituation({ profileId: "u", lastSignInAt: "2026-12-02T00:00:00Z", lastEmail: bounced })).toBe("active")
    expect(resolveSituation({ profileId: "u", lastSignInAt: null, lastEmail: bounced })).toBe("undelivered")
    expect(resolveSituation(undefined)).toBe("invited")
  })
})

describe("revisão das alterações", () => {
  const person = { name: "João Câmara", phone: "11900000002", email: "joao@x.example" }
  const teams = [{ id: "t1", name: "Comercial" }, { id: "t2", name: "Renovações" }]
  const sales = { teamId: "t1", role: "operator" as const, functions: ["SDR" as const], permissions: [] }

  it("não acusa mudança quando só a máscara do telefone difere", () => {
    const after = { person: { ...person, phone: "(11) 90000-0002" }, memberships: [sales] }
    expect(describeUserChanges({ before: { person, memberships: [sales] }, after, teams })).toEqual([])
  })

  it("descreve entrada, saída, nível, funções e permissões", () => {
    const before = { person, memberships: [sales, { ...sales, teamId: "t2" }] }
    const promoted = { ...sales, role: "manager" as const, functions: [], permissions: ["canCreateAccountUsers" as const] }
    expect(describeUserChanges({ before, after: { person, memberships: [promoted] }, teams })).toEqual([
      "Sai do time Renovações",
      "Comercial: nível Operator → Manager",
      "Comercial: funções → nenhuma",
      "Comercial: permissões → Cadastrar usuários",
    ])
    expect(
      describeUserChanges({ before: { person, memberships: [sales] }, after: { person, memberships: [sales, emptyAccess("t2")] }, teams })
    ).toEqual(["Entra no time Renovações como Operator"])
  })

  it("mudar o nível tira só o que ele não comporta", () => {
    const manager = { ...sales, role: "manager" as const, permissions: ["canCreateAccountUsers" as const, "canViewAllTeams" as const] }
    expect(withLevel(manager, "backoffice").permissions).toEqual(["canViewAllTeams"])
    expect(withLevel(manager, "operator").permissions).toEqual([])
  })
})

describe("datas e nomes", () => {
  const now = new Date("2026-12-29T15:00:00-03:00")

  it("diz há quanto tempo foi", () => {
    expect(formatElapsed("2026-12-29T14:52:00-03:00", now)).toBe("Há 8 min")
    expect(formatElapsed("2026-12-29T09:00:00-03:00", now)).toBe("Há 6 h")
    expect(formatElapsed("2026-12-28T23:30:00-03:00", now)).toBe("Ontem, 23:30")
    expect(formatElapsed("2026-12-27T23:30:00-03:00", now)).toBe("Há 2 dias")
    expect(formatElapsed("2026-10-01T10:00:00-03:00", now)).toBe("01/10/2026")
  })

  it("diz quando o link vence", () => {
    expect(formatExpiration("2027-01-05T14:59:00-03:00", now)).toBe("vence em 7 dias")
    expect(formatExpiration("2026-12-29T20:00:00-03:00", now)).toBe("vence em menos de 1 dia")
  })

  it("iniciais usam primeiro e último nome", () => {
    expect(initialsOf("Ana Maria Prado")).toBe("AP")
    expect(initialsOf("Ana")).toBe("A")
  })
})
