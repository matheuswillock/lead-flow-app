import { describe, expect, it, mock } from "bun:test"
import type { PlatformPurchase } from "@prisma/client"
import { PlatformCheckoutUseCase } from "./PlatformCheckoutUseCase"
import type {
  CreatePlatformPurchaseInput,
  IPlatformPurchaseRepository,
  UpdatePlatformPurchaseInput,
} from "@/app/api/infra/data/repositories/platformPurchase/IPlatformPurchaseRepository"
import { buildPlatformPurchaseExternalReference } from "@/lib/billing/platform-purchase-external-reference"

function makePurchase(
  overrides: Partial<PlatformPurchase> & Pick<PlatformPurchase, "id" | "externalReference">
): PlatformPurchase {
  return {
    profileId: "profile-1",
    teamId: "team-1",
    productSlug: "email",
    purchaseType: "email_credits",
    status: "pending",
    billingType: "PIX",
    amount: 49.9 as unknown as PlatformPurchase["amount"],
    quantity: 1,
    description: "Créditos de e-mail",
    metadata: null,
    asaasPaymentId: null,
    asaasAccount: "primary",
    asaasCustomerId: null,
    paidAt: null,
    appliedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  }
}

class FakePlatformPurchaseRepository implements IPlatformPurchaseRepository {
  items = new Map<string, PlatformPurchase>()
  createCalls = 0
  markPaidCalls = 0

  async create(data: CreatePlatformPurchaseInput): Promise<PlatformPurchase> {
    this.createCalls += 1
    const row = makePurchase({
      id: data.id,
      profileId: data.profileId,
      teamId: data.teamId ?? null,
      productSlug: data.productSlug,
      purchaseType: data.purchaseType,
      status: data.status ?? "pending",
      billingType: data.billingType ?? null,
      amount: data.amount as unknown as PlatformPurchase["amount"],
      quantity: data.quantity ?? null,
      description: data.description ?? null,
      metadata: (data.metadata as PlatformPurchase["metadata"]) ?? null,
      asaasPaymentId: data.asaasPaymentId ?? null,
      asaasCustomerId: data.asaasCustomerId ?? null,
      externalReference: data.externalReference,
    })
    this.items.set(row.id, row)
    return row
  }

  async findById(id: string) {
    return this.items.get(id) ?? null
  }

  async findByExternalReference(externalReference: string) {
    return [...this.items.values()].find((item) => item.externalReference === externalReference) ?? null
  }

  async findByAsaasPaymentId(asaasPaymentId: string, account: string) {
    return (
      [...this.items.values()].find(
        (item) => item.asaasPaymentId === asaasPaymentId && item.asaasAccount === account
      ) ?? null
    )
  }

  async listPaidByProfileId(profileId: string) {
    return [...this.items.values()].filter(
      (item) => item.profileId === profileId && item.status === "paid"
    )
  }

  async update(id: string, data: UpdatePlatformPurchaseInput) {
    const current = this.items.get(id)
    if (!current) throw new Error("not found")
    const next = { ...current, ...data } as PlatformPurchase
    this.items.set(id, next)
    return next
  }

  async markPaidOnce(input: { id: string; asaasPaymentId: string; account: string; paidAt?: Date }) {
    this.markPaidCalls += 1
    const current = this.items.get(input.id)
    if (!current || current.status === "paid") return null
    const next = makePurchase({
      ...current,
      status: "paid",
      asaasPaymentId: input.asaasPaymentId,
      asaasAccount: input.account as PlatformPurchase["asaasAccount"],
      paidAt: input.paidAt ?? new Date(),
      appliedAt: input.paidAt ?? new Date(),
    })
    this.items.set(input.id, next)
    return next
  }

  async markPaidOnceForProvider(input: { id: string; provider: string; externalId: string; paidAt?: Date }) {
    const current = this.items.get(input.id)
    if (!current || current.status === "paid") return null
    const paidAt = input.paidAt ?? new Date()
    const next = makePurchase({ ...current, status: "paid", paidAt, appliedAt: paidAt })
    this.items.set(input.id, next)
    return next
  }
}

