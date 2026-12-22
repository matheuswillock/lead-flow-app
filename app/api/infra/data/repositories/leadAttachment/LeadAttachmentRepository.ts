import { prisma } from "../../prisma";
import { withLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context";
import type {
  CreateLeadAttachmentInput,
  ILeadAttachmentRepository,
  LeadAttachmentDownloadRef,
  LeadAttachmentWithUploader,
} from "./ILeadAttachmentRepository";

const attachmentWithUploaderSelect = {
  id: true,
  leadId: true,
  fileName: true,
  fileUrl: true,
  storagePath: true,
  fileType: true,
  fileSize: true,
  uploadedBy: true,
  uploadedAt: true,
  uploader: {
    select: {
      id: true,
      fullName: true,
      email: true,
    },
  },
} as const;

export class LeadAttachmentRepository implements ILeadAttachmentRepository {
  async findDownloadRefsByLeadId(leadId: string): Promise<LeadAttachmentDownloadRef[]> {
    return await prisma.leadAttachment.findMany({
      where: { leadId },
      select: {
        id: true,
        fileName: true,
        fileType: true,
        storagePath: true,
        fileUrl: true,
      },
      orderBy: { uploadedAt: "asc" },
    });
  }

  async leadExists(leadId: string): Promise<boolean> {
    const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { id: true } });
    return lead !== null;
  }

  async profileExists(profileId: string): Promise<boolean> {
    const profile = await prisma.profile.findUnique({ where: { id: profileId }, select: { id: true } });
    return profile !== null;
  }

  async create(data: CreateLeadAttachmentInput, audit: LeadAuditContext): Promise<LeadAttachmentWithUploader> {
    return withLeadAuditContext(audit, (tx) =>
      tx.leadAttachment.create({
        data,
        select: attachmentWithUploaderSelect,
      }),
    );
  }

  async findById(attachmentId: string) {
    return prisma.leadAttachment.findUnique({ where: { id: attachmentId } });
  }

  async delete(attachmentId: string, audit: LeadAuditContext): Promise<void> {
    await withLeadAuditContext(audit, (tx) =>
      tx.leadAttachment.delete({ where: { id: attachmentId } }),
    );
  }

  async findManyByLeadId(leadId: string): Promise<LeadAttachmentWithUploader[]> {
    return prisma.leadAttachment.findMany({
      where: { leadId },
      select: attachmentWithUploaderSelect,
      orderBy: { uploadedAt: "desc" },
    });
  }
}

export const leadAttachmentRepository = new LeadAttachmentRepository();
