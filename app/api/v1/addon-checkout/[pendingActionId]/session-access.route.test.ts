import { beforeEach, describe, expect, it, mock } from "bun:test"
import { NextRequest, NextResponse } from "next/server"
import { Output } from "@/lib/output"

const PENDING_ID = "0b7f3a52-6f0e-4f6c-9a53-6d9c1f6a2b10"

const authorizeMock = mock(async (): Promise<Output> => new Output(true, [], [], "allowed"))
const getCheckoutDetailsMock = mock(async () => new Output(true, [], [], { pendingActionId: PENDING_ID }))
const checkPaymentStatusMock = mock(async () => new Output(true, [], [], { status: "pending" }))
const updateBillingTypeMock = mock(async () => new Output(true, [], [], {}))
const createPaymentMock = mock(async () => new Output(true, [], [], { paymentId: "pay_1" }))

mock.module("next/server", () => ({
  NextRequest,
  NextResponse,
  connection: mock(async () => undefined),
}))
mock.module("@/app/api/useCases/addOnCheckout/addOnCheckoutAccessComposition", () => ({
  addOnCheckoutAccessUseCase: { authorize: authorizeMock },
}))
mock.module("@/app/api/useCases/addOnCheckout/AddOnCheckoutUseCase", () => ({
  addOnCheckoutUseCase: {
    getCheckoutDetails: getCheckoutDetailsMock,
    checkPaymentStatus: checkPaymentStatusMock,
    updateBillingType: updateBillingTypeMock,
    createPayment: createPaymentMock,
  },
}))

const { GET: getDetails } = await import("./route")
const { GET: getStatus } = await import("./status/route")
const { PATCH: patchBillingType } = await import("./billing-type/route")
const { POST: pay } = await import("./pay/route")

const params = { params: Promise.resolve({ pendingActionId: PENDING_ID }) }

function makeRequest(method: string, body?: unknown, withSession = true) {
  return new NextRequest(`http://localhost/api/v1/addon-checkout/${PENDING_ID}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(withSession ? { "x-supabase-user-id": "supabase-user-1" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}

const routes = [
  { name: "GET /", call: (withSession: boolean) => getDetails(makeRequest("GET", undefined, withSession), params), spy: getCheckoutDetailsMock },
  { name: "GET /status", call: (withSession: boolean) => getStatus(makeRequest("GET", undefined, withSession), params), spy: checkPaymentStatusMock },
  { name: "PATCH /billing-type", call: (withSession: boolean) => patchBillingType(makeRequest("PATCH", { billingType: "PIX" }, withSession), params), spy: updateBillingTypeMock },
  { name: "POST /pay", call: (withSession: boolean) => pay(makeRequest("POST", { billingType: "PIX", termsAccepted: true }, withSession), params), spy: createPaymentMock },
]

describe("addon-checkout — sessão e posse da cobrança", () => {
  beforeEach(() => {
    authorizeMock.mockClear()
    authorizeMock.mockResolvedValue(new Output(true, [], [], "allowed"))
    for (const route of routes) route.spy.mockClear()
  })

  for (const route of routes) {
    describe(route.name, () => {
      it("sem sessão -> 401 e nada é executado", async () => {
        const response = await route.call(false)
        const json = await response.json()

        expect(response.status).toBe(401)
        expect(json.errorMessages).toEqual(["Não autenticado"])
        expect(authorizeMock).not.toHaveBeenCalled()
        expect(route.spy).not.toHaveBeenCalled()
      })

      it("usuário de outra conta -> 403 e nada é executado", async () => {
        authorizeMock.mockResolvedValue(new Output(false, [], ["Você não tem acesso a esta cobrança"], "forbidden"))

        const response = await route.call(true)

        expect(response.status).toBe(403)
        expect(route.spy).not.toHaveBeenCalled()
      })

      it("ação inexistente -> 404 e nada é executado", async () => {
        authorizeMock.mockResolvedValue(new Output(false, [], ["Ação pendente não encontrada"], "not_found"))

        const response = await route.call(true)

        expect(response.status).toBe(404)
        expect(route.spy).not.toHaveBeenCalled()
      })

      it("dono ou gerente da conta -> segue para o UseCase", async () => {
        const response = await route.call(true)

        expect(response.status).toBeLessThan(300)
        expect(authorizeMock).toHaveBeenCalledWith(PENDING_ID, "supabase-user-1")
        expect(route.spy).toHaveBeenCalledTimes(1)
      })
    })
  }

  it("id que não é UUID -> 404 sem consultar a posse", async () => {
    const response = await getDetails(makeRequest("GET"), { params: Promise.resolve({ pendingActionId: "e2e-platform-purchase" }) })

    expect(response.status).toBe(404)
    expect(authorizeMock).not.toHaveBeenCalled()
  })
})
