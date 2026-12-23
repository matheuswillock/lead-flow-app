import { Output } from "@/lib/output";
import { Prisma } from "@prisma/client";
import { ILeadTagUseCase } from "./ILeadTagUseCase";
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context";
import { leadTagRepository } from "@/app/api/infra/data/repositories/leadTag/LeadTagRepository";
import type { ILeadTagRepository } from "@/app/api/infra/data/repositories/leadTag/ILeadTagRepository";

class LeadTagUseCase implements ILeadTagUseCase {
  constructor(private readonly repository: ILeadTagRepository = leadTagRepository) {}

  async listTeamTags(teamId: string): Promise<Output> {
    try {
      console.info("[LeadTagUseCase][listTeamTags] teamId:", teamId);
      const tags = await this.repository.listTeamTags(teamId);
      return new Output(
        true,
        [],
        [],
        tags.map(({ _count, ...tag }) => ({ ...tag, assignmentCount: _count.assignments })),
      );
    } catch (error) {
      console.error("[LeadTagUseCase][listTeamTags] Erro:", error);
      return new Output(false, [], ["Erro ao listar tags do time"], null);
    }
  }

  async createTeamTag(teamId: string, profileId: string, name: string, color: string): Promise<Output> {
    try {
      console.info("[LeadTagUseCase][createTeamTag] teamId:", teamId, "profileId:", profileId);
      if (!name || name.trim().length === 0) {
        return new Output(false, [], ["Nome da tag é obrigatório"], null);
      }
      if (!color || color.trim().length === 0) {
        return new Output(false, [], ["Cor da tag é obrigatória"], null);
      }

      const lastSortOrder = await this.repository.findLastSortOrder(teamId);

      const sortOrder = (lastSortOrder ?? 0) + 1;

      const tag = await this.repository.createTag({
        teamId,
        name: name.trim(),
        color: color.trim(),
        sortOrder,
      });

      const { _count, ...createdTag } = tag;
      return new Output(
        true,
        ["Tag criada com sucesso"],
        [],
        { ...createdTag, assignmentCount: _count.assignments },
      );
    } catch (error) {
      console.error("[LeadTagUseCase][createTeamTag] Erro:", error);
      return new Output(false, [], ["Erro ao criar tag"], null);
    }
  }

  async deleteTeamTag(teamId: string, tagId: string, audit: LeadAuditContext): Promise<Output> {
    try {
      console.info("[LeadTagUseCase][deleteTeamTag] teamId:", teamId, "tagId:", tagId);
      const tag = await this.repository.findTagById(tagId);

      if (!tag || tag.teamId !== teamId) {
        return new Output(false, [], ["Tag não encontrada ou sem permissão"], null);
      }

      await this.repository.deleteTagWithAssignments(tagId, audit);

      return new Output(true, ["Tag removida com sucesso"], [], null);
    } catch (error) {
      console.error("[LeadTagUseCase][deleteTeamTag] Erro:", error);
      return new Output(false, [], ["Erro ao remover tag"], null);
    }
  }

  async updateTeamTag(teamId: string, tagId: string, name: string, color: string): Promise<Output> {
    try {
      const normalizedName = name.trim();
      const normalizedColor = color.trim();
      if (!normalizedName) return new Output(false, [], ["Nome da etiqueta é obrigatório"], null);
      if (!/^#[\da-f]{6}$/i.test(normalizedColor)) {
        return new Output(false, [], ["Cor da etiqueta inválida"], null);
      }

      const tag = await this.repository.findTagInTeam(teamId, tagId);
      if (!tag) return new Output(false, [], ["Etiqueta não encontrada ou sem permissão"], null);

      const updated = await this.repository.updateTag(tagId, { name: normalizedName, color: normalizedColor });
      const { _count, ...updatedTag } = updated;
      return new Output(
        true,
        ["Etiqueta atualizada"],
        [],
        { ...updatedTag, assignmentCount: _count.assignments },
      );
    } catch (error) {
      console.error("[LeadTagUseCase][updateTeamTag] Erro:", error);
      return new Output(false, [], ["Erro ao atualizar etiqueta"], null);
    }
  }

  async listLeadTags(leadId: string, teamId: string): Promise<Output> {
    try {
      console.info("[LeadTagUseCase][listLeadTags] leadId:", leadId, "teamId:", teamId);
      const lead = await this.repository.findLeadById(leadId);

      if (!lead || lead.teamId !== teamId) {
        return new Output(false, [], ["Lead não encontrado ou sem permissão"], null);
      }

      const assignments = await this.repository.listAssignmentsByLead(leadId);

      return new Output(true, [], [], assignments);
    } catch (error) {
      console.error("[LeadTagUseCase][listLeadTags] Erro:", error);
      return new Output(false, [], ["Erro ao listar tags do lead"], null);
    }
  }

  async applyTagToLead(leadId: string, tagId: string, teamId: string, audit: LeadAuditContext): Promise<Output> {
    try {
      console.info("[LeadTagUseCase][applyTagToLead] leadId:", leadId, "tagId:", tagId, "teamId:", teamId);
      const tag = await this.repository.findTagById(tagId);

      if (!tag || tag.teamId !== teamId) {
        return new Output(false, [], ["Tag não encontrada ou sem permissão"], null);
      }

      const lead = await this.repository.findLeadById(leadId);

      if (!lead || lead.teamId !== teamId) {
        return new Output(false, [], ["Lead não encontrado ou sem permissão"], null);
      }

      try {
        const assignment = await this.repository.createAssignment(leadId, tagId, audit);
        return new Output(true, ["Tag aplicada com sucesso"], [], assignment);
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          const existing = await this.repository.findAssignment(leadId, tagId);
          return new Output(true, ["Tag já aplicada ao lead"], [], existing);
        }
        throw err;
      }
    } catch (error) {
      console.error("[LeadTagUseCase][applyTagToLead] Erro:", error);
      return new Output(false, [], ["Erro ao aplicar tag ao lead"], null);
    }
  }

  async removeTagFromLead(leadId: string, tagId: string, teamId: string, audit: LeadAuditContext): Promise<Output> {
    try {
      console.info("[LeadTagUseCase][removeTagFromLead] leadId:", leadId, "tagId:", tagId, "teamId:", teamId);
      const lead = await this.repository.findLeadById(leadId);

      if (!lead || lead.teamId !== teamId) {
        return new Output(false, [], ["Lead não encontrado ou sem permissão"], null);
      }

      await this.repository.deleteAssignments(leadId, tagId, audit);

      return new Output(true, ["Tag removida do lead com sucesso"], [], null);
    } catch (error) {
      console.error("[LeadTagUseCase][removeTagFromLead] Erro:", error);
      return new Output(false, [], ["Erro ao remover tag do lead"], null);
    }
  }
}

export const leadTagUseCase = new LeadTagUseCase();
