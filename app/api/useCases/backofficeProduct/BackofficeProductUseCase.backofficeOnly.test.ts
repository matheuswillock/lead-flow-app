import { describe, expect, it } from "bun:test"
import type { IBackofficeFeatureRepository } from "../../infra/data/repositories/backoffice/backofficeFeature/IBackofficeFeatureRepository"
import type {
  CreateBackofficeProductInput,
  IBackofficeProductRepository,
} from "../../infra/data/repositories/backoffice/backofficeProduct/IBackofficeProductRepository"
import { BackofficeProductUseCase } from "./BackofficeProductUseCase"

const BACKOFFICE_ONLY_ERROR = "Produto exclusivo do backoffice não pode ser o padrão do slug"

const QUARTERLY_RULES = [
  {
    paymentMethod: "PIX",
    billingCycle: "quarterly",
    price: 2000,
    canInstallment: false,
    maxInstallments: 1,
    installmentSplitMode: "EQUAL",
    installmentSchedule: [],
  },
  {
    paymentMethod: "CREDIT_CARD",
    billingCycle: "quarterly",
    price: 2000,
    canInstallment: true,
    maxInstallments: 3,
    installmentSplitMode: "EQUAL",
    installmentSchedule: [],
  },
]

function buildUseCase(overrides: Record<string, unknown> = {}) {
  const created: CreateBackofficeProductInput[] = []
  const cleared: string[] = []

  const productRepo = {
    findById: async () => null,
    findByIdWithPaymentRules: async () => null,
    findByFeatureSlug: async () => [],
    countByFeatureSlug: async () => 0,
    create: async (data: CreateBackofficeProductInput) => {
      created.push(data)
      return { id: "prod-on", createdAt: new Date(), updatedAt: new Date(), paymentRules: [], ...data } as never
    },
    update: async () => ({}) as never,
    clearDefaultForFeatureSlug: async (slug: string) => {
      cleared.push(slug)
    },
    upsertPaymentRules: async () => {},
    findLockedBillingCycles: async () => [],
    ...overrides,
  } as unknown as IBackofficeProductRepository

  const featureRepo = {
    findBySlug: async (slug: string) => ({ id: `feat-${slug}`, slug }),
  } as unknown as IBackofficeFeatureRepository

  return { useCase: new BackofficeProductUseCase(productRepo, featureRepo), created, cleared }
}

const baseInput = {
  name: "Corretor Studio - On",
  featureSlugs: ["crm"],
  type: "PLAN",
  billingMode: "RECURRING",
  priceQuarterly: 2000,
  paymentRules: QUARTERLY_RULES,
} as const

describe("BackofficeProductUseCase — produto exclusivo do backoffice", () => {
  it("cria o produto sem torná-lo padrão, mesmo sendo o primeiro do slug, e sem rebaixar o padrão atual", async () => {
    const { useCase, created, cleared } = buildUseCase({ countByFeatureSlug: async () => 0 })

    const output = await useCase.create({ ...baseInput, backofficeOnly: true } as never)

    expect(output.isValid).toBe(true)
    expect(created[0]?.isDefault).toBe(false)
    expect(created[0]?.backofficeOnly).toBe(true)
    expect(cleared).toEqual([])
  })

  it("recusa criar como padrão um produto exclusivo do backoffice", async () => {
    const { useCase, created } = buildUseCase()

    const output = await useCase.create({ ...baseInput, backofficeOnly: true, isDefault: true } as never)

    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toContain(BACKOFFICE_ONLY_ERROR)
    expect(created).toHaveLength(0)
  })

  it("recusa promover a padrão um produto já exclusivo do backoffice", async () => {
    const existing = {
      id: "prod-on",
      name: "Corretor Studio - On",
      featureSlugs: ["crm"],
      billingMode: "RECURRING",
      type: "PLAN",
      isDefault: false,
      isActive: true,
      backofficeOnly: true,
      priceMonthly: null,
      priceQuarterly: 2000,
      priceQuadrimester: null,
      priceSemiannual: null,
      priceAnnual: null,
      priceLifetime: null,
    }
    const { useCase } = buildUseCase({ findById: async () => existing })

    const output = await useCase.update("prod-on", { isDefault: true } as never)

    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toContain(BACKOFFICE_ONLY_ERROR)
  })

  it("recusa marcar como exclusivo um produto que ainda é o padrão do slug", async () => {
    const existing = {
      id: "prod-crm",
      name: "CRM",
      featureSlugs: ["crm"],
      billingMode: "RECURRING",
      type: "PLAN",
      isDefault: true,
      isActive: true,
      backofficeOnly: false,
      priceMonthly: 89.9,
      priceQuarterly: null,
      priceQuadrimester: null,
      priceSemiannual: null,
      priceAnnual: null,
      priceLifetime: null,
    }
    const { useCase } = buildUseCase({ findById: async () => existing })

    const output = await useCase.update("prod-crm", { backofficeOnly: true } as never)

    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toContain(BACKOFFICE_ONLY_ERROR)
  })
})