describe("PlatformCheckoutUseCase", () => {
  it("T01: cria checkout genérico persistindo compra pendente e retorna checkoutId", async () => {
    const repo = new FakePlatformPurchaseRepository()
    const useCase = new PlatformCheckoutUseCase(repo)

    const output = await useCase.createCheckout({
      productSlug: "email",
      purchaseType: "email_credits",
      profileId: "profile-1",
      teamId: "team-1",
      billingType: "PIX",
      amount: 49.9,
      quantity: 1000,
    })

    expect(output.isValid).toBe(true)
    const details = output.result as { checkoutId: string; externalReference: string; status: string }
    expect(details.checkoutId).toBeTruthy()
    expect(details.status).toBe("pending")
    expect(details.externalReference).toBe(
      buildPlatformPurchaseExternalReference(details.checkoutId)
    )
    expect(repo.createCalls).toBe(1)
    expect(repo.items.size).toBe(1)
  })

  it("T02: reabrir checkout existente retorna detalhes sem duplicar cobrança", async () => {
    const repo = new FakePlatformPurchaseRepository()
    const useCase = new PlatformCheckoutUseCase(repo)
    const created = await useCase.createCheckout({
      productSlug: "email",
      purchaseType: "email_credits",
      profileId: "profile-1",
      billingType: "PIX",
      amount: 49.9,
    })
    const checkoutId = (created.result as { checkoutId: string }).checkoutId

    const reopened = await useCase.getCheckoutDetails(checkoutId)

    expect(reopened.isValid).toBe(true)
    expect((reopened.result as { checkoutId: string }).checkoutId).toBe(checkoutId)
    expect(repo.createCalls).toBe(1)
    expect(repo.items.size).toBe(1)
  })

  it("T05: webhook pago duplicado aplica compra uma única vez", async () => {
    const repo = new FakePlatformPurchaseRepository()
    const useCase = new PlatformCheckoutUseCase(repo)
    const created = await useCase.createCheckout({
      productSlug: "email",
      purchaseType: "email_credits",
      profileId: "profile-1",
      billingType: "PIX",
      amount: 49.9,
    })
    const details = created.result as { checkoutId: string; externalReference: string }

    const first = await useCase.applyPaidPurchase({
      externalReference: details.externalReference,
      asaasPaymentId: "pay_123",
      account: "primary",
    })
    const second = await useCase.applyPaidPurchase({
      externalReference: details.externalReference,
      asaasPaymentId: "pay_123",
      account: "primary",
    })

    expect(first.isValid).toBe(true)
    expect(first.successMessages.join(" ")).toMatch(/aplicada|sucesso/i)
    expect(second.isValid).toBe(true)
    expect(second.successMessages.join(" ")).toMatch(/já aplicada/i)
    expect(repo.markPaidCalls).toBe(1)
    expect(repo.items.get(details.checkoutId)?.status).toBe("paid")
  })

  it("T-40.E4d: asaasPaymentId colidindo entre contas não aplica a compra da conta errada (C33)", async () => {
    const repo = new FakePlatformPurchaseRepository()
    const useCase = new PlatformCheckoutUseCase(repo)

    const legacyPurchase = await useCase.createCheckout({
      productSlug: "email",
      purchaseType: "email_credits",
      profileId: "profile-legacy",
      billingType: "PIX",
      amount: 49.9,
    })
    const legacyDetails = legacyPurchase.result as { checkoutId: string; externalReference: string }
    // Simula um pagamento legacy já vinculado a este pay_ (fora do fluxo de
    // criação, como um dado migrado ou uma colisão real).
    repo.items.set(legacyDetails.checkoutId, {
      ...repo.items.get(legacyDetails.checkoutId)!,
      asaasPaymentId: "pay_colidindo",
      asaasAccount: "legacy",
    })

    const primaryPurchase = await useCase.createCheckout({
      productSlug: "email",
      purchaseType: "email_credits",
      profileId: "profile-primary",
      billingType: "PIX",
      amount: 49.9,
    })
    const primaryDetails = primaryPurchase.result as { checkoutId: string; externalReference: string }

    // O evento é da conta primary, com o MESMO asaasPaymentId da legacy —
    // só a compra da primary (via externalReference) pode ser marcada paga.
    const result = await useCase.applyPaidPurchase({
      externalReference: primaryDetails.externalReference,
      asaasPaymentId: "pay_colidindo",
      account: "primary",
    })

    expect(result.isValid).toBe(true)
    expect(repo.items.get(primaryDetails.checkoutId)?.status).toBe("paid")
    // a compra legacy MUST permanecer intocada
    expect(repo.items.get(legacyDetails.checkoutId)?.status).toBe("pending")
  })
})

