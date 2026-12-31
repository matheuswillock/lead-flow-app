export interface DialerProviderErrorOptions {
  readonly status: number
  readonly code: string
  readonly rawMessage?: string
  readonly transactionId?: string | null
  readonly retryAfterSeconds?: number | null
  readonly publicMessage?: string
}

export class DialerProviderError extends Error {
  public readonly status: number
  public readonly code: string
  public readonly transactionId: string | null
  public readonly retryAfterSeconds: number | null
  public readonly publicMessage: string

  constructor(options: DialerProviderErrorOptions) {
    const sanitized =
      options.publicMessage ?? sanitizeDialerErrorMessage(options.rawMessage, options.status)
    super(sanitized)
    this.name = "DialerProviderError"
    this.status = options.status
    this.code = options.code
    this.transactionId = options.transactionId ?? null
    this.retryAfterSeconds = options.retryAfterSeconds ?? null
    this.publicMessage = sanitized
  }
}

const KNOWN_VENDOR_PATTERN = /\b(?:3\s*c\s*plus|threecplus|vox-socket)\b/gi
const KNOWN_DOMAIN_PATTERN = /[a-z0-9.-]*\.3c\.plus\b/gi
const SERVICE_TOKEN_PATTERN = /\b3cs_[a-zA-Z0-9_-]+\b/g
const JWT_PATTERN = /\beyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g
const URL_PATTERN = /\b(?:https?|wss?):\/\/[^\s"'<>]+/gi

export function scrubDialerSensitiveText(input: string): string {
  return input
    .replace(SERVICE_TOKEN_PATTERN, "[credencial ocultada]")
    .replace(JWT_PATTERN, "[token ocultado]")
    .replace(URL_PATTERN, "[endereço ocultado]")
    .replace(KNOWN_DOMAIN_PATTERN, "discadora")
    .replace(KNOWN_VENDOR_PATTERN, "discadora")
    .trim()
}

export function sanitizeDialerErrorMessage(
  rawMessage: string | null | undefined,
  status?: number,
): string {
  if (status === 401 || status === 403) {
    return "Não foi possível autenticar na discadora. Verifique as credenciais configuradas no backoffice."
  }
  if (status === 404) {
    return "Recurso não encontrado na discadora."
  }
  if (status === 429) {
    return "A discadora atingiu temporariamente o limite de requisições. Tente novamente em instantes."
  }
  if (typeof status === "number" && status >= 500) {
    return "A discadora está temporariamente indisponível. Tente novamente em instantes."
  }

  if (!rawMessage || !rawMessage.trim()) {
    return "Falha ao comunicar com a discadora."
  }

  const scrubbed = scrubDialerSensitiveText(rawMessage)
  if (!scrubbed) {
    return "Falha ao comunicar com a discadora."
  }

  if (scrubbed.length > 220) {
    return "Falha ao processar a operação na discadora."
  }

  return scrubbed
}
