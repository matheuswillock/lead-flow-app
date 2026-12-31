import { describe, expect, it } from "bun:test"
import type { PlatformPurchase, TeamFeatureAddon } from "@prisma/client"
import { ApplyFeatureAddonPaidPurchaseUseCase } from "./ApplyFeatureAddonPaidPurchaseUseCase"

function makePurchase(overrides: Partial<PlatformPurchase> = {}): PlatformPurchase {
  return {
    id: "purchase-1",
    profileId: "master-1",
    teamId: "team-1",
    productSlug: "whatsapp",
    purchaseType: "feature_addon",
    status: "paid",
    billingType: "PIX",
    amount: 59.9 as unknown as PlatformPurchase["amount"],
    quantity: 1,
    description: "WhatsApp Studio — Mensal",
    metadata: {
      teamId: "team-1",
      featureSlug: "whatsapp",
      billingCycle: "monthly",
      monthlyPrice: 59.9,
    },
    asaasPaymentId: "abacate-dev-1",
    asaasAccount: "primary",
    asaasCustomerId: null,
    externalReference: "platform-purchase-purchase-1",
    paidAt: new Date("2026-12-30T12:00:00.000Z"),
    appliedAt: null,
    createdAt: new Date("2026-12-30T11:55:00.000Z"),
    updatedAt: new Date("2026-12-30T12:00:00.000Z"),
    ...overrides,
  }
}

describe("ApplyFeatureAddonPaidPurchaseUseCase", () => {
  it("ativa TeamFeatureAddon de forma idempotente após pagamento confirmado", async () => {
    let savedAddon: TeamFeatureAddon | null = null
    let updatedAppliedAt: Date | null = null

    const useCase = new ApplyFeatureAddonPaidPurchaseUseCase(
      {
        findById: async () => makePurchase(),
        findByExternalReference: async () => null,
        findByAsaasPaymentId: async () => null,
        update: async (_id: string, data: { appliedAt?: Date | null }) => {
          updatedAppliedAt = data.appliedAt ?? null
          return makePurchase({ appliedAt: updatedAppliedAt })
        },
      } as never,
      {
        findByPlatformPurchaseId: async () => savedAddon,
        findByTeamAndFeature: async () => null,
        findDefaultTeamIdByMasterId: async () => "team-1",
        listActiveByMasterProfileId: async () => [],
        upsertActiveAddon: async (input) => {
          savedAddon = {
            id: "addon-1",
            teamId: input.teamId,
            masterProfileId: input.masterProfileId,
            featureSlug: input.featureSlug,
            productSlug: input.productSlug,
            billingCycle: input.billingCycle,
            monthlyPrice: input.monthlyPrice as unknown as TeamFeatureAddon["monthlyPrice"],
            status: input.status ?? "active",
            currentPeriodStart: input.currentPeriodStart,
            currentPeriodEnd: input.currentPeriodEnd,
            platformPurchaseId: input.platformPurchaseId ?? null,
            createdAt: new Date(),
            updatedAt: new Date(),
          }
          return savedAddon
        },
      }
    )

    const first = await useCase.apply({ checkoutId: "purchase-1", paymentId: "abacate-dev-1" })
    expect(first.handled).toBe(true)
    expect(first.applied).toBe(true)
    expect(first.alreadyApplied).toBe(false)
    expect(updatedAppliedAt).not.toBeNull()

    const second = await useCase.apply({ checkoutId: "purchase-1", paymentId: "abacate-dev-1" })
    expect(second.handled).toBe(true)
    expect(second.applied).toBe(false)
    expect(second.alreadyApplied).toBe(true)
  })

  it("limita o vencimento ao último dia do mês alvo quando pago no fim do mês (ex.: 31/01 + 1 mês -> 28/02)", async () => {
    let savedPeriodEnd: Date | null = null
    const useCase = new ApplyFeatureAddonPaidPurchaseUseCase(
      {
        findById: async () =>
          makePurchase({
            paidAt: new Date("2026-01-31T12:00:00.000Z"),
          }),
        update: async () => makePurchase(),
      } as never,
      {
        findByPlatformPurchaseId: async () => null,
        findByTeamAndFeature: async () => null,
        upsertActiveAddon: async (input: { currentPeriodEnd: Date }) => {
          savedPeriodEnd = input.currentPeriodEnd
          return {} as TeamFeatureAddon
        },
      } as never
    )

    const result = await useCase.apply({ checkoutId: "purchase-1" })
    expect(result.applied).toBe(true)
    expect((savedPeriodEnd as Date | null)?.toISOString()).toBe("2026-02-28T12:00:00.000Z")
  })

  it("ignora compras que não são feature_addon", async () => {
    const useCase = new ApplyFeatureAddonPaidPurchaseUseCase(
      {
        findById: async () => makePurchase({ purchaseType: "email_credits" }),
      } as never,
      {} as never
    )

    const result = await useCase.apply({ checkoutId: "purchase-1" })
    expect(result).toEqual({ handled: false, applied: false, alreadyApplied: false })
  })
})
