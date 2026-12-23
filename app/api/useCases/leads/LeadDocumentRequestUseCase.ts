import { randomUUID } from "node:crypto";
import { NotificationType } from "@prisma/client";
import { Output } from "@/lib/output";
import { notificationService } from "@/app/api/services/notifications/NotificationService";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { STORAGE_BUCKETS } from "@/lib/supabase/storage";
import { getAppUrl } from "@/lib/utils/app-url";
import type {
  ILeadDocumentRequestUseCase,
  CreateRequestInput,
  UploadItemFile,
} from "./ILeadDocumentRequestUseCase";
import type { ILeadDocumentRequestService } from "@/app/api/services/leadDocumentRequest/ILeadDocumentRequestService";
import {
  leadDocumentRequestRepository,
  type ILeadDocumentRequestRepository,
} from "@/app/api/infra/data/repositories/leadDocumentRequest/LeadDocumentRequestRepository";

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function addThirtyDays(from: Date = new Date()): Date {
  return new Date(from.getTime() + THIRTY_DAYS_MS);
}

function isRequestExpired(expiresAt: Date): boolean {
  return expiresAt < new Date();
}

/** Upload público (o lead envia pelo link, sem usuário autenticado) e lembretes do cron: autor nulo. */
const PUBLIC_UPLOAD_AUDIT = { actorProfileId: null, source: "public_form" as const };
const CRON_AUDIT = { actorProfileId: null, source: "cron" as const };

export class LeadDocumentRequestUseCase implements ILeadDocumentRequestUseCase {
  constructor(
    private readonly service: ILeadDocumentRequestService,
    private readonly repository: ILeadDocumentRequestRepository = leadDocumentRequestRepository,
  ) {}

  async listRequests(leadId: string, teamId: string): Promise<Output> {
    const lead = await this.repository.findLeadTeamRef(leadId);

    if (!lead || lead.teamId !== teamId) {
      return new Output(false, [], ["Lead não encontrado ou sem permissão no seu time."], null);
    }

    const requests = await this.repository.listRequestsByLead(leadId);

    return new Output(true, [], [], requests);
  }

  async createRequest(input: CreateRequestInput): Promise<Output> {
    const { leadId, teamId, profileId, documents, message } = input;

    const lead = await this.repository.findLeadForRequest(leadId);

    if (!lead || lead.teamId !== teamId) {
      return new Output(false, [], ["Lead não encontrado ou sem permissão no seu time."], null);
    }

    if (!lead.email) {
      return new Output(
        false,
        [],
        ["O lead não possui e-mail cadastrado. Adicione um e-mail antes de solicitar documentos."],
        null
      );
    }

    const creator = await this.repository.findProfileFullName(profileId);

    const publicToken = randomUUID();
    const expiresAt = addThirtyDays();

    const audit = { actorProfileId: profileId, source: "app" as const };
    const request = await this.repository.createRequestWithItems(
      { leadId, teamId, profileId, publicToken, message: message ?? null, expiresAt, documents },
      audit,
    );

    const appUrl = getAppUrl();
    const publicUrl = `${appUrl}/documentos/${publicToken}`;
    const closerName = creator?.fullName ?? "Corretor";

    try {
      await this.service.sendRequestEmail(lead.email, {
        teamId,
        requestId: request.id,
        closerName,
        leadName: lead.name,
        publicUrl,
        documents,
        message,
      });

      await this.repository.updateRequest(request.id, { lastEmailSentAt: new Date() }, audit);
    } catch (emailError) {
      console.error(
        "[LeadDocumentRequestUseCase][createRequest] Erro ao enviar e-mail:",
        emailError
      );
    }

    return new Output(true, ["Solicitação de documentos criada com sucesso."], [], request);
  }

  async resendEmail(requestId: string, teamId: string, actorProfileId: string): Promise<Output> {
    const request = await this.repository.findRequestForResend(requestId);

    if (!request) {
      return new Output(false, [], ["Solicitação não encontrada."], null);
    }

    if (request.teamId !== teamId) {
      return new Output(false, [], ["Sem permissão para esta solicitação."], null);
    }

    if (!request.lead.email) {
      return new Output(false, [], ["O lead não possui e-mail cadastrado."], null);
    }

    const appUrl = getAppUrl();
    const publicUrl = `${appUrl}/documentos/${request.publicToken}`;
    const closerName = request.createdBy.fullName ?? "Corretor";

    await this.service.sendRequestEmail(request.lead.email, {
      teamId,
      requestId,
      closerName,
      leadName: request.lead.name,
      publicUrl,
      documents: request.items.map((item) => item.name),
      message: request.message ?? undefined,
    });

    await this.repository.updateRequest(
      requestId,
      { lastEmailSentAt: new Date(), expiresAt: addThirtyDays() },
      { actorProfileId, source: "app" },
    );

    return new Output(true, ["E-mail reenviado com sucesso."], [], null);
  }

  async getPublicRequest(publicToken: string): Promise<Output> {
    const request = await this.repository.findRequestByPublicToken(publicToken);

    if (!request) {
      return new Output(false, [], ["Solicitação não encontrada ou link inválido."], null);
    }

    if (isRequestExpired(request.expiresAt)) {
      return new Output(
        false,
        [],
        ["Esta solicitação de documentos expirou. Solicite um novo link ao corretor."],
        null
      );
    }

    return new Output(true, [], [], request);
  }

