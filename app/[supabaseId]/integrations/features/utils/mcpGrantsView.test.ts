import { describe, expect, it } from "bun:test"
import type { TeamMcpGrantItem } from "../services/mcpIntegrationService"
import {
  formatDateTimePtBr,
  formatLastUsedRelative,
  memberRoleLabel,
  sortGrantsByLastUse,
  summarizeScopes,
} from "./mcpGrantsView"

const grant = (id: string, lastUsedAt: string | null, createdAt = "2026-12-01T10:00:00.000Z"): TeamMcpGrantItem => ({
  id,
  clientId: id,
  scopes: [],
  lastUsedAt,
  createdAt,
})

describe("sortGrantsByLastUse", () => {
  it("coloca o uso mais recente primeiro e conexões sem uso por último", () => {
    const sorted = sortGrantsByLastUse([
      grant("sem-uso", null),
      grant("antigo", "2026-12-10T09:00:00.000Z"),
      grant("recente", "2026-12-16T09:00:00.000Z"),
    ])
    expect(sorted.map((item) => item.id)).toEqual(["recente", "antigo", "sem-uso"])
  })

  it("não altera a lista original", () => {
    const original = [grant("a", null), grant("b", "2026-12-16T09:00:00.000Z")]
    sortGrantsByLastUse(original)
    expect(original[0].id).toBe("a")
  })
})

describe("formatLastUsedRelative", () => {
  const now = Date.parse("2026-12-17T12:00:00.000Z")

  it("descreve horas, dias e o caso sem uso", () => {
    expect(formatLastUsedRelative("2026-12-17T10:00:00.000Z", now)).toBe("há 2 horas")
    expect(formatLastUsedRelative("2026-12-15T12:00:00.000Z", now)).toBe("há 2 dias")
    expect(formatLastUsedRelative(null, now)).toBe("Ainda não usado")
  })

  it("trata data inválida sem quebrar", () => {
    expect(formatLastUsedRelative("nao-e-data", now)).toBe("Último uso indisponível")
  })
})

describe("formatDateTimePtBr", () => {
  it("mostra data e hora, e traço quando não há data", () => {
    const text = formatDateTimePtBr("2026-12-17T15:07:00.000Z")
    expect(text).toMatch(/^\d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}$/)
    expect(formatDateTimePtBr(null)).toBe("—")
    expect(formatDateTimePtBr("nao-e-data")).toBe("—")
  })
})

describe("memberRoleLabel", () => {
  it("mostra manager e backoffice pelo papel", () => {
    expect(memberRoleLabel({ memberRole: "manager", memberFunctions: [] })).toBe("Manager")
    expect(memberRoleLabel({ memberRole: "backoffice", memberFunctions: [] })).toBe("Backoffice")
  })

  it("mostra SDR ou Closer para operador com a função", () => {
    expect(memberRoleLabel({ memberRole: "operator", memberFunctions: ["SDR"] })).toBe("SDR")
    expect(memberRoleLabel({ memberRole: "operator", memberFunctions: ["CLOSER"] })).toBe("Closer")
  })

  it("usa Operador quando não há função de vendas nem papel conhecido", () => {
    expect(memberRoleLabel({ memberRole: "operator", memberFunctions: [] })).toBe("Operador")
    expect(memberRoleLabel({ memberRole: null })).toBe("Operador")
  })
})

describe("summarizeScopes", () => {
  it("traduz escopos e remove rótulos repetidos", () => {
    expect(summarizeScopes(["leads:read", "leads:read", "simulator:read"])).toBe("Ver leads · Simulador")
  })
})
