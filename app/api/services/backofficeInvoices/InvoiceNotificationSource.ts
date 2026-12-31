import type { IBackofficeClientInvoicesRepository } from "@/app/api/infra/data/repositories/backoffice/ClientInvoicesRepository/IBackofficeClientInvoicesRepository"

export type InvoiceNotification = {
  readonly id: string
  /** Canal do envio (`email`, `whatsapp`, ...). */
  readonly channel: string
  readonly title: string
  readonly recipient: string
  readonly status: string
  readonly failureReason: string | null
  readonly occurredAt: string
  /** O que aconteceu depois do envio (entregue, aberto, devolvido...). */
  readonly updates: ReadonlyArray<{ readonly id: string; readonly type: string; readonly occurredAt: string }>
}

/** Avisos de uma fatura por canal. Canal novo = uma implementação registrada na composição. */
export interface InvoiceNotificationSource {
  readonly channel: string
  list(input: {
    readonly profileId: string
    readonly sourceIds: readonly string[]
  }): Promise<readonly InvoiceNotification[]>
}

const MAX_EMAILS = 100

export class EmailInvoiceNotificationSource implements InvoiceNotificationSource {
  readonly channel = "email"

  constructor(private readonly repository: Pick<IBackofficeClientInvoicesRepository, "listEmails">) {}

  async list(input: {
    readonly profileId: string
    readonly sourceIds: readonly string[]
  }): Promise<readonly InvoiceNotification[]> {
    const emails = await this.repository.listEmails({ ...input, limit: MAX_EMAILS })
    return emails.map((email) => ({
      id: email.id,
      channel: this.channel,
      title: email.subject,
      recipient: email.recipientEmail,
      status: email.status,
      failureReason: email.errorMessage,
      occurredAt: (email.sentAt ?? email.createdAt).toISOString(),
      updates: email.events.map((event) => ({
        id: event.id,
        type: event.type,
        occurredAt: event.occurredAt.toISOString(),
      })),
    }))
  }
}
