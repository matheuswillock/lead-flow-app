import { describe, expect, it } from "bun:test"
import { CLIENT_DELETED_LEADS_UI } from "@/app/backoffice/(app)/clients/[masterId]/leads-excluidos/features/context/BackofficeDeletedLeadsTypes"
import { CRM_DELETED_LEADS_UI } from "@/app/backoffice/(app)/crm/leads-excluidos/features/context/BackofficeDeletedLeadsTypes"

describe("rótulos e opções de status por página", () => {
  it("cliente: status de leads de estúdio", () => {
    expect(CLIENT_DELETED_LEADS_UI.statusLabel("contract_finalized")).toBe("Negócio fechado")
    expect(CLIENT_DELETED_LEADS_UI.statusLabel("pricingRequest")).toBe("Cotação")
    expect(CLIENT_DELETED_LEADS_UI.statusLabel("status_desconhecido")).toBe("Sem status")
    const values = CLIENT_DELETED_LEADS_UI.statusOptions.map((option) => option.value)
    expect(values).toContain("pricingRequest")
    expect(values).not.toContain("deal_closed")
  })

  it("crm: status de leads do backoffice", () => {
    expect(CRM_DELETED_LEADS_UI.statusLabel("deal_closed")).toBe("Negócio fechado")
    expect(CRM_DELETED_LEADS_UI.statusLabel("new_adhesion")).toBe("Nova adesão")
    expect(CRM_DELETED_LEADS_UI.statusLabel("pricingRequest")).toBe("Sem status")
    const values = CRM_DELETED_LEADS_UI.statusOptions.map((option) => option.value)
    expect(values).toContain("new_adhesion")
    expect(values).not.toContain("pricingRequest")
  })

  it("texto do lote e link de volta são de cada página (crm não tem time)", () => {
    expect(CLIENT_DELETED_LEADS_UI.batchDescription).toContain("funil dos times")
    expect(CLIENT_DELETED_LEADS_UI.showTeamColumn).toBe(true)
    expect(CRM_DELETED_LEADS_UI.batchDescription).toContain("funil do backoffice")
    expect(CRM_DELETED_LEADS_UI.batchDescription).not.toContain("time")
    expect(CRM_DELETED_LEADS_UI.showTeamColumn).toBe(false)
    expect(CRM_DELETED_LEADS_UI.backHref).toBe("/backoffice/crm")
  })
})
