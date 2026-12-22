import type { LeadDeletionSnapshotRow } from "@/lib/leads/lead-deletion-report"

export interface LeadDeletionAlertDeliveryPort {
  claimPending(input: { now: Date; limit: number; burstId?: string }): Promise<ClaimedLeadDeletionAlert[]>
  markSent(input: { deliveryId: string; providerMessageId: string | null; sentAt: Date }): Promise<void>
  /** `nextAttemptAt` nulo quando as tentativas se esgotaram. */
  markFailed(input: { deliveryId: string; error: string; nextAttemptAt: Date | null }): Promise<void>
}

export type ClaimedLeadDeletionAlert = {
  deliveryId: string
  burstId: string
  teamId: string
  teamName: string
  recipientEmail: string
  recipientName: string | null
  /** Já inclui a tentativa atual. */
  attempts: number
  actorNames: string[]
  rows: LeadDeletionSnapshotRow[]
}

export interface LeadDeletionAlertEmailPort {
  sendEmail(options: {
    to: string
    subject: string
    html: string
    attachments: { filename: string; content: Buffer | string }[]
    idempotencyKey: string
  }): Promise<{ success: boolean; messageId?: string; error?: string }>
}
