import type { LeadAttachment } from "@prisma/client";
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context";

/** Dados necessarios para baixar e anexar um arquivo do lead a um e-mail. */
export type LeadAttachmentDownloadRef = Pick<
  LeadAttachment,
  "id" | "fileName" | "fileType" | "storagePath" | "fileUrl"
>;

export interface CreateLeadAttachmentInput {
  leadId: string;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  fileType: string;
  fileSize: number;
  uploadedBy: string;
}

export interface LeadAttachmentWithUploader extends LeadAttachment {
  uploader: { id: string; fullName: string | null; email: string } | null;
}

export interface ILeadAttachmentRepository {
  /** Anexos do lead na ordem de upload, para montar a proposta. */
  findDownloadRefsByLeadId(leadId: string): Promise<LeadAttachmentDownloadRef[]>;
  leadExists(leadId: string): Promise<boolean>;
  profileExists(profileId: string): Promise<boolean>;
  create(data: CreateLeadAttachmentInput, audit: LeadAuditContext): Promise<LeadAttachmentWithUploader>;
  findById(attachmentId: string): Promise<LeadAttachment | null>;
  delete(attachmentId: string, audit: LeadAuditContext): Promise<void>;
  findManyByLeadId(leadId: string): Promise<LeadAttachmentWithUploader[]>;
}
