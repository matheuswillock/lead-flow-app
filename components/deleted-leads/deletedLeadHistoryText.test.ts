import { describe, expect, it } from "bun:test"
import { historyLines, historyTitle } from "./deletedLeadHistoryText"
import { formatDay, formatFileSize, formatLeadPhone, leadOriginLabel } from "./deletedLeadText"
import type { DeletedLeadAuditEntry } from "./deletedLeadTypes"

const statusLabel = (status: string) => (status === "scheduled" ? "Agendado" : "Nova oportunidade")

function entry(overrides: Partial<DeletedLeadAuditEntry>): DeletedLeadAuditEntry {
  return {
    id: "1",
    action: "UPDATE",
    event: "UPDATE",
    area: "lead",
    actorName: "Ana",
    source: "app",
    createdAt: "2026-12-22T15:00:00.000Z",
    before: null,
    after: null,
    changedFields: [],
    references: [],
    activityType: null,
    detail: null,
    ...overrides,
  }
}

describe("histórico em texto", () => {
  it("agendamento criado mostra data, tipo, link e convidados, sem zeros nem vazios", () => {
    const created = entry({
      event: "CREATE",
      area: "schedule",
      after: { date: "2026-12-18T17:00:00.000Z", meetingType: "online", meetingLink: "https://meet.example.test/a", extraGuests: "x@example.test", noShowCount: 0, notes: null, inviteDispatchFallbackUsed: false },
      changedFields: ["date", "meetingType", "meetingLink", "extraGuests", "noShowCount", "inviteDispatchFallbackUsed"],
    })
    expect(historyTitle(created)).toBe("Agendamento criado")
    expect(historyLines(created, statusLabel)).toEqual([
      "Data e hora: 18/12/2026 14:00",
      "Tipo: Online",
      "Link: https://meet.example.test/a",
      "Convidados: x@example.test",
    ])
  })

  it("remarcação mostra antes e depois", () => {
    const moved = entry({
      area: "schedule",
      before: { date: "2026-12-18T17:00:00.000Z" },
      after: { date: "2026-12-19T17:00:00.000Z" },
      changedFields: ["date"],
    })
    expect(historyLines(moved, statusLabel)).toEqual(["Data e hora: 18/12/2026 14:00 → 19/12/2026 14:00"])
  })

  it("troca de SDR usa os nomes e não repete 'SDR alterado'", () => {
    const changed = entry({ changedFields: ["sdr"], references: [{ field: "sdr", before: "Ana", after: "Bruno" }] })
    expect(historyLines(changed, statusLabel)).toEqual(["SDR: Ana → Bruno"])
  })

  it("pessoa já apagada, sem nome, ainda diz que houve troca", () => {
    expect(historyLines(entry({ changedFields: ["closer"] }), statusLabel)).toEqual(["Closer alterado"])
  })

  it("tag adicionada e removida mostram o nome", () => {
    const added = entry({ event: "CREATE", area: "tag", references: [{ field: "tag", before: null, after: "Quente" }] })
    const removed = entry({ event: "DELETE", area: "tag", references: [{ field: "tag", before: "Quente", after: null }] })
    expect(historyLines(added, statusLabel)).toEqual(["Tag: Quente"])
    expect(historyLines(removed, statusLabel)).toEqual(["Tag: Quente"])
  })

  it("atividade do CRM usa o tipo no título e o texto na linha", () => {
    const note = entry({ event: "CREATE", area: "activity", activityType: "schedule", detail: "Agendamento feito por Ana" })
    expect(historyTitle(note)).toBe("Agendamento")
    expect(historyLines(note, statusLabel)).toEqual(["Agendamento feito por Ana"])
  })

  it("campo fora da lista não aparece com nome técnico", () => {
    const technical = entry({ before: { purgeAfter: null }, after: { purgeAfter: "2026-12-22T15:00:00Z", status: "scheduled" }, changedFields: ["purgeAfter", "status"] })
    expect(historyLines(technical, statusLabel)).toEqual(["Status: — → Agendado"])
  })
})

describe("valores em texto", () => {
  it("data gravada sem hora não volta um dia", () => {
    expect(formatDay("2026-12-20T00:00:00.000Z")).toBe("20/12/2026")
    expect(formatDay("2026-12-21T01:30:00.000Z")).toBe("20/12/2026")
    expect(formatDay("2026-12-20")).toBe("20/12/2026")
  })

  it("telefone como no CRM, sem cortar número de outro formato", () => {
    expect(formatLeadPhone("11988776655")).toBe("(11) 98877-6655")
    expect(formatLeadPhone("+55 11 98877-6655")).toBe("(11) 98877-6655")
    expect(formatLeadPhone("+351 912 345 678")).toBe("+351 912 345 678")
  })

  it("tamanho de arquivo e origem", () => {
    expect(formatFileSize(500)).toBe("500 B")
    expect(formatFileSize(1536 * 1024)).toBe("1,5 MB")
    expect(leadOriginLabel("email_campaign")).toBe("Campanha de e-mail")
    expect(leadOriginLabel("Indicação do parceiro")).toBe("Indicação do parceiro")
  })
})