describe("PlatformCheckoutUseCase.getCheckoutDetailsForOwner", () => {
  async function seedOwnedPurchase() {
    const repo = new FakePlatformPurchaseRepository()
    const useCase = new PlatformCheckoutUseCase(repo)
    const created = await useCase.createCheckout({
      productSlug: "email-credits-upgrade",
      purchaseType: "email_credits",
      profileId: "profile-owner",
      teamId: "team-1",
      billingType: "PIX",
      amount: 375,
      quantity: 25000,
      metadata: { plan: "upgrade", teamName: "Time A", internalNote: "segredo" },
    })
    const checkoutId = (created.result as { checkoutId: string }).checkoutId
    return { useCase, checkoutId }
  }

  it("dono recebe os detalhes necessários ao checkout, sem profileId nem metadados internos", async () => {
    const { useCase, checkoutId } = await seedOwnedPurchase()

    const output = await useCase.getCheckoutDetailsForOwner(checkoutId, "profile-owner")

    expect(output.isValid).toBe(true)
    const details = output.result as Record<string, unknown>
    expect(details.checkoutId).toBe(checkoutId)
    expect(details.amount).toBe(375)
    expect(details.teamId).toBe("team-1")
    expect(details.metadata).toEqual({ teamName: "Time A" })
    expect(details).not.toHaveProperty("profileId")
    expect(details).not.toHaveProperty("asaasPaymentId")
    expect(details).not.toHaveProperty("externalReference")
  })

  it("outro profile recebe 'não encontrado' (sem revelar que a compra existe)", async () => {
    const { useCase, checkoutId } = await seedOwnedPurchase()

    const output = await useCase.getCheckoutDetailsForOwner(checkoutId, "profile-intruso")

    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toEqual(["Checkout não encontrado"])
  })

  it("checkout inexistente recebe a mesma resposta", async () => {
    const { useCase } = await seedOwnedPurchase()

    const output = await useCase.getCheckoutDetailsForOwner("nao-existe", "profile-owner")

    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toEqual(["Checkout não encontrado"])
  })
})