  async uploadItem(
    itemId: string,
    publicToken: string,
    file: UploadItemFile
  ): Promise<Output> {
    const item = await this.repository.findItemForUpload(itemId);

    if (!item || item.request.publicToken !== publicToken) {
      return new Output(false, [], ["Item não encontrado ou link inválido."], null);
    }

    if (isRequestExpired(item.request.expiresAt)) {
      return new Output(
        false,
        [],
        ["Esta solicitação de documentos expirou. Solicite um novo link ao corretor."],
        null
      );
    }

    if (item.uploadedAt) {
      return new Output(false, [], ["Este documento já foi enviado."], null);
    }

    const supabase = createSupabaseAdmin();
    if (!supabase) {
      return new Output(false, [], ["Erro de configuração do servidor."], null);
    }

    const storagePath = `${item.request.leadId}/doc-requests/${item.request.id}/${Date.now()}-${file.fileName}`;

    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKETS.LEAD_ATTACHMENTS)
      .upload(storagePath, file.buffer, {
        contentType: file.fileType,
        upsert: false,
      });

    if (uploadError) {
      console.error("[LeadDocumentRequestUseCase][uploadItem] Erro no upload:", uploadError);
      return new Output(false, [], ["Falha ao fazer upload do arquivo. Tente novamente."], null);
    }

    const { data: urlData } = supabase.storage
      .from(STORAGE_BUCKETS.LEAD_ATTACHMENTS)
      .getPublicUrl(storagePath);

    const now = new Date();

    const attachment = await this.repository.createAttachment(
      {
        leadId: item.request.leadId,
        fileName: file.fileName,
        fileUrl: urlData.publicUrl,
        storagePath,
        fileType: file.fileType,
        fileSize: file.fileSize,
        uploadedBy: item.request.createdByProfileId,
        uploadedAt: now,
      },
      PUBLIC_UPLOAD_AUDIT,
    );

    await this.repository.updateItem(itemId, { attachmentId: attachment.id, uploadedAt: now }, PUBLIC_UPLOAD_AUDIT);

    const allItems = item.request.items.map((i) =>
      i.id === itemId ? { ...i, attachmentId: attachment.id } : i
    );
    const uploadedCount = allItems.filter((i) => i.attachmentId !== null).length;
    const newStatus: "completed" | "partially_filled" =
      uploadedCount === allItems.length ? "completed" : "partially_filled";

    await this.repository.updateRequest(item.request.id, { status: newStatus }, PUBLIC_UPLOAD_AUDIT);

    try {
      await notificationService.createSystemNotification({
        recipientProfileId: item.request.createdByProfileId,
        teamId: item.request.teamId,
        message: "Um documento foi enviado na solicitação de documentos.",
        type: NotificationType.LEAD_DOCUMENT_UPLOADED,
      });
    } catch (notifError) {
      console.error(
        "[LeadDocumentRequestUseCase][uploadItem] Erro ao criar notificação:",
        notifError
      );
    }

    try {
      const [closer, lead] = await Promise.all([
        this.repository.findProfileContact(item.request.createdByProfileId),
        this.repository.findLeadNameAndCode(item.request.leadId),
      ]);

      if (closer?.email && closer.supabaseId && lead?.leadCode) {
        const appUrl = getAppUrl();
        await this.service.sendUploadNotificationEmail(closer.email, {
          teamId: item.request.teamId,
          documentId: itemId,
          closerName: closer.fullName ?? "Corretor",
          leadName: lead.name,
          documentName: file.fileName,
          leadCode: lead.leadCode,
          supabaseId: closer.supabaseId,
          appUrl,
        });
      }
    } catch (emailError) {
      console.error(
        "[LeadDocumentRequestUseCase][uploadItem] Erro ao enviar e-mail de notificação:",
        emailError
      );
    }

    return new Output(true, ["Documento enviado com sucesso."], [], { attachmentId: attachment.id });
  }

  async processReminders(): Promise<Output> {
    const cutoffDate = new Date(Date.now() - TWO_DAYS_MS);
    const now = new Date();

    const pendingRequests = await this.repository.findPendingForReminders(now, cutoffDate);

    console.info(
      `[LeadDocumentRequestUseCase][processReminders] Processando ${pendingRequests.length} solicitações`
    );

    const appUrl = getAppUrl();
    let successCount = 0;
    let errorCount = 0;

    for (const req of pendingRequests) {
      if (!req.lead.email) {
        continue;
      }

      const publicUrl = `${appUrl}/documentos/${req.publicToken}`;
      const closerName = req.createdBy.fullName ?? "Corretor";

      try {
        await this.service.sendRequestEmail(req.lead.email, {
          teamId: req.teamId,
          requestId: req.id,
          closerName,
          leadName: req.lead.name,
          publicUrl,
          documents: req.items.map((item) => item.name),
          message: req.message ?? undefined,
        });

        await this.repository.updateRequest(req.id, { lastEmailSentAt: new Date() }, CRON_AUDIT);

        successCount += 1;
      } catch (emailError) {
        console.error(
          `[LeadDocumentRequestUseCase][processReminders] Erro ao reenviar para ${req.id}:`,
          emailError
        );
        errorCount += 1;
      }
    }

    console.info(
      `[LeadDocumentRequestUseCase][processReminders] Concluído: ${successCount} enviados, ${errorCount} erros`
    );

    return new Output(
      true,
      [`${successCount} lembretes enviados, ${errorCount} erros`],
      [],
      { successCount, errorCount, total: pendingRequests.length }
    );
  }
}
