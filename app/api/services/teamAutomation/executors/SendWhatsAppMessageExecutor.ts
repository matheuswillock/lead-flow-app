import type {
  AutomationExecutionContext,
  AutomationExecutionResult,
  IAutomationActionExecutor,
} from "./IAutomationActionExecutor"

/**
 * Executor temporariamente desativado durante a migração do módulo legado de WhatsApp
 * para o novo WhatsApp Studio (D-API).
 */
export class SendWhatsAppMessageExecutor implements IAutomationActionExecutor {
  readonly actionType = "send_whatsapp_message" as const

  async execute(ctx: AutomationExecutionContext): Promise<AutomationExecutionResult> {
    if (!ctx.actionConfig.messageTemplate?.trim()) {
      return { status: "skipped", errorMessage: "Template de mensagem vazio" }
    }

    return {
      status: "skipped",
      errorMessage: "WhatsApp em migração para WhatsApp Studio (D-API)",
    }
  }
}
