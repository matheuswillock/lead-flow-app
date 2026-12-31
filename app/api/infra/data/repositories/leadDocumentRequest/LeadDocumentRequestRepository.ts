import type { LeadDocumentRequestStatus } from "@prisma/client";
import { prisma } from "@/app/api/infra/data/prisma";
import { withLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context";

export const documentRequestItemSelect = {
  id: true,
  name: true,
  description: true,
  isRequired: true,
  uploadedAt: true,
  attachmentId: true,
  createdAt: true,
  updatedAt: true,
} as const;

export interface CreateDocumentRequestData {
  leadId: string;
  teamId: string;
  profileId: string;
  publicToken: string;
  message: string | null;
  expiresAt: Date;
  documents: string[];
}

export interface CreateLeadAttachmentData {
  leadId: string;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  fileType: string;
  fileSize: number;
  uploadedBy: string;
  uploadedAt: Date;
}

export class LeadDocumentRequestRepository {
  async findLeadTeamRef(leadId: string) {
    return prisma.lead.findUnique({ where: { id: leadId }, select: { id: true, teamId: true } });
  }

  async findLeadForRequest(leadId: string) {
    return prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, teamId: true, name: true, email: true },
    });
  }

  async findLeadNameAndCode(leadId: string) {
    return prisma.lead.findUnique({
      where: { id: leadId },
      select: { name: true, leadCode: true },
    });
  }

  async findProfileFullName(profileId: string) {
    return prisma.profile.findUnique({ where: { id: profileId }, select: { fullName: true } });
  }

  async findProfileContact(profileId: string) {
    return prisma.profile.findUnique({
      where: { id: profileId },
      select: { email: true, fullName: true, supabaseId: true },
    });
  }

  async listRequestsByLead(leadId: string) {
    return prisma.leadDocumentRequest.findMany({
      where: { leadId, lead: { deletedAt: null } },
      select: {
        id: true,
        leadId: true,
        teamId: true,
        createdByProfileId: true,
        publicToken: true,
        message: true,
        status: true,
        lastEmailSentAt: true,
        expiresAt: true,
        completedAt: true,
        createdAt: true,
        updatedAt: true,
        items: { select: documentRequestItemSelect },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async createRequestWithItems(data: CreateDocumentRequestData, audit: LeadAuditContext) {
    return withLeadAuditContext(audit, (tx) =>
      tx.leadDocumentRequest.create({
        data: {
          leadId: data.leadId,
          teamId: data.teamId,
          createdByProfileId: data.profileId,
          publicToken: data.publicToken,
          message: data.message,
          expiresAt: data.expiresAt,
          items: {
            create: data.documents.map((name) => ({
              name,
              isRequired: true,
            })),
          },
        },
        select: {
          id: true,
          leadId: true,
          teamId: true,
          publicToken: true,
          message: true,
          status: true,
          expiresAt: true,
          createdAt: true,
          updatedAt: true,
          items: { select: documentRequestItemSelect },
        },
      }),
    );
  }

  async updateRequest(
    requestId: string,
    data: { lastEmailSentAt?: Date; expiresAt?: Date; status?: LeadDocumentRequestStatus },
    audit: LeadAuditContext,
  ): Promise<void> {
    await withLeadAuditContext(audit, (tx) =>
      tx.leadDocumentRequest.update({ where: { id: requestId }, data }),
    );
  }

  async findRequestForResend(requestId: string) {
    return prisma.leadDocumentRequest.findUnique({
      where: { id: requestId, lead: { deletedAt: null } },
      select: {
        id: true,
        teamId: true,
        publicToken: true,
        message: true,
        items: { select: { name: true } },
        lead: { select: { name: true, email: true } },
        createdBy: { select: { fullName: true } },
      },
    });
  }

  async findRequestByPublicToken(publicToken: string) {
    return prisma.leadDocumentRequest.findUnique({
      where: { publicToken, lead: { deletedAt: null } },
      select: {
        id: true,
        publicToken: true,
        message: true,
        status: true,
        expiresAt: true,
        createdAt: true,
        items: {
          select: {
            id: true,
            name: true,
            description: true,
            isRequired: true,
            uploadedAt: true,
            attachmentId: true,
          },
        },
        lead: { select: { name: true } },
        createdBy: { select: { fullName: true } },
      },
    });
  }

  async findItemForUpload(itemId: string) {
    return prisma.leadDocumentRequestItem.findUnique({
      where: { id: itemId, request: { lead: { deletedAt: null } } },
      select: {
        id: true,
        uploadedAt: true,
        request: {
          select: {
            id: true,
            publicToken: true,
            teamId: true,
            leadId: true,
            createdByProfileId: true,
            status: true,
            expiresAt: true,
            items: { select: { id: true, attachmentId: true } },
          },
        },
      },
    });
  }

  async createAttachment(data: CreateLeadAttachmentData, audit: LeadAuditContext): Promise<{ id: string }> {
    return withLeadAuditContext(audit, (tx) => tx.leadAttachment.create({ data }));
  }

  async updateItem(itemId: string, data: { attachmentId: string; uploadedAt: Date }, audit: LeadAuditContext): Promise<void> {
    await withLeadAuditContext(audit, (tx) =>
      tx.leadDocumentRequestItem.update({ where: { id: itemId }, data }),
    );
  }

  async findPendingForReminders(now: Date, cutoffDate: Date) {
    return prisma.leadDocumentRequest.findMany({
      where: {
        status: { in: ["pending", "partially_filled"] },
        expiresAt: { gt: now },
        lead: { deletedAt: null },
        OR: [{ lastEmailSentAt: null }, { lastEmailSentAt: { lt: cutoffDate } }],
      },
      select: {
        id: true,
        teamId: true,
        publicToken: true,
        message: true,
        lead: { select: { email: true, name: true } },
        createdBy: { select: { fullName: true } },
        items: { select: { name: true } },
      },
    });
  }
}

/** Contrato usado pelo caso de uso: derivado da implementação, sem tipos do Prisma na camada de casos de uso. */
export type ILeadDocumentRequestRepository = Pick<
  LeadDocumentRequestRepository,
  | "findLeadTeamRef"
  | "findLeadForRequest"
  | "findLeadNameAndCode"
  | "findProfileFullName"
  | "findProfileContact"
  | "listRequestsByLead"
  | "createRequestWithItems"
  | "updateRequest"
  | "findRequestForResend"
  | "findRequestByPublicToken"
  | "findItemForUpload"
  | "createAttachment"
  | "updateItem"
  | "findPendingForReminders"
>;

export const leadDocumentRequestRepository = new LeadDocumentRequestRepository();
