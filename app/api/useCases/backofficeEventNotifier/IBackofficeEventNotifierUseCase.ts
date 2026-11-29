import type { Output } from "@/lib/output"
import type { PurchaseConfirmedEventInput } from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"

export type UpdateBackofficeEventNotifierConfigInput = {
  isEnabled: boolean
  webhookUrl: string | null
  bodyTemplate: string
  signingSecret?: string | null
  clearSigningSecret?: boolean
  updatedByBackofficeUserId: string | null
}

export type SendTestBackofficeEventNotifierInput = {
  webhookUrl?: string | null
  bodyTemplate?: string | null
  signingSecret?: string | null
}

export interface IBackofficeEventNotifierUseCase {
  getOverview(): Promise<Output>
  updateConfig(input: UpdateBackofficeEventNotifierConfigInput): Promise<Output>
  sendTest(input?: SendTestBackofficeEventNotifierInput): Promise<Output>
  notifyPurchaseConfirmed(input: PurchaseConfirmedEventInput): Promise<Output>
  retryDelivery(deliveryId: string): Promise<Output>
  dispatchPending(limit?: number): Promise<Output>
}
