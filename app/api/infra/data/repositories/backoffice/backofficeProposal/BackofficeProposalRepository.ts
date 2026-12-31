import { prisma } from "@/app/api/infra/data/prisma"
import type { Prisma } from "@prisma/client"
import type {
  BackofficeProposalRecord,
  CreateBackofficeProposalInput,
  IBackofficeProposalRepository,
  ListBackofficeProposalsFilters,
} from "./IBackofficeProposalRepository"

const PROPOSAL_SELECT = {
  id: true,
  publicCode: true,
  leadId: true,
  productId: true,
  title: true,
  recipients: true,
  deliverablesJson: true,
  inclusions: true,
  termMonths: true,
  totalCents: true,
  maxInstallments: true,
  whatsappPhone: true,
  whatsappMessage: true,
  status: true,
  expiresAt: true,
  sentAt: true,
  viewedAt: true,
  revokedAt: true,
  createdByProfileId: true,
  createdAt: true,
  updatedAt: true,
  lead: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      deletedAt: true,
    },
  },
  product: {
    select: {
      id: true,
      name: true,
      description: true,
      type: true,
    },
  },
} as const

/**
 * Lead na lixeira some da proposta (`lead: null`) sem apagar a proposta: a extensão não filtra a
 * relação aninhada em `select`. A proposta segue válida; o lead volta ao restaurar.
 */
function withVisibleLead<T extends { lead: { deletedAt: Date | null } | null }>(proposal: T): T {
  if (!proposal.lead?.deletedAt) return proposal
  return { ...proposal, lead: null } as T
}

export class BackofficeProposalRepository implements IBackofficeProposalRepository {
  async create(data: CreateBackofficeProposalInput): Promise<BackofficeProposalRecord> {
    return prisma.backofficeProposal.create({
      data: {
        publicCode: data.publicCode,
        leadId: data.leadId,
        productId: data.productId,
        title: data.title,
        recipients: data.recipients,
        deliverablesJson: data.deliverablesJson as unknown as Prisma.InputJsonValue,
        inclusions: data.inclusions,
        termMonths: data.termMonths,
        totalCents: data.totalCents,
        maxInstallments: data.maxInstallments,
        whatsappPhone: data.whatsappPhone,
        whatsappMessage: data.whatsappMessage,
        expiresAt: data.expiresAt,
        createdByProfileId: data.createdByProfileId,
      },
      select: PROPOSAL_SELECT,
    })
  }

  async findById(id: string): Promise<BackofficeProposalRecord | null> {
    const row = await prisma.backofficeProposal.findUnique({
      where: { id },
      select: PROPOSAL_SELECT,
    })
    return row ? withVisibleLead(row) : null
  }

  async findByPublicCode(publicCode: string): Promise<BackofficeProposalRecord | null> {
    const row = await prisma.backofficeProposal.findUnique({
      where: { publicCode },
      select: PROPOSAL_SELECT,
    })
    return row ? withVisibleLead(row) : null
  }

  async findByLeadId(leadId: string): Promise<BackofficeProposalRecord[]> {
    return prisma.backofficeProposal.findMany({
      where: { leadId },
      select: PROPOSAL_SELECT,
      orderBy: { createdAt: "desc" },
    })
  }

  async findAll(filters?: ListBackofficeProposalsFilters): Promise<BackofficeProposalRecord[]> {
    const search = filters?.search?.trim()
    const rows = await prisma.backofficeProposal.findMany({
      where: {
        ...(filters?.leadId ? { leadId: filters.leadId } : {}),
        ...(filters?.status ? { status: filters.status } : {}),
        ...(search
          ? {
              OR: [
                { title: { contains: search, mode: "insensitive" } },
                { publicCode: { contains: search, mode: "insensitive" } },
                { lead: { name: { contains: search, mode: "insensitive" } } },
                { product: { name: { contains: search, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      select: PROPOSAL_SELECT,
      orderBy: { createdAt: "desc" },
    })
    return rows.map(withVisibleLead)
  }

  async markSent(id: string, sentAt: Date): Promise<BackofficeProposalRecord> {
    return prisma.backofficeProposal.update({
      where: { id },
      data: { sentAt },
      select: PROPOSAL_SELECT,
    })
  }

  async markViewed(id: string, viewedAt: Date): Promise<void> {
    await prisma.backofficeProposal.updateMany({
      where: { id, viewedAt: null },
      data: { viewedAt },
    })
  }

  async revoke(id: string, revokedAt: Date): Promise<BackofficeProposalRecord> {
    return prisma.backofficeProposal.update({
      where: { id },
      data: { status: "revoked", revokedAt },
      select: PROPOSAL_SELECT,
    })
  }
}

export const backofficeProposalRepository = new BackofficeProposalRepository()
