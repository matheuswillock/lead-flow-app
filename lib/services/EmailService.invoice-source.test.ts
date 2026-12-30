import { beforeEach, describe, expect, it, mock, spyOn } from "bun:test"

const logDispatches = mock(async (_input: unknown) => undefined)

mock.module("@/lib/email/log-profile-email-dispatches", () => ({
  logResendDispatchesForRecipients: logDispatches,
}))

const { createEmailService } = await import("./EmailService")

/** Serviço real com o envio ao provedor de e-mail trocado, para nada sair do processo. */
function makeService() {
  const service = createEmailService()
  spyOn(service as unknown as { sendEmailDirect: () => Promise<unknown> }, "sendEmailDirect").mockResolvedValue({
    success: true,
    data: { data: { id: "resend-id-1" } },
  })
  return service
}

const addOn = {
  masterName: "Dono",
  masterEmail: "dono@example.com",
  addonType: "user" as const,
  addonLabel: "Usuário adicional",
  totalCharge: 50,
  remainingMonths: 1,
}

/** Sem `sourceId` o envio não aparece no histórico da fatura no backoffice. */
describe("EmailService — vínculo do e-mail com a fatura", () => {
  beforeEach(() => logDispatches.mockClear())

  it("add-on pendente leva o id da ação que está no link de pagamento", async () => {
    const id = "0b0e2f0a-5a0e-4a53-9a30-3f8f0f0c1a11"
    await makeService().sendAddOnPendingPaymentEmail({
      ...addOn,
      checkoutUrl: `https://app.example.com/addon-checkout/${id}?origem=email`,
    })
    expect(logDispatches).toHaveBeenCalledWith(
      expect.objectContaining({ sourceType: "addon_pending_payment", sourceId: id })
    )
  })

  it("ordem de alteração leva o id da ordem", async () => {
    await makeService().sendSubscriptionChangeOrderPaymentEmail({
      changeOrderId: "ordem-1",
      userName: "Dono",
      userEmail: "dono@example.com",
      currentProductName: "Mensal",
      targetProductName: "Anual",
      targetCycleLabel: "Anual",
      chargeAmount: 100,
      invoiceUrl: "https://pay.example.com/1",
    } as never)
    expect(logDispatches).toHaveBeenCalledWith(expect.objectContaining({ sourceId: "ordem-1" }))
  })
})
