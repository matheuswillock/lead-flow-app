import { createHmac, timingSafeEqual } from "node:crypto"

export interface StoredDApiWebhookSecrets {
  webhookSecret?: string | null
  webhookSecretPrevious?: string | null
}

/**
 * Segredos HMAC aceitos nos webhooks da D-API. O configurado no Backoffice vale por campo;
 * a variável de ambiente é só o fallback. O atual vem primeiro; o anterior só existe
 * durante a rotação (a D-API invalida o antigo ao gerar um novo, então aceitamos os dois
 * até todos os envios em voo terminarem).
 */
export function resolveDApiWebhookSecrets(
  stored: StoredDApiWebhookSecrets | null,
  env: Record<string, string | undefined> = process.env,
): string[] {
  return [
    stored?.webhookSecret?.trim() || env.DAPI_WEBHOOK_SECRET,
    stored?.webhookSecretPrevious?.trim() || env.DAPI_WEBHOOK_SECRET_PREVIOUS,
  ]
    .map((value) => value?.trim() ?? "")
    .filter((value) => value.length > 0)
}

function matchesSignature(rawBody: string, signatureHex: string, secret: string): boolean {
  const expected = createHmac("sha256", secret).update(rawBody).digest()
  const received = Buffer.from(signatureHex, "hex")
  return received.length === expected.length && timingSafeEqual(received, expected)
}

/**
 * Valida `X-DAPI-Signature` (HMAC-SHA256 hex do corpo bruto, segredo inteiro incluindo `whsec_`).
 * Sem segredo configurado a validação fica desligada (retorna `true`), porque a assinatura é
 * opcional na D-API e liga por conta; com segredo, assinatura ausente ou errada é recusada.
 */
export function isValidDApiWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secrets: string[],
): boolean {
  if (secrets.length === 0) return true
  if (!signatureHeader) return false

  const signature = signatureHeader.trim()
  if (!/^[0-9a-f]+$/i.test(signature) || signature.length % 2 !== 0) return false

  return secrets.some((secret) => matchesSignature(rawBody, signature, secret))
}
