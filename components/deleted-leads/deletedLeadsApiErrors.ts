/** Erro de uma chamada da lixeira. A mensagem é sempre a primeira do Output da API (ou a genérica da ação). */
export class DeletedLeadsApiError extends Error {
  readonly status: number
  /** Só na purga pausada (429): até quando a exclusão definitiva está travada. */
  readonly pausedUntil: string | null
  readonly retryAfterSeconds: number | null

  constructor(input: { message: string; status: number; pausedUntil: string | null; retryAfterSeconds: number | null }) {
    super(input.message)
    this.name = "DeletedLeadsApiError"
    this.status = input.status
    this.pausedUntil = input.pausedUntil
    this.retryAfterSeconds = input.retryAfterSeconds
  }
}

type ErrorInput = {
  status: number
  body: unknown
  retryAfter: string | null
  fallback: string
}

function readFirstErrorMessage(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null
  const messages = (body as { errorMessages?: unknown }).errorMessages
  if (!Array.isArray(messages)) return null
  const first = messages[0]
  return typeof first === "string" && first.trim() !== "" ? first : null
}

function readPauseResult(body: unknown): { pausedUntil: string | null; retryAfterSeconds: number | null } {
  const result = typeof body === "object" && body !== null ? (body as { result?: unknown }).result : undefined
  if (typeof result !== "object" || result === null) return { pausedUntil: null, retryAfterSeconds: null }
  const pausedUntil = (result as { pausedUntil?: unknown }).pausedUntil
  const retry = (result as { retryAfterSeconds?: unknown }).retryAfterSeconds
  return {
    pausedUntil: typeof pausedUntil === "string" ? pausedUntil : null,
    retryAfterSeconds: typeof retry === "number" ? retry : null,
  }
}

/** Monta o erro a partir da resposta. Retry-After só vale como número inteiro. */
export function buildDeletedLeadsApiError(input: ErrorInput): DeletedLeadsApiError {
  const pause = readPauseResult(input.body)
  const headerSeconds = input.retryAfter !== null && /^\d+$/.test(input.retryAfter) ? Number(input.retryAfter) : null

  return new DeletedLeadsApiError({
    message: readFirstErrorMessage(input.body) ?? input.fallback,
    status: input.status,
    pausedUntil: pause.pausedUntil,
    retryAfterSeconds: headerSeconds ?? pause.retryAfterSeconds,
  })
}
