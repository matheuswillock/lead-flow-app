import { describe, expect, it } from "bun:test"
import type { BackofficeProduct } from "@prisma/client"
import type { IBackofficeLeadRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeLead/IBackofficeLeadRepository"
import type { IBackofficeProductRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeProduct/IBackofficeProductRepository"
import type {
  BackofficeProposalRecord,
  CreateBackofficeProposalInput,
  IBackofficeProposalRepository,
} from "@/app/api/infra/data/repositories/backoffice/backofficeProposal/IBackofficeProposalRepository"
import { BackofficeProposalUseCase } from "./BackofficeProposalUseCase"

function makeFakeDeps() {
  const proposals: BackofficeProposalRecord[] = []
  const products: BackofficeProduct[] = [
    {
      id: "prod-1",
      name: "Assessoria Comercial",
      featureSlugs: [],
      description: "Assessoria completa",
      type: "ADDON",
      billingMode: "LIFETIME",
      priceMonthly: null,
      priceQuarterly: null,
      priceQuadrimester: null,
      priceSemiannual: null,
      priceAnnual: null,
      priceLifetime: null,
      isDefault: false,
      isActive: true,
      backofficeOnly: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]

  const proposalRepo: IBackofficeProposalRepository = {
    async create(data: CreateBackofficeProposalInput) {
      const product = products.find((p) => p.id === data.productId)!
      const record: BackofficeProposalRecord = {
        id: `prop-${proposals.length + 1}`,
        publicCode: data.publicCode,
        leadId: data.leadId,
        productId: data.productId,
        title: data.title,
        recipients: data.recipients,
        deliverablesJson: data.deliverablesJson,
        inclusions: data.inclusions,
        termMonths: data.termMonths,
        totalCents: data.totalCents,
        maxInstallments: data.maxInstallments,
        whatsappPhone: data.whatsappPhone,
        whatsappMessage: data.whatsappMessage,
        status: "active",
        expiresAt: data.expiresAt,
        sentAt: null,
        viewedAt: null,
        revokedAt: null,
        createdByProfileId: data.createdByProfileId,
        createdAt: new Date(),
        updatedAt: new Date(),
        lead: data.leadId
          ? { id: data.leadId, name: "Corretora Teste", email: "lead@teste.com", phone: "11999998888" }
          : null,
        product: { id: product.id, name: product.name, description: product.description, type: product.type },
      }
      proposals.push(record)
      return record
    },
    async findById(id) {
      return proposals.find((p) => p.id === id) ?? null
    },
    async findByPublicCode(code) {
      return proposals.find((p) => p.publicCode === code) ?? null
    },
    async findByLeadId(leadId) {
      return proposals.filter((p) => p.leadId === leadId)
    },
    async findAll() {
      return proposals
    },
    async markSent(id, sentAt) {
      const found = proposals.find((p) => p.id === id)!
      found.sentAt = sentAt
      return found
    },
    async markViewed(id, viewedAt) {
      const found = proposals.find((p) => p.id === id)
      if (found && !found.viewedAt) found.viewedAt = viewedAt
    },
    async revoke(id, revokedAt) {
      const found = proposals.find((p) => p.id === id)!
      found.status = "revoked"
      found.revokedAt = revokedAt
      return found
    },
  }

  const leadRepo = {
    async findById(id: string) {
      if (id !== "lead-1") return null
      return { id: "lead-1", name: "Corretora Teste", email: "lead@teste.com", phone: "11999998888" }
    },
  } as unknown as IBackofficeLeadRepository

  const productRepo = {
    async findById(id: string) {
      return products.find((p) => p.id === id) ?? null
    },
    async findByIdWithPaymentRules(id: string) {
      const found = products.find((p) => p.id === id)
      if (!found) return null
      return {
        ...found,
        paymentRules:
          id === "prod-1"
            ? [
                {
                  id: "rule-1",
                  productId: "prod-1",
                  paymentMethod: "CREDIT_CARD",
                  billingCycle: "quarterly",
                  price: 6000 as unknown as BackofficeProduct["priceMonthly"],
                  canInstallment: true,
                  maxInstallments: 4,
                  installmentSplitMode: "EQUAL",
                  installmentSchedule: [],
                  createdAt: new Date(),
                  updatedAt: new Date(),
                },
              ]
            : [],
      }
    },
    async upsertPaymentRules() {
      return
    },
    async create(input: { name: string; description?: string | null; type: "PLAN" | "ADDON" }) {
      const created: BackofficeProduct = {
        id: `prod-${products.length + 1}`,
        name: input.name,
        featureSlugs: [],
        description: input.description ?? null,
        type: input.type,
        billingMode: "LIFETIME",
        priceMonthly: null,
        priceQuarterly: null,
        priceQuadrimester: null,
        priceSemiannual: null,
        priceAnnual: null,
        priceLifetime: null,
        isDefault: false,
        isActive: true,
        backofficeOnly: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      products.push(created)
      return created
    },
  } as unknown as IBackofficeProductRepository

  return { useCase: new BackofficeProposalUseCase(proposalRepo, leadRepo, productRepo), proposals, products }
}

describe("BackofficeProposalUseCase", () => {
  it("cria proposta com prazo padrão de 7 dias, Corretor Studio incluso e código público diferente do ID", async () => {
    const { useCase } = makeFakeDeps()
    const output = await useCase.createProposal("profile-1", {
      leadId: "lead-1",
      productId: "prod-1",
      recipients: ["João Silva"],
      deliverables: [
        {
          title: "SDR dedicado",
          volume: "1 posição",
          description: "Atendimento diário",
          estimate: "4 reuniões/semana",
          totalCents: 600_000,
        },
      ],
    })

    expect(output.isValid).toBe(true)
    const created = (output.result as { proposal: { id: string; publicCode: string; inclusions: string[]; expiresAt: string } }).proposal
    expect(created.publicCode).not.toBe(created.id)
    expect(created.publicCode.length).toBeGreaterThanOrEqual(20)
    expect(created.inclusions).toContain("Acesso ao Corretor Studio")

    const diffDays = Math.round((new Date(created.expiresAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000))
    expect(diffDays).toBe(7)
  })

  it("permite criar novo produto inline durante o wizard e múltiplas propostas para o mesmo lead", async () => {
    const { useCase, products } = makeFakeDeps()

    const first = await useCase.createProposal("profile-1", {
      leadId: "lead-1",
      newProduct: { name: "Produto Novo Wizard", type: "ADDON" },
      recipients: ["João Silva"],
      deliverables: [{ title: "Item A", volume: "1x", description: "Desc", estimate: "Est", totalCents: 250_000 }],
    })
    expect(first.isValid).toBe(true)
    expect(products.some((p) => p.name === "Produto Novo Wizard")).toBe(true)

    const second = await useCase.createProposal("profile-1", {
      leadId: "lead-1",
      productId: "prod-1",
      recipients: ["João Silva"],
      deliverables: [{ title: "Item B", volume: "2x", description: "Desc", estimate: "Est", totalCents: 300_000 }],
    })
    expect(second.isValid).toBe(true)

    const listOutput = await useCase.listByLeadId("lead-1")
    const list = (listOutput.result as { proposals: unknown[] }).proposals
    expect(list).toHaveLength(2)
  })

  it("mantém a proposta legada jJ8QE3npYVNdYM7fX5KNPz intacta e redireciona propostas vencidas", async () => {
    const { useCase, proposals } = makeFakeDeps()

    const legacy = await useCase.resolvePublicProposal("jJ8QE3npYVNdYM7fX5KNPz")
    expect(legacy?.status).toBe("active")
    if (legacy?.status === "active") {
      expect(legacy.isLegacy).toBe(true)
      expect(legacy.proposal.recipientsLabel).toBe("Gabriel Mendes e Bruno Munaro")
    }

    await useCase.createProposal("profile-1", {
      leadId: "lead-1",
      productId: "prod-1",
      recipients: ["Maria"],
      deliverables: [{ title: "Item", volume: "1", description: "D", estimate: "E", totalCents: 100_000 }],
    })
    proposals[0].expiresAt = new Date(Date.now() - 10_000)

    const expired = await useCase.resolvePublicProposal(proposals[0].publicCode)
    expect(expired?.status).toBe("expired")
    if (expired?.status === "expired") {
      expect(expired.whatsappUrl).toContain("https://wa.me/")
    }
  })

  it("permite criar proposta sem lead vinculado quando destinatários são informados", async () => {
    const { useCase } = makeFakeDeps()
    const output = await useCase.createProposal("profile-1", {
      leadId: null,
      productId: "prod-1",
      recipients: ["Marino"],
      deliverables: [
        { title: "Posição de SDR", volume: "1 posição", description: "SDR", estimate: "3-5/sem", totalCents: 600_000 },
      ],
    })

    expect(output.isValid).toBe(true)
    const created = (output.result as { proposal: { leadId: string | null; leadName: string | null; recipients: string[] } }).proposal
    expect(created.leadId).toBeNull()
    expect(created.leadName).toBeNull()
    expect(created.recipients).toEqual(["Marino"])
  })

  it("respeita o limite de parcelas definido no produto", async () => {
    const { useCase } = makeFakeDeps()
    const rejected = await useCase.createProposal("profile-1", {
      leadId: null,
      productId: "prod-1",
      recipients: ["Marino"],
      termMonths: 3,
      maxInstallments: 6,
      deliverables: [
        { title: "Posição de SDR", volume: "1", description: "SDR", estimate: "4/sem", totalCents: 600_000 },
      ],
    })
    expect(rejected.isValid).toBe(false)
    expect(rejected.errorMessages[0]).toContain("até 4x")

    const accepted = await useCase.createProposal("profile-1", {
      leadId: null,
      productId: "prod-1",
      recipients: ["Marino"],
      termMonths: 3,
      deliverables: [
        { title: "Posição de SDR", volume: "1", description: "SDR", estimate: "4/sem", totalCents: 600_000 },
      ],
    })
    expect(accepted.isValid).toBe(true)
    const created = (accepted.result as { proposal: { maxInstallments: number } }).proposal
    expect(created.maxInstallments).toBe(4)
  })
})
