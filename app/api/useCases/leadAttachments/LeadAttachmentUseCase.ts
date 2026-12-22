import { Output } from "@/lib/output";
import { ILeadAttachmentUseCase } from "./ILeadAttachmentUseCase";
import { leadAttachmentService } from "@/app/api/services/LeadAttachment/LeadAttachmentService";
import { ActivityType } from "@prisma/client";
import type { ILeadAttachmentRepository } from "@/app/api/infra/data/repositories/leadAttachment/ILeadAttachmentRepository";
import { leadAttachmentRepository } from "@/app/api/infra/data/repositories/leadAttachment/LeadAttachmentRepository";
import { leadActivityRepository } from "@/app/api/infra/data/repositories/leadActivity/LeadActivityRepository";

/** O autor de anexo é o perfil autenticado que envia ou remove; a rota já o resolveu no servidor. */
const appAuthor = (profileId: string) => ({ actorProfileId: profileId, source: "app" as const });

export class LeadAttachmentUseCase implements ILeadAttachmentUseCase {
  constructor(private readonly repository: ILeadAttachmentRepository = leadAttachmentRepository) {}

  /**
   * Faz upload de um attachment e salva no banco de dados
   */
  async uploadAttachment(leadId: string, file: File, uploadedBy: string): Promise<Output> {
    try {
      // Validar se o lead existe
      if (!(await this.repository.leadExists(leadId))) {
        return new Output(false, [], ["Lead not found"], null);
      }

      // Validar se o usuário existe
      if (!(await this.repository.profileExists(uploadedBy))) {
        return new Output(false, [], ["User not found"], null);
      }

      // Upload do arquivo para o Supabase Storage
      const uploadResult = await leadAttachmentService.uploadAttachment(file, leadId, uploadedBy);

      if (!uploadResult.success || !uploadResult.fileId || !uploadResult.publicUrl) {
        // Retornar erro já mapeado do storage service
        return new Output(
          false, 
          [], 
          [uploadResult.error || "Erro ao fazer upload do arquivo"], 
          null
        );
      }

      const resolvedFileName = uploadResult.fileName || file.name;

      // Salvar registro no banco de dados
      const attachment = await this.repository.create(
        {
          leadId,
          fileName: resolvedFileName,
          fileUrl: uploadResult.publicUrl,
          storagePath: uploadResult.fileId, // Caminho do arquivo no storage
          fileType: uploadResult.fileType || file.type,
          fileSize: uploadResult.fileSize || file.size,
          uploadedBy,
        },
        appAuthor(uploadedBy),
      );

      try {
        await leadActivityRepository.create(
          {
            leadId,
            type: ActivityType.note,
            body: `Arquivo enviado: ${resolvedFileName}`,
            payload: {
              fileName: resolvedFileName,
              fileType: uploadResult.fileType || file.type,
              fileSize: uploadResult.fileSize || file.size,
            },
            createdBy: uploadedBy,
          },
        );
      } catch (error) {
        console.warn("Não foi possível registrar atividade de upload de anexo:", error);
      }

      return new Output(true, ["File uploaded successfully"], [], attachment);
    } catch (error) {
      console.error("Error uploading attachment:", error);
      return new Output(
        false, 
        [], 
        ["Erro inesperado ao fazer upload do arquivo. Tente novamente"], 
        null
      );
    }
  }

  /**
   * Deleta um attachment do storage e do banco de dados
   */
  async deleteAttachment(attachmentId: string, leadId: string, deletedBy: string): Promise<Output> {
    try {
      // Buscar attachment no banco
      const attachment = await this.repository.findById(attachmentId);

      if (!attachment) {
        return new Output(false, [], ["Attachment not found"], null);
      }

      // Verificar se o attachment pertence ao lead
      if (attachment.leadId !== leadId) {
        return new Output(false, [], ["Attachment does not belong to this lead"], null);
      }

      // Usar o storagePath salvo no banco ao invés de tentar extrair da URL
      const storagePath = attachment.storagePath;

      // Deletar do Supabase Storage
      const deleteResult = await leadAttachmentService.deleteAttachment(storagePath);

      if (!deleteResult.success) {
        // Mesmo se falhar no storage, continuar para deletar do banco
        console.warn("Failed to delete from storage, but continuing:", deleteResult.error);
        // Opcional: pode querer retornar erro se preferir não deletar do banco quando falha no storage
      }

      // Deletar do banco de dados
      await this.repository.delete(attachmentId, appAuthor(deletedBy));

      try {
        await leadActivityRepository.create(
          {
            leadId,
            type: ActivityType.note,
            body: `Arquivo removido: ${attachment.fileName}`,
            payload: {
              fileName: attachment.fileName,
              fileType: attachment.fileType,
              fileSize: attachment.fileSize,
            },
            createdBy: deletedBy,
          },
        );
      } catch (error) {
        console.warn("Não foi possível registrar atividade de remoção de anexo:", error);
      }

      return new Output(true, ["Anexo deletado com sucesso"], [], null);
    } catch (error) {
      console.error("Error deleting attachment:", error);
      return new Output(
        false, 
        [], 
        ["Erro inesperado ao deletar o arquivo. Tente novamente"], 
        null
      );
    }
  }

  /**
   * Lista todos os attachments de um lead
   */
  async listAttachments(leadId: string): Promise<Output> {
    try {
      // Verificar se o lead existe
      if (!(await this.repository.leadExists(leadId))) {
        return new Output(false, [], ["Lead not found"], null);
      }

      // Buscar attachments do lead
      const attachments = await this.repository.findManyByLeadId(leadId);

      return new Output(true, [], [], attachments);
    } catch (error) {
      console.error("Error listing attachments:", error);
      return new Output(false, [], ["Internal server error"], null);
    }
  }
}

export const leadAttachmentUseCase = new LeadAttachmentUseCase();
