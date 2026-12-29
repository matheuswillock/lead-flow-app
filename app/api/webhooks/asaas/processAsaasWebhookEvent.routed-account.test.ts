import { beforeEach, describe, expect, it, mock } from "bun:test"

// Achado do Codex (PR #1628, P1): a validação ignorava o evento atrasado da
// recorrência antiga, mas a sincronização seguinte gravava o vencimento velho
// no perfil. O acesso usa a menor das datas, então o período pago caía.

mock.module("@/lib/cache/invalidation", () => ({
  invalidateAccountAccessStatusCache: () => {},
}))

mock.module("@/app/api/infra/data/repositories/payment/PaymentRepository", () => ({
  PaymentRepository: class {},
}))

const validationWebhookMock = mock(async () => ({ success: true, isPaid: false, message: "ok" }))
mock.module("@/app/api/services/PaymentValidation/PaymentValidationService", () => ({
  PaymentValidationService: class {
    processWebhook = validationWebhookMock
  },
}))

const isHandedOverMock = mock(async () => false)
const isOwnedByActiveProviderMock = mock(async () => false)
mock.module("@/app/api/useCases/providerRenewal/legacyRecurrenceCutoverStore", () => ({
  legacyRecurrenceCutoverRepository: {
    isHandedOver: isHandedOverMock,
    isOwnedByActiveProvider: isOwnedByActiveProviderMock,
  },
}))

const profileUpdateMock = mock(async (_args: unknown) => ({}))
mock.module("@/app/api/infra/data/prisma", () => ({
  prisma: {
    profile: { findFirst: async () => ({ id: "manager-1" }), update: profileUpdateMock },
  },
}))

const { processAsaasWebhookEvent } = await import("./processAsaasWebhookEvent")

const staleUpdate = {
  event: "SUBSCRIPTION_UPDATED",
  subscription: { id: "sub_1", customer: "cus_1", cycle: "MONTHLY", nextDueDate: "04/10/2026" },
}

describe("processAsaasWebhookEvent — conta que já paga por outro provedor", () => {
  beforeEach(() => {
    profileUpdateMock.mockClear()
    validationWebhookMock.mockClear()
    isHandedOverMock.mockImplementation(async () => false)
    isOwnedByActiveProviderMock.mockImplementation(async () => false)
  })

  it("evento atrasado da recorrência antiga não grava vencimento nem ciclo no perfil", async () => {
    isOwnedByActiveProviderMock.mockImplementation(async () => true)

    await processAsaasWebhookEvent(staleUpdate, "primary")

    expect(validationWebhookMock).not.toHaveBeenCalled()
    expect(profileUpdateMock).not.toHaveBeenCalled()
  })

  it("recorrência já repassada também não é sincronizada", async () => {
    isHandedOverMock.mockImplementation(async () => true)

    await processAsaasWebhookEvent(staleUpdate, "primary")

    expect(profileUpdateMock).not.toHaveBeenCalled()
  })

  it("sem conseguir confirmar de quem é a conta, não sobrescreve o período", async () => {
    isOwnedByActiveProviderMock.mockImplementation(async () => {
      throw new Error("banco indisponível")
    })

    await processAsaasWebhookEvent(staleUpdate, "primary")

    expect(profileUpdateMock).not.toHaveBeenCalled()
  })

  it("conta que segue no provedor antigo continua sincronizada", async () => {
    await processAsaasWebhookEvent(staleUpdate, "primary")

    expect(profileUpdateMock).toHaveBeenCalledWith({
      where: { id: "manager-1" },
      data: {
        asaasSubscriptionId: "sub_1",
        asaasSubscriptionAccount: "primary",
        subscriptionCycle: "MONTHLY",
        subscriptionNextDueDate: new Date("2026-10-04"),
      },
    })
  })
})
