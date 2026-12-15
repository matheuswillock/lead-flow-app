import { describe, expect, it, mock } from "bun:test"
import { NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { PaymentMethodUnavailableError } from "@/lib/payment-methods/availability"
import { markedUnavailableOutput } from "@/lib/payment-methods/route-guard"

const createPaymentMock = mock(async () => markedUnavailableOutput(new PaymentMethodUnavailableError()))
const updateBillingTypeMock = mock(async () => markedUnavailableOutput(new PaymentMethodUnavailableError()))

mock.module("@/app/api/useCases/addOnCheckout/addOnCheckoutAccessComposition", () => ({
  addOnCheckoutAccessUseCase: { authorize: mock(async () => new Output(true, [], [], "allowed")) },
}))
mock.module("@/app/api/useCases/addOnCheckout/AddOnCheckoutUseCase", () => ({
  addOnCheckoutUseCase: { createPayment: createPaymentMock, updateBillingType: updateBillingTypeMock },
}))

const { POST: pay } = await import("./pay/route")
const { PATCH: patchBillingType } = await import("./billing-type/route")

const params = { params: Promise.resolve({ pendingActionId: "0b7f3a52-6f0e-4f6c-9a53-6d9c1f6a2b10" }) }

function makeRequest(method: string, body: unknown) {
  return new NextRequest("http://localhost/api/v1/addon-checkout/pa-1/x", {
    method,
    headers: { "Content-Type": "application/json", "x-supabase-user-id": "user-1" },
    body: JSON.stringify(body),
  })
}

describe("addon-checkout — mapeamento do método indisponível", () => {
  it("POST /pay -> 422 quando o UseCase recusa o cartão", async () => {
    const response = await pay(makeRequest("POST", { billingType: "CREDIT_CARD", termsAccepted: true }), params)
    const json = await response.json()

    expect(response.status).toBe(422)
    expect(json.isValid).toBe(false)
    expect(json.errorMessages[0]).toContain("PIX")
  })

  it("PATCH /billing-type -> 422 quando o UseCase recusa o cartão", async () => {
    const response = await patchBillingType(makeRequest("PATCH", { billingType: "CREDIT_CARD" }), params)

    expect(response.status).toBe(422)
  })

  it("falhas comuns continuam 400", async () => {
    createPaymentMock.mockResolvedValueOnce(new Output(false, [], ["Esta ação já foi processada"], null))

    const response = await pay(makeRequest("POST", { billingType: "PIX", termsAccepted: true }), params)

    expect(response.status).toBe(400)
  })

  it("sucesso continua 201", async () => {
    createPaymentMock.mockResolvedValueOnce(new Output(true, ["ok"], [], { paymentId: "pay_1" }))

    const response = await pay(makeRequest("POST", { billingType: "PIX", termsAccepted: true }), params)

    expect(response.status).toBe(201)
  })

  it("sem aceite dos termos responde 400 e não cria cobrança", async () => {
    createPaymentMock.mockClear()

    const response = await pay(makeRequest("POST", { billingType: "PIX" }), params)
    const json = await response.json()

    expect(response.status).toBe(400)
    expect(json.errorMessages).toEqual(["Aceite os termos de uso para continuar."])
    expect(createPaymentMock).not.toHaveBeenCalled()
  })
})
