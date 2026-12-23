import {
  BackofficeLeadOrigin,
  type Prisma,
} from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import { phoneContactFields } from "@/lib/phone-contact"
import type {
  CreateBackofficeLeadInput,
  BackofficeLeadWithRelations,
  IBackofficeLeadRepository,
  ListBackofficeLeadsParams,
  UpdateBackofficeLeadInput,
  UpdateBackofficeLeadStatusInput,
  DeleteBackofficeLeadOptions,
} from "./IBackofficeLeadRepository"
import { setLeadAuditContext, withLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context"

const backofficeLeadUserSelect = {
  id: true,
  email: true,
  isActive: true,
  isSdr: true,
  isCloser: true,
  profile: {
    select: {
      fullName: true,
      email: true,
    },
  },
} satisfies Prisma.BackofficeUserSelect

const backofficeLeadInclude = {
  sdrBackofficeUser: {
    select: backofficeLeadUserSelect,
  },
  closerBackofficeUser: {
    select: backofficeLeadUserSelect,
  },
  adhesion: {
    select: {
      id: true,
      status: true,
      expiresAt: true,
      paidAt: true,
    },
  },
} satisfies Prisma.BackofficeLeadInclude

export class BackofficeLeadRepository implements IBackofficeLeadRepository {
  async create(data: CreateBackofficeLeadInput, audit: LeadAuditContext): Promise<BackofficeLeadWithRelations> {
    return withLeadAuditContext(audit, (tx) => tx.backofficeLead.create({
      data: {
        id: data.id,
        name: data.name,
        email: data.email ?? null,
        phone: data.phone ?? null,
        ...phoneContactFields(data.phone, "BR"),
        cpfCnpj: data.cpfCnpj ?? null,
        notes: data.notes ?? null,
        status: data.status,
        origin: data.origin ?? BackofficeLeadOrigin.manual,
        sourceExternalId: data.sourceExternalId ?? null,
        sourceWebhookEventId: data.sourceWebhookEventId ?? null,
        sdrBackofficeUserId: data.sdrBackofficeUserId ?? null,
        closerBackofficeUserId: data.closerBackofficeUserId ?? null,
        meetingDate: data.meetingDate ?? null,
        meetingTitle: data.meetingTitle ?? null,
        meetingNotes: data.meetingNotes ?? null,
        meetingLink: data.meetingLink ?? null,
        meetingType: data.meetingType ?? null,
        meetingExtraGuests: data.meetingExtraGuests ?? [],
        createdByProfileId: data.createdByProfileId ?? null,
        qualificationLeadOrganization: data.qualificationLeadOrganization ?? null,
        qualificationAvgUsers: data.qualificationAvgUsers ?? null,
        qualificationProfileFit: data.qualificationProfileFit ?? null,
      },
      include: backofficeLeadInclude,
    }))
  }

  async findMany(params?: ListBackofficeLeadsParams): Promise<BackofficeLeadWithRelations[]> {
    return prisma.backofficeLead.findMany({
      where: params?.status ? { status: params.status } : undefined,
      include: backofficeLeadInclude,
      orderBy: { createdAt: "desc" },
    })
  }

  async findById(id: string): Promise<BackofficeLeadWithRelations | null> {
    return prisma.backofficeLead.findUnique({
      where: { id },
      include: backofficeLeadInclude,
    })
  }

  async findBySourceExternalId(
    sourceExternalId: string
  ): Promise<BackofficeLeadWithRelations | null> {
    return prisma.backofficeLead.findUnique({
      where: { sourceExternalId },
      include: backofficeLeadInclude,
    })
  }

  async update(
    id: string,
    data: UpdateBackofficeLeadInput,
    audit: LeadAuditContext
  ): Promise<BackofficeLeadWithRelations> {
    return withLeadAuditContext(audit, (tx) => tx.backofficeLead.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.email !== undefined ? { email: data.email } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.phone !== undefined ? phoneContactFields(data.phone, "BR") : {}),
        ...(data.cpfCnpj !== undefined ? { cpfCnpj: data.cpfCnpj } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        ...(data.sdrBackofficeUserId !== undefined
          ? { sdrBackofficeUserId: data.sdrBackofficeUserId }
          : {}),
        ...(data.closerBackofficeUserId !== undefined
          ? { closerBackofficeUserId: data.closerBackofficeUserId }
          : {}),
        ...(data.meetingDate !== undefined ? { meetingDate: data.meetingDate } : {}),
        ...(data.meetingTitle !== undefined ? { meetingTitle: data.meetingTitle } : {}),
        ...(data.meetingNotes !== undefined ? { meetingNotes: data.meetingNotes } : {}),
        ...(data.meetingLink !== undefined ? { meetingLink: data.meetingLink } : {}),
        ...(data.meetingType !== undefined ? { meetingType: data.meetingType } : {}),
        ...(data.meetingExtraGuests !== undefined
          ? { meetingExtraGuests: data.meetingExtraGuests }
          : {}),
        ...(data.qualificationLeadOrganization !== undefined ? { qualificationLeadOrganization: data.qualificationLeadOrganization } : {}),
        ...(data.qualificationAvgUsers !== undefined ? { qualificationAvgUsers: data.qualificationAvgUsers } : {}),
        ...(data.qualificationProfileFit !== undefined ? { qualificationProfileFit: data.qualificationProfileFit } : {}),
      },
      include: backofficeLeadInclude,
    }))
  }

  async updateStatus(
    id: string,
    data: UpdateBackofficeLeadStatusInput,
    audit: LeadAuditContext
  ): Promise<BackofficeLeadWithRelations> {
    return withLeadAuditContext(audit, (tx) => tx.backofficeLead.update({
      where: { id },
      data: {
        status: data.status,
        statusEnteredAt: new Date(),
        ...(data.closerBackofficeUserId !== undefined
          ? { closerBackofficeUserId: data.closerBackofficeUserId }
          : {}),
        ...(data.meetingDate !== undefined ? { meetingDate: data.meetingDate } : {}),
        ...(data.meetingTitle !== undefined ? { meetingTitle: data.meetingTitle } : {}),
        ...(data.meetingNotes !== undefined ? { meetingNotes: data.meetingNotes } : {}),
        ...(data.meetingLink !== undefined ? { meetingLink: data.meetingLink } : {}),
        ...(data.meetingType !== undefined ? { meetingType: data.meetingType } : {}),
        ...(data.meetingExtraGuests !== undefined
          ? { meetingExtraGuests: data.meetingExtraGuests }
          : {}),
      },
      include: backofficeLeadInclude,
    }))
  }

  /**
   * Manda o lead para a lixeira (a exclusão física é bloqueada pelo banco). Adesões ficam: a purga
   * recusa lead com adesão, e apagá-las aqui perderia dado de contrato.
   * `sourceExternalId` é liberado em toda exclusão: o índice único não é parcial e a extensão esconde
   * a lixeira da busca por chave, então um lead na lixeira bloquearia o próximo envio com a mesma chave.
   * O valor antigo fica no `before` da linha de auditoria, então nada se perde.
   */
  async delete(id: string, options: DeleteBackofficeLeadOptions): Promise<void> {
    const source = options.source ?? "backoffice"

    await prisma.$transaction(async (tx) => {
      await setLeadAuditContext(tx, { actorProfileId: options.actorProfileId, source })
      // `deletedAt` no where desliga a injeção de lixeira da extensão: o update enxerga só leads ativos.
      await tx.backofficeLead.updateMany({
        where: { id, deletedAt: null },
        data: {
          deletedAt: new Date(),
          deletedByProfileId: options.actorProfileId,
          sourceExternalId: null,
        },
      })
    })
  }
}
