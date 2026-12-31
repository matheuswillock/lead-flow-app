import { leadAutomationRepository } from "@/app/api/infra/data/repositories/leadAutomation/LeadAutomationRepository";
import type {
  AutomationExecutionContext,
  AutomationExecutionResult,
  IAutomationActionExecutor,
} from "./IAutomationActionExecutor";

export class AssignOperatorExecutor implements IAutomationActionExecutor {
  readonly actionType = "assign_operator" as const;

  async execute(ctx: AutomationExecutionContext): Promise<AutomationExecutionResult> {
    const strategy = ctx.actionConfig.assignStrategy ?? "round_robin";
    let targetProfileId = ctx.actionConfig.operatorProfileId ?? null;

    const activeMembers = await leadAutomationRepository.listAssignableMembers(ctx.lead.teamId);

    const eligible = activeMembers.filter((m) =>
      ["operator", "sdr", "closer", "manager"].includes(m.role)
    );

    if (eligible.length === 0) {
      return { status: "skipped", errorMessage: "Nenhum operador ativo no time" };
    }

    if (strategy === "specific_operator") {
      if (!targetProfileId || !eligible.some((m) => m.profileId === targetProfileId)) {
        return { status: "skipped", errorMessage: "Operador específico inválido ou inativo" };
      }
    } else {
      const next = eligible.find((m) => m.profileId !== ctx.lead.assignedTo) ?? eligible[0];
      targetProfileId = next.profileId;
    }

    if (!targetProfileId || targetProfileId === ctx.lead.assignedTo) {
      return { status: "skipped", errorMessage: "Lead já atribuído ao operador alvo" };
    }

    try {
      // Automação: sem usuário autenticado, então o autor é nulo.
      await leadAutomationRepository.assignOperator(ctx.lead.id, targetProfileId, {
        actorProfileId: null,
        source: "automation",
      });

      await leadAutomationRepository.createAutomationAssignActivity({
        leadId: ctx.lead.id,
        ruleId: ctx.rule.id,
        ruleName: ctx.rule.name,
        assignedTo: targetProfileId,
      });

      return {
        status: "success",
        payload: { actionType: this.actionType, leadName: ctx.lead.name },
      };
    } catch (error) {
      return {
        status: "failed",
        errorMessage: error instanceof Error ? error.message : "Falha ao atribuir operador",
      };
    }
  }
}
