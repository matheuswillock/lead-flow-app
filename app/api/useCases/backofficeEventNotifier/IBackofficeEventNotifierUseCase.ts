import type { Output } from "@/lib/output"
import type {
  AddonPurchasedEventInput,
  BackofficeEventKey,
  CriticalErrorEventInput,
  NewOpportunityEventInput,
  PurchaseConfirmedEventInput,
  StudioSignupEventInput,
  WaitlistJoinedEventInput,
} from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"

export const BACKOFFICE_NOTIFIER_EVENT_KEYS = [
  "purchase_confirmed",
  "addon_purchased",
  "new_opportunity",
  "studio_signup",
  "critical_error",
  "waitlist_joined",
] as const

export type { BackofficeEventKey }

export type CreateBackofficeEventNotifierConfigUseCaseInput = {
  eventKey: BackofficeEventKey
  name: string
  isEnabled: boolean
  webhookUrl: string | null
  bodyTemplate: string
  signingSecret?: string
  updatedByBackofficeUserId: string | null
}

export type UpdateBackofficeEventNotifierConfigInput = {
  id?: string
  eventKey?: BackofficeEventKey
  name?: string
  isEnabled: boolean
  webhookUrl: string | null
  bodyTemplate: string
  signingSecret?: string
  clearSigningSecret?: boolean
  updatedByBackofficeUserId: string | null
}

export type SendTestBackofficeEventNotifierInput = {
  configId?: string
  eventKey?: BackofficeEventKey
  configName?: string
  webhookUrl?: string
  bodyTemplate?: string
  signingSecret?: string
}

export interface IBackofficeEventNotifierUseCase {
  getOverview(eventKey?: BackofficeEventKey | null): Promise<Output>
  createConfig(input: CreateBackofficeEventNotifierConfigUseCaseInput): Promise<Output>
  updateConfig(input: UpdateBackofficeEventNotifierConfigInput): Promise<Output>
  deleteConfig(id: string): Promise<Output>
  sendTest(input?: SendTestBackofficeEventNotifierInput): Promise<Output>
  notifyPurchaseConfirmed(input: PurchaseConfirmedEventInput): Promise<Output>
  notifyAddonPurchased(input: AddonPurchasedEventInput): Promise<Output>
  notifyNewOpportunity(input: NewOpportunityEventInput): Promise<Output>
  notifyStudioSignup(input: StudioSignupEventInput): Promise<Output>
  notifyCriticalError(input: CriticalErrorEventInput): Promise<Output>
  notifyWaitlistJoined(input: WaitlistJoinedEventInput): Promise<Output>
  retryDelivery(deliveryId: string): Promise<Output>
  dispatchPending(limit?: number): Promise<Output>
}
