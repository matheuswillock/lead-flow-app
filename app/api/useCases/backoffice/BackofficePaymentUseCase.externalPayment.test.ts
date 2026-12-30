import { describe, expect, it, mock } from "bun:test"
import { Output } from "@/lib/output"
import {
  executeMarkBackofficePaymentPaidExternally,
  type BackofficePaymentExternalPaymentDeps,
} from "./markBackofficePaymentExternally"

const actor = {
  profileId: "op-1",
  backofficeUserId: "bo-1",
  backofficeEmail: "ops@corretorstudio.com",
}

const input = { reference: "PIX-77", proofUrl: "https://cdn.example.com/rec.pdf" }
const now = new Date("2026-11-29T12:00:00.000Z")

const openPayment = {
  id: "bp-1",
  clientId: "client-1",
  asaasPaymentId: null as string | null,
  asaasAccount: "primary" as const,
  provider: null as string | null,
  billingType: "PIX",
  status: "PENDING",
  amount: "150.50",
  dueDate: null,
  description: "Consultoria",
  invoiceUrl: null,
  pixQrCode: null,
  pixPayload: null,
  createdByProfileId: null,
  externalPayment: null,
  createdAt: now,
  updatedAt: now,
}

const providerAttempt = {
  id: "att-1",
  ownerType: "BACKOFFICE_PAYMENT",
  ownerId: "bp-1",
  provider: "ABACATE_PAY",
  environment: "PRODUCTION" as const,
  externalAccountContext: "default",
  externalId: "bill_1",
  paymentInstructions: { method: "PIX" },
  status: "PENDING",
}

function makeDeps(
  payment: Record<string, unknown> | null = openPayment,
  overrides: Partial<BackofficePaymentExternalPaymentDeps> = {}
): BackofficePaymentExternalPaymentDeps {
  return {
    paymentRepo: {
      findById: mock(async () => payment as never),
      recordExternalPayment: mock(async () => true),
      findLatestProviderAttempt: mock(async () => null),
    },
    queryProviderStatus: mock(async () => ({ status: "EXPIRED" })),
    cancelAsaasPayment: mock(async () => ({ ok: true as const })),
    guardLegacyInvoiceWrite: mock(async () => null),
    settle: mock(async () => {}),
    notifySale: mock(async () => {}),
    findBuyerEmail: mock(async () => "cliente@example.com"),
    now: () => now,
    ...overrides,
  }
}

const run = (deps: BackofficePaymentExternalPaymentDeps, body: { reference: string; proofUrl?: string | null } = input) =>
  executeMarkBackofficePaymentPaidExternally("bp-1", body, actor, deps)

