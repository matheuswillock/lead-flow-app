import { beforeEach, describe, expect, it, mock } from "bun:test"
import { Prisma } from "@prisma/client"
import type { RegisterInvoiceExternalPaymentInput } from "./IInvoiceExternalPaymentRepository"

const calls: string[] = []

const tx = {
  invoiceExternalPayment: {
    create: mock(async (..._args: unknown[]) => {
      calls.push("create")
      return {}
    }),
  },
  profile: {
    findUnique: mock(
      async (..._args: unknown[]): Promise<any> => ({
        subscriptionNextDueDate: new Date("2026-11-05T00:00:00.000Z"),
        subscriptionStatus: "past_due",
      })
    ),
    update: mock(async (..._args: unknown[]) => {
      calls.push("profile.update")
      return {}
    }),
  },
  profileSubscription: {
    findUnique: mock(
      async (..._args: unknown[]): Promise<any> => ({
        subscriptionNextDueDate: new Date("2026-11-05T00:00:00.000Z"),
        subscriptionStatus: "past_due",
        subscriptionCycle: "MONTHLY",
      })
    ),
    updateMany: mock(async (..._args: unknown[]) => {
      calls.push("subscription.updateMany")
      return { count: 1 }
    }),
  },
}

mock.module("@/app/api/infra/data/prisma", () => ({
  prisma: {
    // Reproduz o contrato do Prisma: a falha dentro do callback propaga e desfaz a transação.
    $transaction: async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
  },
}))

const { InvoiceExternalPaymentRepository } = await import("./InvoiceExternalPaymentRepository")

const baseInput = (
  overrides: Partial<RegisterInvoiceExternalPaymentInput> = {}
): RegisterInvoiceExternalPaymentInput => ({
  profileId: "master-1",
  asaasPaymentId: "pay_9",
  asaasAccount: "primary",
  asaasSubscriptionId: "sub_1",
  amount: 199.9,
  dueDate: new Date("2026-11-05T00:00:00.000Z"),
  description: "Assinatura",
  reference: "PIX-1",
  proofUrl: null,
  additionalProofUrls: [],
  operatorId: "op-1",
  paidAt: new Date("2026-11-29T12:00:00.000Z"),
  renewSubscription: true,
  cancelCharge: async () => {
    calls.push("cancel")
    return { ok: true as const }
  },
  now: new Date("2026-11-29T12:00:00.000Z"),
  ...overrides,
})

describe("InvoiceExternalPaymentRepository.register", () => {
  beforeEach(() => {
    calls.length = 0
    tx.invoiceExternalPayment.create.mockClear()
    tx.profile.update.mockClear()
    tx.profileSubscription.updateMany.mockClear()
  })

  it("renovação: grava a baixa, avança um ciclo a partir do vencimento anterior e deixa a assinatura ativa, depois cancela a cobrança", async () => {
    const result = await new InvoiceExternalPaymentRepository().register(baseInput())

    expect(result).toEqual({ created: true, renewedUntil: new Date("2026-12-05T00:00:00.000Z") })
    const expected = {
      subscriptionStatus: "active",
      subscriptionNextDueDate: new Date("2026-12-05T00:00:00.000Z"),
    }
    expect(tx.profile.update).toHaveBeenCalledWith({ where: { id: "master-1" }, data: expected })
    expect(tx.profileSubscription.updateMany).toHaveBeenCalledWith({
      where: { profileId: "master-1" },
      data: expected,
    })
    expect(calls).toEqual(["create", "profile.update", "subscription.updateMany", "cancel"])
  })

  it("cobrança sem assinatura grava só a baixa, sem tocar na assinatura", async () => {
    const result = await new InvoiceExternalPaymentRepository().register(
      baseInput({ renewSubscription: false, asaasSubscriptionId: null })
    )

    expect(result).toEqual({ created: true, renewedUntil: null })
    expect(tx.profile.update).not.toHaveBeenCalled()
    expect(tx.profileSubscription.updateMany).not.toHaveBeenCalled()
  })

  it("não renova assinatura cancelada nem por fatura mais antiga que o vencimento atual", async () => {
    tx.profileSubscription.findUnique.mockImplementationOnce(async () => ({
      subscriptionNextDueDate: new Date("2026-11-05T00:00:00.000Z"),
      subscriptionStatus: "canceled",
      subscriptionCycle: "MONTHLY",
    }))
    const canceled = await new InvoiceExternalPaymentRepository().register(baseInput())
    expect(canceled).toEqual({ created: true, renewedUntil: null })

    const older = await new InvoiceExternalPaymentRepository().register(
      baseInput({ dueDate: new Date("2026-10-05T00:00:00.000Z") })
    )
    expect(older).toEqual({ created: true, renewedUntil: null })
    expect(tx.profile.update).not.toHaveBeenCalled()
  })

  it("baixa já registrada (violação de unicidade) não renova nem cancela de novo", async () => {
    tx.invoiceExternalPayment.create.mockImplementationOnce(async () => {
      throw new Prisma.PrismaClientKnownRequestError("Unique", { code: "P2002", clientVersion: "test" })
    })

    const result = await new InvoiceExternalPaymentRepository().register(baseInput())

    expect(result).toEqual({ created: false, renewedUntil: null })
    expect(tx.profile.update).not.toHaveBeenCalled()
    expect(calls).not.toContain("cancel")
  })

  it("falha no cancelamento no Asaas devolve o erro e propaga para desfazer a transação", async () => {
    const result = await new InvoiceExternalPaymentRepository().register(
      baseInput({ cancelCharge: async () => ({ ok: false as const, error: "Não foi possível cancelar" }) })
    )

    expect(result).toEqual({ created: false, renewedUntil: null, cancelError: "Não foi possível cancelar" })
  })

  it("propaga erros inesperados do banco", async () => {
    tx.invoiceExternalPayment.create.mockImplementationOnce(async () => {
      throw new Error("conexão perdida")
    })

    await expect(new InvoiceExternalPaymentRepository().register(baseInput())).rejects.toThrow("conexão perdida")
  })
})
