import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import {
  decryptDialerSecret,
  encryptDialerSecret,
  hashDialerWebhookSecret,
  maskDialerSecret,
  verifyConstantTimeToken,
  verifyDialerWebhookSecret,
} from "./credential-cipher"

const ORIGINAL_DIALER_KEY = process.env.DIALER_PROVIDER_ENCRYPTION_KEY
const TEST_HEX_KEY = "a".repeat(64)

describe("dialer credential cipher", () => {
  beforeEach(() => {
    process.env.DIALER_PROVIDER_ENCRYPTION_KEY = TEST_HEX_KEY
  })

  afterEach(() => {
    if (ORIGINAL_DIALER_KEY === undefined) {
      delete process.env.DIALER_PROVIDER_ENCRYPTION_KEY
    } else {
      process.env.DIALER_PROVIDER_ENCRYPTION_KEY = ORIGINAL_DIALER_KEY
    }
  })

  it("encrypts and decrypts secrets round-trip with v1 AES-256-GCM", () => {
    const plain = "3cs_sample_secret_token_123456"
    const encrypted = encryptDialerSecret(plain)

    expect(encrypted.keyId).toBe("primary")
    expect(encrypted.valueCiphertext.startsWith("v1.")).toBe(true)
    expect(encrypted.valueCiphertext).not.toContain(plain)
    expect(decryptDialerSecret(encrypted.valueCiphertext, encrypted.keyId)).toBe(plain)
  })

  it("rejects tampered ciphertext or unsupported keyId", () => {
    const encrypted = encryptDialerSecret("segredo-teste")
    expect(() => decryptDialerSecret(encrypted.valueCiphertext, "other")).toThrow()
    expect(() => decryptDialerSecret(`${encrypted.valueCiphertext}x`, "primary")).toThrow()
    expect(() => decryptDialerSecret("invalid", "primary")).toThrow()
  })

  it("verifies webhook secret hashes and constant-time tokens safely", () => {
    const secret = "webhook-secret-987654"
    const hash = hashDialerWebhookSecret(secret)

    expect(verifyDialerWebhookSecret(secret, hash)).toBe(true)
    expect(verifyDialerWebhookSecret("wrong-secret", hash)).toBe(false)
    expect(verifyDialerWebhookSecret(secret, "bad-hash")).toBe(false)

    expect(verifyConstantTimeToken("abc123", "abc123")).toBe(true)
    expect(verifyConstantTimeToken("abc123", "abc124")).toBe(false)
    expect(verifyConstantTimeToken("", "")).toBe(false)
  })

  it("masks secrets without leaking full values", () => {
    expect(maskDialerSecret("3cs_1234567890abcd")).toBe("3cs_••••abcd")
    expect(maskDialerSecret("short")).toBe("••••••••")
    expect(maskDialerSecret("")).toBeNull()
  })
})
