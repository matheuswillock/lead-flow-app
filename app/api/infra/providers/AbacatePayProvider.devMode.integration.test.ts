import { describe, expect, it } from "bun:test"
import { PaymentProviderConfig } from "@/lib/payment-provider/config"
import { AbacatePayProvider } from "./AbacatePayProvider"

// Integração contra a API DEV real da AbacatePay (modo teste: nenhum dinheiro real).
// Liga com ABACATE_PAY_DEV_TEST=1 e ABACATE_PAY_DEV_API_KEY (chave de desenvolvimento).
// Com a flag ligada e sem chave, o arquivo falha: a CI não pode passar em silêncio.
const enabled = process.env.ABACATE_PAY_DEV_TEST === "1"
const apiKey = process.env.ABACATE_PAY_DEV_API_KEY?.trim() ?? ""
const API_BASE_URL = "https://api.abacatepay.com"
const NETWORK_TIMEOUT_MS = 30_000

if (enabled && apiKey === "") {
  throw new Error("ABACATE_PAY_DEV_TEST=1 exige ABACATE_PAY_DEV_API_KEY com chave de desenvolvimento")
}

const describeLive = enabled ? describe : describe.skip

// Só a chave de API é usada nas chamadas; os demais campos da config são validados
// como preenchidos, mas não entram no tráfego com a API.
const provider = enabled
  ? new AbacatePayProvider(
      PaymentProviderConfig.create({
        apiKey,
        publicKey: "pk_dev_not_used_by_api_calls",
        webhookSecret: "not-used-in-this-test",
        environment: "DEV",
        devMode: true,
      }),
    )
  : null

const customer = {
  name: "Teste Integracao Lead Flow",
  email: "pagamento.integracao@example.com",
  taxId: "11144477735",
  cellphone: "11999999999",
}

async function simulatePixPayment(externalId: string): Promise<Response> {
  const url = `${API_BASE_URL}/v2/transparents/simulate-payment?id=${encodeURIComponent(externalId)}`
  return fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
  })
}

describeLive("AbacatePayProvider com a API DEV real", () => {
  it(
    "cria um PIX DEV, simula o pagamento e consulta o status CONFIRMED",
    async () => {
      if (!provider) throw new Error("provider indisponível")

      const created = await provider.createPixPayment({
        amountInCents: 100,
        customer,
        externalReference: `ci-devmode-${Date.now()}`,
      })
      expect(created).toHaveProperty("pix")
      const pixCharge = created as { externalId: string; status: string; pix: { brCode: string } }
      expect(pixCharge.status).toBe("PENDING")
      expect(pixCharge.pix.brCode.length).toBeGreaterThan(0)

      const simulated = await simulatePixPayment(pixCharge.externalId)
      expect(simulated.status).toBe(200)
      const simulatedBody = (await simulated.json()) as { success: boolean; error: unknown }
      expect(simulatedBody.success).toBe(true)
      expect(simulatedBody.error).toBeNull()

      // A API responde PAID e o provider normaliza para CONFIRMED (mapProviderStatus).
      // Tenta algumas vezes para absorver atraso entre a simulação e a consulta.
      let status = "UNKNOWN"
      for (let attempt = 0; attempt < 5 && status !== "CONFIRMED"; attempt += 1) {
        const result = await provider.getStatus({ externalId: pixCharge.externalId, method: "PIX" })
        status = result.status
        if (status !== "CONFIRMED") await new Promise((resolve) => setTimeout(resolve, 1_000))
      }
      expect(status).toBe("CONFIRMED")
    },
    NETWORK_TIMEOUT_MS,
  )
})
