import { describe, expect, it } from "bun:test"
import {
  buildLeadDeletionAuditEntry,
  getLeadDeletionConfirmationError,
  STUDIO_DELETE_LEAD_TOOL_DESCRIPTION,
} from "./leadDeletionAudit"

describe("descrição da tool studio_delete_lead", () => {
  it("diz que o lead vai para a lixeira por 30 dias e que a pausa vem após 5 exclusões em 5 minutos", () => {
    expect(STUDIO_DELETE_LEAD_TOOL_DESCRIPTION).toContain("lixeira")
    expect(STUDIO_DELETE_LEAD_TOOL_DESCRIPTION).toContain("30 dias")
    expect(STUDIO_DELETE_LEAD_TOOL_DESCRIPTION).toContain("5 exclusões em 5 minutos")
    expect(STUDIO_DELETE_LEAD_TOOL_DESCRIPTION).toContain("15 minutos")
    expect(STUDIO_DELETE_LEAD_TOOL_DESCRIPTION).not.toContain("permanente")
  })
})

const lead = { id: "l1", leadCode: "T12069R", name: "Fulano", status: "new_opportunity", teamId: "t1" }

describe("getLeadDeletionConfirmationError", () => {
  it("aceita o código do lead ignorando caixa e espaços", () => {
    expect(getLeadDeletionConfirmationError(lead, " t12069r ")).toBeNull()
  })

  it("recusa código diferente e orienta a pedir autorização ao usuário", () => {
    const message = getLeadDeletionConfirmationError(lead, "OUTRO")
    expect(message).toContain("autorização explícita")
    expect(message).toContain("confirmLeadCode")
  })

  it("descreve a exclusão como ida à lixeira de 30 dias, não como exclusão permanente", () => {
    const message = getLeadDeletionConfirmationError(lead, "OUTRO")
    expect(message).toContain("lixeira")
    expect(message).toContain("30 dias")
    expect(message).not.toContain("é permanente")
  })

  it("recusa quando o lead não tem código (nunca confirma por vazio)", () => {
    expect(getLeadDeletionConfirmationError({ id: "l1", leadCode: null }, "")).not.toBeNull()
  })
})

describe("buildLeadDeletionAuditEntry", () => {
  const base = {
    lead,
    actorProfileId: "p1",
    teamId: "t1",
    grantId: "g1",
    clientId: "c1",
  }

  it("registra LEAD/DELETE com snapshot mínimo, sem dados de contato", () => {
    const entry = buildLeadDeletionAuditEntry({ ...base, outcome: "authorized", reason: "duplicado" })
    expect(entry.entityType).toBe("LEAD")
    expect(entry.action).toBe("DELETE")
    expect(entry.entityId).toBe("l1")
    expect(entry.actorProfileId).toBe("p1")
    expect(JSON.stringify(entry.before)).not.toContain("email")
    expect(entry.metadata).toMatchObject({ source: "mcp", outcome: "authorized", reason: "duplicado", confirmedLeadCode: "T12069R" })
  })

  it("registra a falha da exclusão com o erro", () => {
    const entry = buildLeadDeletionAuditEntry({ ...base, outcome: "failed", error: "boom" })
    expect(entry.metadata).toMatchObject({ outcome: "failed", error: "boom" })
  })
})
