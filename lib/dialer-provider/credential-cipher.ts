import crypto from "node:crypto"

const KEY_ID = "primary"
const CIPHER_VERSION = "v1"
const IV_BYTES = 12
const TAG_BYTES = 16

export type EncryptedDialerSecret = {
  readonly keyId: string
  readonly valueCiphertext: string
}

export function encryptDialerSecret(value: string): EncryptedDialerSecret {
  const iv = crypto.randomBytes(IV_BYTES)
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
  return {
    keyId: KEY_ID,
    valueCiphertext: [
      CIPHER_VERSION,
      iv.toString("base64url"),
      cipher.getAuthTag().toString("base64url"),
      ciphertext.toString("base64url"),
    ].join("."),
  }
}

export function decryptDialerSecret(valueCiphertext: string, keyId: string): string {
  if (keyId !== KEY_ID) {
    throw new Error("Identificador da chave de credenciais da discadora não suportado")
  }
  const [version, encodedIv, encodedTag, encodedCiphertext, extra] = valueCiphertext.split(".")
  if (
    version !== CIPHER_VERSION ||
    !encodedIv ||
    !encodedTag ||
    encodedCiphertext === undefined ||
    extra
  ) {
    throw new Error("Credencial cifrada da discadora inválida")
  }

  const iv = decodeBase64Url(encodedIv)
  const tag = decodeBase64Url(encodedTag)
  const encrypted = decodeBase64Url(encodedCiphertext)
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new Error("Credencial cifrada da discadora inválida")
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8")
}

export function hashDialerWebhookSecret(secret: string): string {
  return crypto.createHash("sha256").update(secret.trim(), "utf8").digest("hex")
}

export function verifyDialerWebhookSecret(provided: string, expectedHashHex: string): boolean {
  const trimmedProvided = provided.trim()
  const trimmedExpected = expectedHashHex.trim().toLowerCase()
  if (!trimmedProvided || !/^[a-f0-9]{64}$/.test(trimmedExpected)) {
    return false
  }
  const providedHash = Buffer.from(hashDialerWebhookSecret(trimmedProvided), "hex")
  const expectedHash = Buffer.from(trimmedExpected, "hex")
  if (providedHash.length !== expectedHash.length) {
    return false
  }
  return crypto.timingSafeEqual(providedHash, expectedHash)
}

export function verifyConstantTimeToken(provided: string, expected: string): boolean {
  const a = Buffer.from(provided.trim(), "utf8")
  const b = Buffer.from(expected.trim(), "utf8")
  if (a.length === 0 || b.length === 0 || a.length !== b.length) {
    return false
  }
  return crypto.timingSafeEqual(a, b)
}

export function maskDialerSecret(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.length <= 8) return "••••••••"
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`
}

function encryptionKey(): Buffer {
  const dedicatedKey = process.env.DIALER_PROVIDER_ENCRYPTION_KEY?.trim()
  if (dedicatedKey) {
    if (!/^[a-f0-9]{64}$/i.test(dedicatedKey)) {
      throw new Error("DIALER_PROVIDER_ENCRYPTION_KEY deve conter 64 caracteres hexadecimais")
    }
    return Buffer.from(dedicatedKey, "hex")
  }

  const fallbackKey = process.env.ENCRYPTION_KEY?.trim()
  if (!fallbackKey) {
    throw new Error("DIALER_PROVIDER_ENCRYPTION_KEY ou ENCRYPTION_KEY é obrigatória")
  }
  return /^[a-f0-9]{64}$/i.test(fallbackKey)
    ? Buffer.from(fallbackKey, "hex")
    : crypto.createHash("sha256").update(fallbackKey).digest()
}

function decodeBase64Url(value: string): Buffer {
  if (!/^[a-zA-Z0-9_-]+$/.test(value)) {
    throw new Error("Credencial cifrada da discadora inválida")
  }
  const decoded = Buffer.from(value, "base64url")
  if (decoded.toString("base64url") !== value) {
    throw new Error("Credencial cifrada da discadora inválida")
  }
  return decoded
}
