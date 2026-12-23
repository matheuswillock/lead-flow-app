import { describe, expect, it } from "bun:test"
import {
  questionTitle,
  toCardActivityPayload,
  toCardAnswerText,
  toCardCustomFieldValue,
  toCardPerson,
  toCardQuoteSummary,
} from "./deletedLeadCardMapper"

describe("toCardActivityPayload", () => {
  it("mantém só o que o card mostra: token, link público, conversa e participantes ficam de fora", () => {
    const safe = toCardActivityPayload({
      kind: "plan_quote",
      quoteName: "Cotação A",
      shareToken: "segredo",
      conversationId: "conversa",
      participants: ["a@example.test"],
      metadata: { raw: true },
      assigneeMentions: [{ profileId: "perfil", label: "Ana" }, { profileId: "sem-nome" }],
    })
    expect(safe).toEqual({ kind: "plan_quote", quoteName: "Cotação A", assigneeMentions: [{ label: "Ana" }] })
  })

  it("payload que não é objeto vira null", () => {
    expect(toCardActivityPayload(null)).toBeNull()
    expect(toCardActivityPayload(["x"])).toBeNull()
  })
})

describe("toCardPerson", () => {
  it("usa o nome; sem nome, o e-mail; sem perfil, null", () => {
    expect(toCardPerson({ fullName: "Ana", email: "a@example.test", profileIconUrl: "/a.png" })).toEqual({ name: "Ana", avatarUrl: "/a.png" })
    expect(toCardPerson({ fullName: " ", email: "a@example.test", profileIconUrl: null })?.name).toBe("a@example.test")
    expect(toCardPerson(null)).toBeNull()
  })
})

describe("valores em texto", () => {
  it("resposta de formulário nunca vira JSON cru", () => {
    expect(toCardAnswerText(["Sim", "Talvez"])).toBe("Sim, Talvez")
    expect(toCardAnswerText({ cidade: "Recife", uf: "PE", bairro: null })).toBe("Recife, PE")
    expect(toCardAnswerText(true)).toBe("Sim")
    expect(toCardAnswerText(null)).toBe("—")
    expect(toCardAnswerText([])).toBe("—")
  })

  it("campo personalizado aceita escalar e lista de textos", () => {
    expect(toCardCustomFieldValue(3)).toBe(3)
    expect(toCardCustomFieldValue(["a", 1])).toEqual(["a"])
    expect(toCardCustomFieldValue({ x: 1 })).toBeNull()
  })

  it("resumo da cotação e título da pergunta toleram dado ausente", () => {
    expect(toCardQuoteSummary({ min: 120.5, vidas: 3 })).toEqual({ minPrice: 120.5, lives: 3 })
    expect(toCardQuoteSummary(null)).toEqual({ minPrice: null, lives: null })
    expect(questionTitle({ title: "Qual o plano?" })).toBe("Qual o plano?")
    expect(questionTitle(null)).toBe("Pergunta")
  })
})
