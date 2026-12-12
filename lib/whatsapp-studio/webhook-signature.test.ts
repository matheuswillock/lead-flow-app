import { createHmac } from "node:crypto"
import { describe, expect, it } from "bun:test"
import { isValidDApiWebhookSignature, resolveDApiWebhookSecrets } from "./webhook-signature"

const body = JSON.stringify({ event: "messages.received", sessionId: "team-1" })
const secret = "whsec_abc123"
const sign = (value: string, key = secret) => createHmac("sha256", key).update(value).digest("hex")

describe("isValidDApiWebhookSignature", () => {
  it("aceita assinatura correta sobre o corpo bruto", () => {
    expect(isValidDApiWebhookSignature(body, sign(body), [secret])).toBe(true)
    expect(isValidDApiWebhookSignature(body, sign(body).toUpperCase(), [secret])).toBe(true)
  })

  it("recusa assinatura errada, ausente, malformada ou de corpo alterado", () => {
    expect(isValidDApiWebhookSignature(body, sign(body, "outro"), [secret])).toBe(false)
    expect(isValidDApiWebhookSignature(body, null, [secret])).toBe(false)
    expect(isValidDApiWebhookSignature(body, "nao-e-hex", [secret])).toBe(false)
    expect(isValidDApiWebhookSignature(body, "abc", [secret])).toBe(false)
    expect(isValidDApiWebhookSignature(`${body} `, sign(body), [secret])).toBe(false)
  })

  it("aceita o segredo anterior durante a rotação", () => {
    const previous = "whsec_antigo"
    expect(isValidDApiWebhookSignature(body, sign(body, previous), [secret, previous])).toBe(true)
  })

  it("sem segredo configurado a validação fica desligada", () => {
    expect(isValidDApiWebhookSignature(body, null, [])).toBe(true)
  })
})

describe("resolveDApiWebhookSecrets", () => {
  it("lê atual e anterior do ambiente, ignorando vazios", () => {
    expect(
      resolveDApiWebhookSecrets(null, {
        DAPI_WEBHOOK_SECRET: " whsec_a ",
        DAPI_WEBHOOK_SECRET_PREVIOUS: "  ",
      }),
    ).toEqual(["whsec_a"])
    expect(resolveDApiWebhookSecrets(null, {})).toEqual([])
  })

  it("o Backoffice vale por campo e o ambiente cobre o que faltar", () => {
    const env = { DAPI_WEBHOOK_SECRET: "whsec_env", DAPI_WEBHOOK_SECRET_PREVIOUS: "whsec_env_old" }
    expect(
      resolveDApiWebhookSecrets({ webhookSecret: null, webhookSecretPrevious: null }, env),
    ).toEqual(["whsec_env", "whsec_env_old"])
    expect(
      resolveDApiWebhookSecrets({ webhookSecret: "whsec_db", webhookSecretPrevious: "whsec_db_old" }, env),
    ).toEqual(["whsec_db", "whsec_db_old"])
  })

  it("com segredo no Backoffice, a env anterior é ignorada (encerrar rotação revoga)", () => {
    const env = { DAPI_WEBHOOK_SECRET: "whsec_env", DAPI_WEBHOOK_SECRET_PREVIOUS: "whsec_env_old" }
    expect(
      resolveDApiWebhookSecrets({ webhookSecret: " whsec_db ", webhookSecretPrevious: null }, env),
    ).toEqual(["whsec_db"])
  })
})
