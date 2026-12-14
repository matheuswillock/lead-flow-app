import { describe, expect, it } from "bun:test"
import { filterBillableUsers, isSupportBillingEmail, isSupportBillingUser } from "./supportUsers"

describe("supportUsers", () => {
  it("reconhece e-mails de suporte e domínio @corretorstudio.com.br ignorando caixa e espaços", () => {
    expect(isSupportBillingEmail("joao@corretorstudio.com.br")).toBe(true)
    expect(isSupportBillingEmail("  MATHEUS@CORRETORSTUDIO.COM.BR ")).toBe(true)
    expect(isSupportBillingEmail("matheuswillock@gmail.com")).toBe(true)
    expect(isSupportBillingEmail("bruno@onsidemarketing.com.br")).toBe(true)
    expect(isSupportBillingEmail("dtaytson@gmail.com")).toBe(true)
    expect(isSupportBillingEmail("bgeovanaa234@gmail.com")).toBe(true)
    expect(isSupportBillingEmail("thuane@onsidemarketing.com.br")).toBe(true)
    expect(isSupportBillingEmail("marketing@onsidemarketing.com.br")).toBe(true)
    expect(isSupportBillingEmail("dudagora@gmail.com")).toBe(true)
  })

  it("não marca usuários comuns ou clientes com papel backoffice como suporte", () => {
    expect(isSupportBillingEmail("cliente@gmail.com")).toBe(false)
    expect(isSupportBillingEmail("equipe@corretoracliente.com.br")).toBe(false)
    expect(isSupportBillingEmail(null)).toBe(false)
    expect(isSupportBillingEmail("")).toBe(false)

    expect(isSupportBillingUser({ email: "equipe@corretoracliente.com.br", hasBackofficeUser: false })).toBe(false)
    expect(isSupportBillingUser({ email: "interno@parceiro.com.br", hasBackofficeUser: true })).toBe(true)
  })

  it("filtra apenas usuários cobráveis mantendo a ordem", () => {
    const result = filterBillableUsers([
      { id: "1", email: "joao@corretorstudio.com.br", hasBackofficeUser: true },
      { id: "2", email: "ana@cliente.com.br", hasBackofficeUser: false },
      { id: "3", email: "dudagora@gmail.com", hasBackofficeUser: false },
      { id: "4", email: "carlos@cliente.com.br", hasBackofficeUser: false },
    ])

    expect(result.map((u) => u.id)).toEqual(["2", "4"])
  })
})
