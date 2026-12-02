import { describe, expect, it } from "bun:test"
import type { CommercialProposal } from "../context/ProposalTypes"
import { createProposalService, joinRecipients, summarizeInvestment } from "./ProposalService"
import { PROPOSALS } from "./proposalRegistry"

const proposal: CommercialProposal = {
  token: "token-de-teste",
  recipients: ["Ana", "Bia"],
  termMonths: 3,
  maxInstallments: 6,
  deliverables: [
    { title: "E-mail marketing", volume: "", description: "", estimate: "", totalCents: 360_000 },
    { title: "Posição de SDR", volume: "", description: "", estimate: "", totalCents: 600_000 },
  ],
  inclusions: ["Acesso à plataforma"],
  whatsapp: { phone: "11939534668", message: "Quero fazer parte do Corretor Studio" },
}

describe("summarizeInvestment", () => {
  it("soma os itens do período e divide pelo número de meses e de parcelas", () => {
    const summary = summarizeInvestment(proposal)

    expect(summary.lines).toEqual([
      { label: "E-mail marketing", totalCents: 360_000, monthlyCents: 120_000 },
      { label: "Posição de SDR", totalCents: 600_000, monthlyCents: 200_000 },
    ])
    expect(summary.totalCents).toBe(960_000)
    expect(summary.monthlyCents).toBe(320_000)
    expect(summary.installments).toBe(6)
    expect(summary.installmentCents).toBe(160_000)
  })
})

describe("joinRecipients", () => {
  it("separa o último nome com 'e'", () => {
    expect(joinRecipients(["Ana"])).toBe("Ana")
    expect(joinRecipients(["Ana", "Bia"])).toBe("Ana e Bia")
    expect(joinRecipients(["Ana", "Bia", "Caio"])).toBe("Ana, Bia e Caio")
  })
})

describe("createProposalService", () => {
  const service = createProposalService([proposal])

  it("devolve a proposta com o link do WhatsApp quando o token confere", () => {
    const view = service.findByToken("token-de-teste")

    expect(view?.recipientsLabel).toBe("Ana e Bia")
    expect(view?.inclusions).toEqual(["Acesso à plataforma"])
    expect(view?.investment.totalCents).toBe(960_000)
    expect(view?.whatsappUrl).toBe(
      "https://wa.me/5511939534668?text=Quero%20fazer%20parte%20do%20Corretor%20Studio",
    )
  })

  it("não encontra nada para token desconhecido, vazio ou com outra caixa", () => {
    expect(service.findByToken("outro-token")).toBeNull()
    expect(service.findByToken("")).toBeNull()
    expect(service.findByToken("TOKEN-DE-TESTE")).toBeNull()
  })

  it("recusa proposta com telefone de WhatsApp inválido", () => {
    const broken = createProposalService([{ ...proposal, whatsapp: { phone: "123", message: "oi" } }])
    expect(() => broken.findByToken("token-de-teste")).toThrow("Telefone de WhatsApp inválido")
  })
})

describe("PROPOSALS", () => {
  it("usa tokens longos e únicos", () => {
    const tokens = PROPOSALS.map((item) => item.token)
    expect(new Set(tokens).size).toBe(tokens.length)
    for (const token of tokens) expect(token.length).toBeGreaterThanOrEqual(20)
  })

  it("mantém os valores aprovados da proposta de Gabriel Mendes e Bruno Munaro", () => {
    const view = createProposalService(PROPOSALS).findByToken("jJ8QE3npYVNdYM7fX5KNPz")

    expect(view?.recipientsLabel).toBe("Gabriel Mendes e Bruno Munaro")
    expect(view?.inclusions).toEqual(["Acesso ao Corretor Studio"])
    expect(view?.investment.totalCents).toBe(960_000)
    expect(view?.investment.monthlyCents).toBe(320_000)
    expect(view?.investment.installmentCents).toBe(160_000)
    expect(view?.whatsappUrl).toContain("https://wa.me/5511939534668?text=")
  })
})
