import { randomBytes } from "node:crypto"
import type { BackofficeProductType, BackofficeProposalStatus, Prisma } from "@prisma/client"
import {
  BackofficeLeadRepository,
} from "@/app/api/infra/data/repositories/backoffice/backofficeLead/BackofficeLeadRepository"
import type { IBackofficeLeadRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeLead/IBackofficeLeadRepository"
import {
  BackofficeProductRepository,
} from "@/app/api/infra/data/repositories/backoffice/backofficeProduct/BackofficeProductRepository"
import type { IBackofficeProductRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeProduct/IBackofficeProductRepository"
import {
  backofficeProposalRepository,
} from "@/app/api/infra/data/repositories/backoffice/backofficeProposal/BackofficeProposalRepository"
import type {
  BackofficeProposalDeliverableSnapshot,
  BackofficeProposalRecord,
  IBackofficeProposalRepository,
  ListBackofficeProposalsFilters,
} from "@/app/api/infra/data/repositories/backoffice/backofficeProposal/IBackofficeProposalRepository"
import type { ProposalView } from "@/app/proposta/[token]/features/context/ProposalTypes"
import { PROPOSALS } from "@/app/proposta/[token]/features/services/proposalRegistry"
import { joinRecipients, summarizeInvestment, toProposalView } from "@/app/proposta/[token]/features/services/ProposalService"
import { buildWhatsAppLink } from "@/lib/lead-interview/interview-whatsapp"
import { Output } from "@/lib/output"
import { getFullUrl } from "@/lib/utils/app-url"
import { normalizePhone } from "@/lib/whatsapp/normalize-phone"

export const DEFAULT_PROPOSAL_VALIDITY_DAYS = 7
export const DEFAULT_CORRETOR_STUDIO_INCLUSION = "Acesso ao Corretor Studio"
export const DEFAULT_PROPOSAL_WHATSAPP_PHONE = "11939534668"

export type CreateProposalNewProductInput = {
  name: string
  description?: string | null
  type?: BackofficeProductType
  featureSlugs?: string[]
  maxInstallments?: number
}

export type CreateBackofficeProposalUseCaseInput = {
  leadId?: string | null
  productId?: string | null
  newProduct?: CreateProposalNewProductInput | null
  title?: string
  recipients: string[]
  deliverables: BackofficeProposalDeliverableSnapshot[]
  inclusions?: string[]
  termMonths?: number
  totalCents?: number
  maxInstallments?: number
  validityDays?: number
  expiresAt?: string | null
  whatsappPhone?: string
  whatsappMessage?: string
}

export type BackofficeProposalDTO = {
  id: string
  publicCode: string
  shareUrl: string
  leadId: string | null
  leadName: string | null
  leadPhone: string | null
  leadEmail: string | null
  productId: string
  productName: string
  productType: string
  title: string
  recipients: string[]
  deliverables: BackofficeProposalDeliverableSnapshot[]
  inclusions: string[]
  termMonths: number
  totalCents: number
  maxInstallments: number
  whatsappPhone: string
  whatsappMessage: string
  status: BackofficeProposalStatus
  expiresAt: string
  sentAt: string | null
  viewedAt: string | null
  revokedAt: string | null
  createdAt: string
  updatedAt: string
}

export type ResolvedPublicProposal =
  | {
      status: "active"
      proposal: ProposalView
      expiresAt: string | null
      productName: string
      isLegacy: boolean
    }
  | {
      status: "expired"
      whatsappUrl: string
    }

type BillingCycleKey = "monthly" | "quarterly" | "quadrimester" | "semiannual" | "annual"

function billingCycleForTermMonths(termMonths: number): BillingCycleKey | null {
  switch (termMonths) {
    case 1:
      return "monthly"
    case 3:
      return "quarterly"
    case 4:
      return "quadrimester"
    case 6:
      return "semiannual"
    case 12:
      return "annual"
    default:
      return null
  }
}

export function resolveProductMaxInstallments(
  paymentRules: ReadonlyArray<{
    paymentMethod: string
    billingCycle: string
    canInstallment: boolean
    maxInstallments: number
  }>,
  termMonths: number
): number | null {
  const cardRules = paymentRules.filter((rule) => rule.paymentMethod === "CREDIT_CARD")
  if (cardRules.length === 0) return null

  const cycle = billingCycleForTermMonths(termMonths)
  const matchingRule = cycle ? cardRules.find((rule) => rule.billingCycle === cycle) : undefined
  if (matchingRule) {
    return matchingRule.canInstallment ? Math.max(1, matchingRule.maxInstallments) : 1
  }

  const installable = cardRules.filter((rule) => rule.canInstallment && rule.maxInstallments >= 1)
  if (installable.length === 0) return 1
  return Math.max(...installable.map((rule) => rule.maxInstallments))
}

function generateProposalPublicCode(): string {
  return randomBytes(16).toString("base64url")
}

function parseDeliverables(value: Prisma.JsonValue): BackofficeProposalDeliverableSnapshot[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is BackofficeProposalDeliverableSnapshot => {
    if (!item || typeof item !== "object") return false
    const record = item as Record<string, unknown>
    return typeof record.title === "string" && typeof record.totalCents === "number"
  })
}

function deriveEffectiveStatus(
  record: BackofficeProposalRecord,
  now: Date = new Date()
): BackofficeProposalStatus {
  if (record.revokedAt || record.status === "revoked") return "revoked"
  if (record.status === "accepted") return "accepted"
  if (record.expiresAt.getTime() <= now.getTime() || record.status === "expired") return "expired"
  return "active"
}

function ensureDefaultInclusions(inclusions?: string[]): string[] {
  const cleaned = (inclusions ?? []).map((item) => item.trim()).filter(Boolean)
  if (!cleaned.some((item) => item.toLowerCase() === DEFAULT_CORRETOR_STUDIO_INCLUSION.toLowerCase())) {
    return [DEFAULT_CORRETOR_STUDIO_INCLUSION, ...cleaned]
  }
  return Array.from(new Set(cleaned))
}

function buildProposalShareUrl(publicCode: string): string {
  const path = `/proposta/${publicCode}`
  return process.env.NEXT_PUBLIC_APP_URL ? getFullUrl(path) : path
}

function mapProposalDTO(record: BackofficeProposalRecord): BackofficeProposalDTO {
  return {
    id: record.id,
    publicCode: record.publicCode,
    shareUrl: buildProposalShareUrl(record.publicCode),
    leadId: record.leadId,
    leadName: record.lead?.name ?? null,
    leadPhone: record.lead?.phone ?? null,
    leadEmail: record.lead?.email ?? null,
    productId: record.productId,
    productName: record.product.name,
    productType: record.product.type,
    title: record.title,
    recipients: record.recipients,
    deliverables: parseDeliverables(record.deliverablesJson),
    inclusions: record.inclusions,
    termMonths: record.termMonths,
    totalCents: record.totalCents,
    maxInstallments: record.maxInstallments,
    whatsappPhone: record.whatsappPhone,
    whatsappMessage: record.whatsappMessage,
    status: deriveEffectiveStatus(record),
    expiresAt: record.expiresAt.toISOString(),
    sentAt: record.sentAt?.toISOString() ?? null,
    viewedAt: record.viewedAt?.toISOString() ?? null,
    revokedAt: record.revokedAt?.toISOString() ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  }
}

function resolveExpiresAt(
  expiresAtInput?: string | null,
  validityDays?: number
): { isValid: true; date: Date } | { isValid: false; error: string } {
  const now = Date.now()
  if (expiresAtInput?.trim()) {
    const parsed = new Date(expiresAtInput)
    if (Number.isNaN(parsed.getTime())) {
      return { isValid: false, error: "Data de validade da proposta inválida" }
    }
    if (parsed.getTime() <= now) {
      return { isValid: false, error: "A validade da proposta deve ser uma data futura" }
    }
    return { isValid: true, date: parsed }
  }

  const days = typeof validityDays === "number" && Number.isFinite(validityDays)
    ? Math.floor(validityDays)
    : DEFAULT_PROPOSAL_VALIDITY_DAYS
  if (days < 1 || days > 365) {
    return { isValid: false, error: "Prazo de validade deve ficar entre 1 e 365 dias" }
  }
  return { isValid: true, date: new Date(now + days * 24 * 60 * 60 * 1000) }
}

export class BackofficeProposalUseCase {
  constructor(
    private readonly proposalRepository: IBackofficeProposalRepository,
    private readonly leadRepository: IBackofficeLeadRepository,
    private readonly productRepository: IBackofficeProductRepository
  ) {}

  async listProposals(filters?: ListBackofficeProposalsFilters): Promise<Output> {
    try {
      const items = await this.proposalRepository.findAll(filters)
      const mapped = items.map(mapProposalDTO)
      const filtered = filters?.status
        ? mapped.filter((item) => item.status === filters.status)
        : mapped
      return new Output(true, [], [], { proposals: filtered })
    } catch (error) {
      console.error("[BackofficeProposalUseCase][listProposals]", error)
      return new Output(false, [], ["Erro ao listar propostas"], null)
    }
  }

  async listByLeadId(leadId: string): Promise<Output> {
    const lead = await this.leadRepository.findById(leadId)
    if (!lead) {
      return new Output(false, [], ["Lead não encontrado"], null)
    }

    try {
      const items = await this.proposalRepository.findByLeadId(leadId)
      return new Output(true, [], [], { proposals: items.map(mapProposalDTO) })
    } catch (error) {
      console.error("[BackofficeProposalUseCase][listByLeadId]", error)
      return new Output(false, [], ["Erro ao listar propostas do lead"], null)
    }
  }

  async createProposal(
    profileId: string,
    input: CreateBackofficeProposalUseCaseInput
  ): Promise<Output> {
    const requestedLeadId = input.leadId?.trim() || null
    const lead = requestedLeadId ? await this.leadRepository.findById(requestedLeadId) : null
    if (requestedLeadId && !lead) {
      return new Output(false, [], ["Lead não encontrado"], null)
    }

    const recipients = (input.recipients ?? []).map((item) => item.trim()).filter(Boolean)
    if (recipients.length === 0 && lead) {
      recipients.push(lead.name)
    }
    if (recipients.length === 0) {
      return new Output(false, [], ["Informe para quem é a proposta"], null)
    }

    const deliverables = (input.deliverables ?? [])
      .map((item) => ({
        title: item.title?.trim() ?? "",
        volume: item.volume?.trim() ?? "",
        description: item.description?.trim() ?? "",
        estimate: item.estimate?.trim() ?? "",
        totalCents: Math.round(Number(item.totalCents) || 0),
      }))
      .filter((item) => item.title.length > 0)

    if (deliverables.length === 0) {
      return new Output(false, [], ["Informe ao menos um item ofertado na proposta"], null)
    }

    const termMonths = Math.max(1, Math.min(60, Math.floor(input.termMonths ?? 3)))
    let maxInstallments = Math.max(1, Math.min(24, Math.floor(input.maxInstallments ?? 6)))

    const deliverablesSum = deliverables.reduce((sum, item) => sum + Math.max(0, item.totalCents), 0)
    const totalCents =
      typeof input.totalCents === "number" && input.totalCents > 0
        ? Math.round(input.totalCents)
        : deliverablesSum

    if (totalCents <= 0) {
      return new Output(false, [], ["O custo total da proposta deve ser maior que zero"], null)
    }

    const expiryResult = resolveExpiresAt(input.expiresAt, input.validityDays)
    if (!expiryResult.isValid) {
      return new Output(false, [], [expiryResult.error], null)
    }

    const rawPhone = input.whatsappPhone?.trim() || DEFAULT_PROPOSAL_WHATSAPP_PHONE
    const whatsappPhone = normalizePhone(rawPhone)
    if (!whatsappPhone || whatsappPhone.length < 12) {
      return new Output(false, [], ["Telefone de WhatsApp inválido"], null)
    }

    const recipientsLabel = joinRecipients(recipients)
    const whatsappMessage =
      input.whatsappMessage?.trim() ||
      `Olá! Quero fazer parte do Corretor Studio. Vim pela proposta de ${recipientsLabel}.`

    let resolvedProductId = input.productId?.trim() || ""
    if (resolvedProductId) {
      const existingProduct = await this.productRepository.findByIdWithPaymentRules(resolvedProductId)
      if (!existingProduct || !existingProduct.isActive) {
        return new Output(false, [], ["Produto selecionado não encontrado ou inativo"], null)
      }
      const productLimit = resolveProductMaxInstallments(existingProduct.paymentRules, termMonths)
      if (productLimit !== null) {
        if (input.maxInstallments === undefined) {
          maxInstallments = productLimit
        } else if (maxInstallments > productLimit) {
          return new Output(
            false,
            [],
            [`O produto selecionado permite parcelamento em até ${productLimit}x`],
            null
          )
        }
      }
    } else if (input.newProduct?.name?.trim()) {
      const productInstallments = Math.max(
        1,
        Math.min(24, Math.floor(input.newProduct.maxInstallments ?? maxInstallments))
      )
      maxInstallments = Math.min(maxInstallments, productInstallments)
      const createdProduct = await this.productRepository.create({
        name: input.newProduct.name.trim(),
        description: input.newProduct.description?.trim() || null,
        type: input.newProduct.type === "PLAN" ? "PLAN" : "ADDON",
        billingMode: "LIFETIME",
        priceLifetime: totalCents / 100,
        featureSlugs: (input.newProduct.featureSlugs ?? []).map((s) => s.trim()).filter(Boolean),
        isActive: true,
      })
      const cycle = billingCycleForTermMonths(termMonths) ?? "quarterly"
      await this.productRepository.upsertPaymentRules(createdProduct.id, [
        {
          paymentMethod: "CREDIT_CARD",
          billingCycle: cycle,
          price: totalCents / 100,
          canInstallment: productInstallments > 1,
          maxInstallments: productInstallments,
          installmentSplitMode: "EQUAL",
          installmentSchedule: [],
        },
      ])
      resolvedProductId = createdProduct.id
    } else {
      return new Output(false, [], ["Selecione um produto ou crie um novo produto para a proposta"], null)
    }

    const title =
      input.title?.trim() || `Proposta · ${recipientsLabel}`

    try {
      const created = await this.proposalRepository.create({
        publicCode: generateProposalPublicCode(),
        leadId: lead?.id ?? null,
        productId: resolvedProductId,
        title,
        recipients,
        deliverablesJson: deliverables,
        inclusions: ensureDefaultInclusions(input.inclusions),
        termMonths,
        totalCents,
        maxInstallments,
        whatsappPhone,
        whatsappMessage,
        expiresAt: expiryResult.date,
        createdByProfileId: profileId,
      })

      return new Output(true, ["Proposta criada com sucesso"], [], {
        proposal: mapProposalDTO(created),
      })
    } catch (error) {
      console.error("[BackofficeProposalUseCase][createProposal]", error)
      return new Output(false, [], ["Erro inesperado ao criar a proposta"], null)
    }
  }

  async markSent(id: string): Promise<Output> {
    const existing = await this.proposalRepository.findById(id)
    if (!existing) {
      return new Output(false, [], ["Proposta não encontrada"], null)
    }
    try {
      const updated = await this.proposalRepository.markSent(id, new Date())
      return new Output(true, ["Envio registrado"], [], {
        proposal: mapProposalDTO(updated),
      })
    } catch (error) {
      console.error("[BackofficeProposalUseCase][markSent]", error)
      return new Output(false, [], ["Erro ao registrar envio"], null)
    }
  }

  async revokeProposal(id: string): Promise<Output> {
    const existing = await this.proposalRepository.findById(id)
    if (!existing) {
      return new Output(false, [], ["Proposta não encontrada"], null)
    }
    try {
      const updated = await this.proposalRepository.revoke(id, new Date())
      return new Output(true, ["Proposta revogada"], [], {
        proposal: mapProposalDTO(updated),
      })
    } catch (error) {
      console.error("[BackofficeProposalUseCase][revokeProposal]", error)
      return new Output(false, [], ["Erro ao revogar proposta"], null)
    }
  }

  async resolvePublicProposal(publicCode: string): Promise<ResolvedPublicProposal | null> {
    const trimmed = publicCode.trim()
    if (!trimmed) return null

    const legacy = PROPOSALS.find((candidate) => candidate.token === trimmed)
    if (legacy) {
      return {
        status: "active",
        proposal: toProposalView(legacy),
        expiresAt: null,
        productName: "Corretor Studio · Assessoria Comercial",
        isLegacy: true,
      }
    }

    const record = await this.proposalRepository.findByPublicCode(trimmed)
    if (!record) return null

    const effectiveStatus = deriveEffectiveStatus(record)
    if (effectiveStatus === "expired" || effectiveStatus === "revoked") {
      const whatsappUrl =
        buildWhatsAppLink(
          record.whatsappPhone,
          `Olá! Minha proposta (${record.title}) venceu e gostaria de conversar sobre ela.`
        ) ?? "https://wa.me/5511939534668"

      return {
        status: "expired",
        whatsappUrl,
      }
    }

    await this.proposalRepository.markViewed(record.id, new Date()).catch((err) => {
      console.error("[BackofficeProposalUseCase][markViewed]", err)
    })

    const deliverables = parseDeliverables(record.deliverablesJson)
    const investment = summarizeInvestment({
      token: record.publicCode,
      recipients: record.recipients,
      termMonths: record.termMonths,
      maxInstallments: record.maxInstallments,
      deliverables,
      inclusions: record.inclusions,
      whatsapp: { phone: record.whatsappPhone, message: record.whatsappMessage },
    })

    // Caso totalCents tenha sido ajustado manualmente acima/abaixo da soma dos entregáveis
    const totalCents = record.totalCents > 0 ? record.totalCents : investment.totalCents
    const adjustedInvestment = {
      ...investment,
      totalCents,
      monthlyCents: Math.round(totalCents / record.termMonths),
      installmentCents: Math.round(totalCents / record.maxInstallments),
    }

    const whatsappUrl =
      buildWhatsAppLink(record.whatsappPhone, record.whatsappMessage) ??
      "https://wa.me/5511939534668"

    return {
      status: "active",
      proposal: {
        recipientsLabel: joinRecipients(record.recipients),
        deliverables,
        inclusions: ensureDefaultInclusions(record.inclusions),
        investment: adjustedInvestment,
        whatsappUrl,
      },
      expiresAt: record.expiresAt.toISOString(),
      productName: record.product.name,
      isLegacy: false,
    }
  }
}

export const backofficeProposalUseCase = new BackofficeProposalUseCase(
  backofficeProposalRepository,
  new BackofficeLeadRepository(),
  new BackofficeProductRepository()
)
