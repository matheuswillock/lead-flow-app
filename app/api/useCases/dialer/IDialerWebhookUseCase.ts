import type { Output } from "@/lib/output"
import type { DialerNormalizedWebhookEvent } from "@/lib/dialer-provider/contracts"

export interface ValidateDialerWebhookIngressInput {
  readonly webhookSecret: string
  readonly rawPayload: unknown
}

export interface ProcessDialerWebhookQueueInput {
  readonly providerAccountId: string
  readonly providerKey: string
  readonly event: DialerNormalizedWebhookEvent
}

export interface IDialerWebhookUseCase {
  validateAndNormalizeIngress(input: ValidateDialerWebhookIngressInput): Promise<Output>
  processWebhookEvent(input: ProcessDialerWebhookQueueInput): Promise<Output>
}