describe("baixa externa da cobrança avulsa do backoffice", () => {
  it("grava a baixa, liquida pelo caminho do webhook (owner BACKOFFICE_PAYMENT) e notifica a venda", async () => {
    const deps = makeDeps()

    const output = await run(deps)

    expect(output.isValid).toBe(true)
    expect(deps.paymentRepo.recordExternalPayment).toHaveBeenCalledWith("bp-1", {
      reference: "PIX-77",
      proofUrl: "https://cdn.example.com/rec.pdf",
      operatorId: "op-1",
      paidAt: now.toISOString(),
    })
    expect(deps.settle).toHaveBeenCalledWith({
      ownerId: "bp-1",
      externalId: "PIX-77",
      amountInCents: 15050,
      paidAt: now,
      audit: { actorProfileId: "op-1", source: "backoffice" },
    })
    expect(deps.notifySale).toHaveBeenCalledWith(
      expect.objectContaining({
        saleOrigin: "standalone_charge",
        saleId: "bp-1",
        paymentId: "bp-1",
        planName: "Consultoria",
        amountCents: 15050,
        provider: "EXTERNAL",
        buyerEmail: "cliente@example.com",
      })
    )
    expect(output.result).toMatchObject({ id: "bp-1", status: "RECEIVED" })
  })

  it("a venda sai mesmo sem e-mail do cliente (lookup falha), com o e-mail vazio", async () => {
    const deps = makeDeps(openPayment, {
      findBuyerEmail: mock(async () => {
        throw new Error("banco indisponível")
      }),
    })

    const output = await run(deps)

    expect(output.isValid).toBe(true)
    expect(deps.notifySale).toHaveBeenCalledWith(expect.objectContaining({ buyerEmail: "" }))
  })

  it("aceita cobrança vencida", async () => {
    const deps = makeDeps({ ...openPayment, status: "OVERDUE" })

    expect((await run(deps)).isValid).toBe(true)
  })

  it("recusa cobrança paga, cancelada ou falha sem gravar, liquidar nem notificar", async () => {
    for (const status of ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "CANCELED", "FAILED", "REFUNDED"]) {
      const deps = makeDeps({ ...openPayment, status })

      const output = await run(deps)

      expect(output.isValid).toBe(false)
      expect(deps.paymentRepo.recordExternalPayment).not.toHaveBeenCalled()
      expect(deps.settle).not.toHaveBeenCalled()
      expect(deps.notifySale).not.toHaveBeenCalled()
    }
  })

  it("é idempotente: chamar de novo depois da baixa recusa como já paga", async () => {
    const deps = makeDeps({ ...openPayment, status: "RECEIVED", externalPayment: { reference: "PIX-77" } })

    const output = await run(deps)

    expect(output.errorMessages[0]).toContain("já foi paga")
    expect(deps.settle).not.toHaveBeenCalled()
  })

  it("não liquida nem notifica quando a gravação perde a corrida para outra baixa", async () => {
    const deps = makeDeps(openPayment)
    deps.paymentRepo.recordExternalPayment = mock(async () => false)

    const output = await run(deps)

    expect(output.isValid).toBe(false)
    expect(deps.settle).not.toHaveBeenCalled()
    expect(deps.notifySale).not.toHaveBeenCalled()
  })

  it("recusa cobrança inexistente, referência vazia e comprovante que não é http(s)", async () => {
    expect((await run(makeDeps(null))).errorMessages[0]).toContain("não encontrada")

    const deps = makeDeps()
    expect((await run(deps, { reference: "  ", proofUrl: null })).isValid).toBe(false)
    expect((await run(deps, { reference: "PIX-1", proofUrl: "ftp://x/y.pdf" })).isValid).toBe(false)
    expect(deps.paymentRepo.recordExternalPayment).not.toHaveBeenCalled()
  })

  describe("cobrança Asaas", () => {
    const asaasPayment = { ...openPayment, asaasPaymentId: "pay_7", asaasAccount: "primary" as const }

    it("cancela a cobrança aberta no Asaas antes de gravar a baixa", async () => {
      const calls: string[] = []
      const deps = makeDeps(asaasPayment, {
        cancelAsaasPayment: mock(async () => {
          calls.push("cancel")
          return { ok: true as const }
        }),
      })
      deps.paymentRepo.recordExternalPayment = mock(async () => {
        calls.push("record")
        return true
      })

      expect((await run(deps)).isValid).toBe(true)
      expect(deps.cancelAsaasPayment).toHaveBeenCalledWith("pay_7", "primary")
      expect(calls).toEqual(["cancel", "record"])
      expect(deps.notifySale).toHaveBeenCalledWith(expect.objectContaining({ paymentId: "pay_7" }))
    })

    it("não grava quando o cancelamento falha ou a conta legada não tem permissão de escrita", async () => {
      const cancelFails = makeDeps(asaasPayment, {
        cancelAsaasPayment: mock(async () => ({ ok: false as const, error: "Não foi possível cancelar a cobrança no Asaas" })),
      })
      expect((await run(cancelFails)).errorMessages[0]).toContain("cancelar a cobrança")
      expect(cancelFails.paymentRepo.recordExternalPayment).not.toHaveBeenCalled()

      const legacy = makeDeps(asaasPayment, {
        guardLegacyInvoiceWrite: mock(async () => new Output(false, [], ["Fatura da conta legada"], null)),
      })
      expect((await run(legacy)).isValid).toBe(false)
      expect(legacy.cancelAsaasPayment).not.toHaveBeenCalled()
      expect(legacy.paymentRepo.recordExternalPayment).not.toHaveBeenCalled()
    })
  })

  describe("cobrança de provedor (AbacatePay)", () => {
    const providerPayment = { ...openPayment, provider: "ABACATE_PAY" }
    const withAttempt = (status: string, attempt = providerAttempt) => {
      const deps = makeDeps(providerPayment, { queryProviderStatus: mock(async () => ({ status })) })
      deps.paymentRepo.findLatestProviderAttempt = mock(async () => attempt)
      return deps
    }

    it("nunca chama o Asaas e libera a baixa quando a cobrança do provedor expirou", async () => {
      const deps = withAttempt("EXPIRED")

      expect((await run(deps)).isValid).toBe(true)
      expect(deps.cancelAsaasPayment).not.toHaveBeenCalled()
      expect(deps.queryProviderStatus).toHaveBeenCalledTimes(1)
    })

    it("bloqueia a baixa com cobrança aberta (PENDING/UNKNOWN) porque o provedor não cancela", async () => {
      for (const status of ["PENDING", "UNKNOWN"]) {
        const deps = withAttempt(status)

        const output = await run(deps)

        expect(output.isValid).toBe(false)
        expect(output.errorMessages[0]).toContain("cobrança aberta no provedor")
        expect(deps.paymentRepo.recordExternalPayment).not.toHaveBeenCalled()
      }
    })

    it("bloqueia a baixa quando a cobrança já está paga no provedor (tentativa local ou consulta)", async () => {
      const confirmedLocally = withAttempt("EXPIRED", { ...providerAttempt, status: "CONFIRMED" })
      expect((await run(confirmedLocally)).errorMessages[0]).toContain("já está paga no provedor")
      expect(confirmedLocally.queryProviderStatus).not.toHaveBeenCalled()

      const confirmedRemotely = withAttempt("CONFIRMED")
      expect((await run(confirmedRemotely)).errorMessages[0]).toContain("já está paga no provedor")
      expect(confirmedRemotely.paymentRepo.recordExternalPayment).not.toHaveBeenCalled()
    })

    it("bloqueia a baixa quando a consulta ao provedor falha", async () => {
      const deps = makeDeps(providerPayment, {
        queryProviderStatus: mock(async () => {
          throw new Error("timeout")
        }),
      })
      deps.paymentRepo.findLatestProviderAttempt = mock(async () => providerAttempt)

      const output = await run(deps)

      expect(output.errorMessages[0]).toContain("Não foi possível consultar")
      expect(deps.paymentRepo.recordExternalPayment).not.toHaveBeenCalled()
    })

    it("sem tentativa registrada no provedor não há cobrança a conferir", async () => {
      const deps = makeDeps(providerPayment)

      expect((await run(deps)).isValid).toBe(true)
      expect(deps.queryProviderStatus).not.toHaveBeenCalled()
    })
  })
})
