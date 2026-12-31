import { ActivityType, type PlanQuoteSource, type Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"

export type PlanQuoteScope = { teamId: string; ownerProfileId: string }

export type PlanQuoteInput = {
  nome: string
  state: Prisma.InputJsonValue
  resumo?: Prisma.InputJsonValue
  leadId?: string | null
  source?: PlanQuoteSource
}

const leadSummarySelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  cnpj: true,
  leadCode: true,
} as const

const quoteSelect = {
  id: true,
  nome: true,
  leadId: true,
  lead: { select: { ...leadSummarySelect, deletedAt: true } },
  state: true,
  resumo: true,
  source: true,
  createdAt: true,
  updatedAt: true,
} as const

type QuoteRowWithLead = { lead: (Record<string, unknown> & { deletedAt: Date | null }) | null }

/**
 * Lead na lixeira some da cotação (`lead: null`): a extensão de lixeira não filtra a relação aninhada
 * em `select`. A cotação segue; o lead volta ao restaurar. `deletedAt` não vai para a resposta.
 */
function presentQuote<T extends QuoteRowWithLead>(
  quote: T,
): Omit<T, "lead"> & { lead: Omit<NonNullable<T["lead"]>, "deletedAt"> | null } {
  const { lead, ...rest } = quote
  if (!lead || lead.deletedAt) return { ...rest, lead: null }
  const { deletedAt: _deletedAt, ...visibleLead } = lead
  return { ...rest, lead: visibleLead as Omit<NonNullable<T["lead"]>, "deletedAt"> }
}

export class PrismaPlanQuoteRepository {
  async list(scope: PlanQuoteScope) {
    const rows = await prisma.planQuote.findMany({
      where: scope,
      select: quoteSelect,
      orderBy: { updatedAt: "desc" },
    })
    return rows.map(presentQuote)
  }

  async findOwned(id: string, scope: PlanQuoteScope) {
    const row = await prisma.planQuote.findFirst({ where: { id, ...scope }, select: quoteSelect })
    return row ? presentQuote(row) : null
  }

  async create(scope: PlanQuoteScope, data: PlanQuoteInput) {
    const row = await prisma.planQuote.create({ data: { ...scope, ...data }, select: quoteSelect })
    return presentQuote(row)
  }

  async update(id: string, data: Partial<PlanQuoteInput>) {
    const row = await prisma.planQuote.update({ where: { id }, data, select: quoteSelect })
    return presentQuote(row)
  }

  async delete(id: string) {
    await prisma.planQuote.delete({ where: { id } })
  }

  async findTeamLead(leadId: string, teamId: string) {
    return prisma.lead.findFirst({
      where: { id: leadId, teamId, deletedAt: null },
      select: { id: true },
    })
  }

  async listByLead(teamId: string, leadId: string) {
    return prisma.planQuote.findMany({
      where: { teamId, leadId },
      select: {
        ...quoteSelect,
        owner: { select: { id: true, fullName: true } },
        shares: {
          select: { token: true, createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { updatedAt: "desc" },
    })
  }

  async findLatestShareToken(quoteId: string): Promise<string | null> {
    const share = await prisma.planQuoteShare.findFirst({
      where: { quoteId },
      orderBy: { createdAt: "desc" },
      select: { token: true },
    })
    return share?.token ?? null
  }

  async recordQuoteActivity(params: {
    leadId: string
    createdBy: string
    body: string
    payload: Prisma.InputJsonValue
  }) {
    return prisma.leadActivity.create({
      data: {
        leadId: params.leadId,
        type: ActivityType.note,
        body: params.body,
        payload: params.payload,
        createdBy: params.createdBy,
      },
      select: { id: true },
    })
  }

  async createShare(quoteId: string, token: string, payload: Prisma.InputJsonValue) {
    return prisma.planQuoteShare.create({
      data: { quoteId, token, payload },
      select: { id: true, token: true, createdAt: true },
    })
  }

  /** Link público some enquanto o lead da cotação estiver na lixeira (o snapshot não é apagado). */
  async findShareByToken(token: string) {
    return prisma.planQuoteShare.findUnique({
      where: { token, quote: { OR: [{ leadId: null }, { lead: { deletedAt: null } }] } },
      select: { token: true, payload: true, createdAt: true, expiresAt: true },
    })
  }
}