describe("PlatformCheckoutUseCase.applyExternalPayment (baixa externa do backoffice)", () => {
  const externalPayment = {
    reference: "PIX-0001",
    proofUrl: "https://cdn.example.com/comprovante.pdf",
    operatorId: "op-1",
    paidAt: "2026-11-27T16:00:00.000Z",
  }

  async function seedPurchase(status?: PlatformPurchase["status"]) {
    const repo = new FakePlatformPurchaseRepository()
    const useCase = new PlatformCheckoutUseCase(repo)
    const created = await useCase.createCheckout({
      productSlug: "feature-x",
      purchaseType: "feature_addon",
      profileId: "profile-1",
      billingType: "PIX",
      amount: 80,
      metadata: { teamName: "Time A" },
    })
    const checkoutId = (created.result as { checkoutId: string }).checkoutId
    if (status) repo.items.set(checkoutId, { ...repo.items.get(checkoutId)!, status })
    return { repo, useCase, checkoutId }
  }

  it("marca a compra como paga e grava metadata.externalPayment sem perder o metadata existente", async () => {
    const { repo, useCase, checkoutId } = await seedPurchase()

    const output = await useCase.applyExternalPayment({
      purchaseId: checkoutId,
      asaasPaymentId: "pay_1",
      account: "primary",
      externalPayment,
    })

    expect(output.isValid).toBe(true)
    const saved = repo.items.get(checkoutId)!
    expect(saved.status).toBe("paid")
    expect(saved.metadata).toEqual({ teamName: "Time A", externalPayment })
  })

  it("quita compra que nunca virou cobrança remota, uma vez só", async () => {
    const { repo, useCase, checkoutId } = await seedPurchase()
    const input = { purchaseId: checkoutId, asaasPaymentId: null, externalPayment }

    const first = await useCase.applyExternalPayment(input)
    const second = await useCase.applyExternalPayment(input)

    expect(first.isValid).toBe(true)
    expect(second.errorMessages[0]).toContain("já foi paga")
    expect(repo.items.get(checkoutId)).toMatchObject({ status: "paid", metadata: { externalPayment } })
  })

  it("recusa compra já paga e não reaplica (idempotente)", async () => {
    const { repo, useCase, checkoutId } = await seedPurchase()
    const input = { purchaseId: checkoutId, asaasPaymentId: "pay_1", account: "primary" as const, externalPayment }

    await useCase.applyExternalPayment(input)
    const second = await useCase.applyExternalPayment(input)

    expect(second.isValid).toBe(false)
    expect(second.errorMessages[0]).toContain("já foi paga")
    expect(repo.markPaidCalls).toBe(1)
  })

  it("recusa compra cancelada ou inexistente sem gravar a baixa", async () => {
    const { repo, useCase, checkoutId } = await seedPurchase("canceled")

    const canceled = await useCase.applyExternalPayment({
      purchaseId: checkoutId,
      asaasPaymentId: "pay_1",
      account: "primary",
      externalPayment,
    })
    const missing = await useCase.applyExternalPayment({
      purchaseId: "nao-existe",
      asaasPaymentId: "pay_1",
      account: "primary",
      externalPayment,
    })

    expect(canceled.isValid).toBe(false)
    expect(canceled.errorMessages[0]).toContain("Apenas faturas pendentes")
    expect(missing.isValid).toBe(false)
    expect(repo.items.get(checkoutId)?.metadata).toEqual({ teamName: "Time A" })
  })

  it("recusa compra paga que não é de créditos de e-mail, mesmo com a baixa já gravada", async () => {
    const { repo, useCase, checkoutId } = await seedPurchase("paid")
    repo.items.set(checkoutId, { ...repo.items.get(checkoutId)!, metadata: { externalPayment } })

    const output = await useCase.applyExternalPayment({
      purchaseId: checkoutId,
      asaasPaymentId: "pay_1",
      account: "primary",
      externalPayment,
    })

    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toContain("já foi paga")
  })

  it("créditos de e-mail pagos com a baixa gravada, mas sem os créditos: repetir só reaplica os créditos", async () => {
    const apply = mock(async () => ({ applied: true, alreadyApplied: false }))
    mock.module("@/app/api/useCases/email/ApplyEmailCreditsPaidPurchaseUseCase", () => ({
      applyEmailCreditsPaidPurchaseUseCase: { apply },
    }))
    const { repo, useCase, checkoutId } = await seedPurchase("paid")
    repo.items.set(checkoutId, {
      ...repo.items.get(checkoutId)!,
      purchaseType: "email_credits",
      productSlug: "email-credits-plus",
      metadata: { externalPayment },
    })

    const output = await useCase.applyExternalPayment({
      purchaseId: checkoutId,
      asaasPaymentId: "pay_1",
      account: "primary",
      externalPayment,
    })

    expect(output.isValid).toBe(true)
    expect(apply).toHaveBeenCalledTimes(1)
    expect(repo.markPaidCalls).toBe(0)
  })
})
