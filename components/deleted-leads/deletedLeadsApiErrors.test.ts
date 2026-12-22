import { describe, expect, it } from "bun:test"
import { buildDeletedLeadsApiError } from "./deletedLeadsApiErrors"

const FALLBACK = "Não foi possível carregar os leads excluídos."

describe("buildDeletedLeadsApiError", () => {
  it("usa a primeira mensagem do Output da API", () => {
    const error = buildDeletedLeadsApiError({
      status: 409,
      body: {
        isValid: false,
        successMessages: [],
        errorMessages: ["Já existe um lead ativo com este e-mail (E2EX1 - Ana)."],
        result: { status: "conflict" },
      },
      retryAfter: null,
      fallback: FALLBACK,
    })
    expect(error.message).toBe("Já existe um lead ativo com este e-mail (E2EX1 - Ana).")
    expect(error.status).toBe(409)
  })

  it("corpo que não é um Output cai na mensagem genérica da ação", () => {
    const error = buildDeletedLeadsApiError({ status: 500, body: "<html>erro</html>", retryAfter: null, fallback: FALLBACK })
    expect(error.message).toBe(FALLBACK)
    expect(error.status).toBe(500)
  })

  it("lista de mensagens vazia também cai na genérica", () => {
    const error = buildDeletedLeadsApiError({
      status: 400,
      body: { isValid: false, errorMessages: [], result: null },
      retryAfter: null,
      fallback: FALLBACK,
    })
    expect(error.message).toBe(FALLBACK)
  })

  it("429 da purga traz o fim da pausa e o Retry-After", () => {
    const error = buildDeletedLeadsApiError({
      status: 429,
      body: {
        isValid: false,
        errorMessages: ["Exclusão de leads pausada até 15:10: o time excluiu 5 leads em 5 minutos."],
        result: { status: "paused", pausedUntil: "2026-12-22T18:10:00.000Z", retryAfterSeconds: 600 },
      },
      retryAfter: "600",
      fallback: FALLBACK,
    })
    expect(error.status).toBe(429)
    expect(error.pausedUntil).toBe("2026-12-22T18:10:00.000Z")
    expect(error.retryAfterSeconds).toBe(600)
  })

  it("Retry-After inválido não vira número", () => {
    const error = buildDeletedLeadsApiError({ status: 429, body: null, retryAfter: "depois", fallback: FALLBACK })
    expect(error.retryAfterSeconds).toBeNull()
  })

  it("403 mantém o status para a tela mostrar acesso restrito", () => {
    const error = buildDeletedLeadsApiError({
      status: 403,
      body: { isValid: false, errorMessages: ["Apenas o master ou o gerente do time pode acessar a lixeira de leads."], result: null },
      retryAfter: null,
      fallback: FALLBACK,
    })
    expect(error.status).toBe(403)
  })
})
