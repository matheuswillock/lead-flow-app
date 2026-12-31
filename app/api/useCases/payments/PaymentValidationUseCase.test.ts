import { describe, expect, it } from "bun:test"
import type { IPaymentValidationService } from "../../services/PaymentValidation/IPaymentValidationService"
import { PaymentValidationUseCase } from "./PaymentValidationUseCase"

function setup(handedOver: Set<string>) {
  const processed: string[] = []
  const service = {
    async validatePayment() {
      return { success: true, isPaid: false }
    },
    async processWebhook(event: string) {
      processed.push(event)
      return { success: true, isPaid: false, message: "ok" }
    },
  } as unknown as IPaymentValidationService
  const reader = {
    async isHandedOver(recurrenceId: string, accountContext: string) {
      return handedOver.has(`${accountContext}:${recurrenceId}`)
    },
  }
  return { useCase: new PaymentValidationUseCase(service, reader), processed }
}

const subscriptionEvent = (event: string, id: string) => ({
  event,
  payment: { id, customer: "cus_1", status: "INACTIVE" } as never,
  account: "primary" as const,
})

describe("PaymentValidationUseCase — recorrência repassada", () => {
  it("evento de status de uma recorrência repassada não altera a conta", async () => {
    const { useCase, processed } = setup(new Set(["primary:sub_1"]))

    for (const event of ["SUBSCRIPTION_INACTIVATED", "SUBSCRIPTION_DELETED", "SUBSCRIPTION_UPDATED"]) {
      const output = await useCase.processWebhook(subscriptionEvent(event, "sub_1"))
      expect(output.isValid).toBe(true)
    }
    expect(processed).toEqual([])
  })

  it("recorrência não repassada, ou de outra conta, segue o fluxo normal", async () => {
    const { useCase, processed } = setup(new Set(["legacy:sub_1"]))

    await useCase.processWebhook(subscriptionEvent("SUBSCRIPTION_INACTIVATED", "sub_1"))
    await useCase.processWebhook(subscriptionEvent("SUBSCRIPTION_DELETED", "sub_2"))

    expect(processed).toEqual(["SUBSCRIPTION_INACTIVATED", "SUBSCRIPTION_DELETED"])
  })

  it("eventos de cobrança não passam pela guarda", async () => {
    const { useCase, processed } = setup(new Set(["primary:sub_1"]))

    await useCase.processWebhook({
      event: "PAYMENT_RECEIVED",
      payment: { id: "pay_1", subscription: "sub_1", customer: "cus_1", status: "RECEIVED" } as never,
      account: "primary",
    })

    expect(processed).toEqual(["PAYMENT_RECEIVED"])
  })
})
