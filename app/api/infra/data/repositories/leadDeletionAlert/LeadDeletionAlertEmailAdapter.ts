import { createEmailService } from "@/lib/email/create-email-service"
import type { LeadDeletionAlertEmailPort } from "@/app/api/services/leads/LeadDeletionAlertService"

type AlertEmailOptions = Parameters<LeadDeletionAlertEmailPort["sendEmail"]>[0]

/** Subconjunto do EmailService usado aqui; em teste entra um envio falso. */
export interface AlertEmailSender {
  sendEmailUntracked(options: {
    to: string[]
    subject: string
    html: string
    attachments: { filename: string; content: Buffer | string }[]
    idempotencyKey: string
  }): Promise<unknown>
}

type SendOutcome = { success: boolean; messageId?: string; error?: string }

const DEFAULT_SENDER: AlertEmailSender = {
  sendEmailUntracked: (options) => createEmailService().sendEmailUntracked(options),
}

/**
 * Envia o alerta pelo EmailService sem tracking de time (o alerta não é um e-mail do produto por time).
 * A porta recebe um destinatário; o serviço de e-mail recebe lista. Erros viram resultado, nunca exceção.
 */
export class LeadDeletionAlertEmailAdapter implements LeadDeletionAlertEmailPort {
  constructor(private readonly sender: AlertEmailSender = DEFAULT_SENDER) {}

  async sendEmail(options: AlertEmailOptions): Promise<SendOutcome> {
    try {
      const result = await this.sender.sendEmailUntracked({
        to: [options.to],
        subject: options.subject,
        html: options.html,
        attachments: options.attachments,
        idempotencyKey: options.idempotencyKey,
      })
      return toOutcome(result)
    } catch {
      return { success: false, error: "Exceção no provedor de e-mail" }
    }
  }
}

/** O EmailService devolve `{ success, data: { data: { id }, error } }` ou `{ success: false, error }`. */
function toOutcome(result: unknown): SendOutcome {
  if (!isRecord(result)) return { success: false, error: "Resposta inesperada do provedor de e-mail" }
  if (result.success !== true) {
    return { success: false, error: typeof result.error === "string" ? result.error : "Falha desconhecida" }
  }
  return { success: true, messageId: resendMessageId(result.data) }
}

function resendMessageId(data: unknown): string | undefined {
  if (!isRecord(data) || !isRecord(data.data)) return undefined
  return typeof data.data.id === "string" ? data.data.id : undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}
