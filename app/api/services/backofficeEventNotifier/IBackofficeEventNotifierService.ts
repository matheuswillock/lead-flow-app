import type { PaymentProviderKey } from "@/lib/payment-provider/types"

export const PURCHASE_CONFIRMED_EVENT_KEY = "purchase_confirmed" as const
export const ADDON_PURCHASED_EVENT_KEY = "addon_purchased" as const
export const NEW_OPPORTUNITY_EVENT_KEY = "new_opportunity" as const
export const STUDIO_SIGNUP_EVENT_KEY = "studio_signup" as const
export const CRITICAL_ERROR_EVENT_KEY = "critical_error" as const
export const WAITLIST_JOINED_EVENT_KEY = "waitlist_joined" as const

export const BACKOFFICE_EVENT_KEYS = [
  PURCHASE_CONFIRMED_EVENT_KEY,
  ADDON_PURCHASED_EVENT_KEY,
  NEW_OPPORTUNITY_EVENT_KEY,
  STUDIO_SIGNUP_EVENT_KEY,
  CRITICAL_ERROR_EVENT_KEY,
  WAITLIST_JOINED_EVENT_KEY,
] as const

export type BackofficeEventKey = (typeof BACKOFFICE_EVENT_KEYS)[number]

export type PurchaseConfirmedSaleOrigin =
  | "adhesion"
  | "self_checkout"
  | "platform_purchase"
  | "subscription_renewal"
  | "operator_checkout"
  | "pending_action"
  | "subscription_change_order"
  | "standalone_charge"

export type PurchaseConfirmedEventInput = {
  saleOrigin: PurchaseConfirmedSaleOrigin
  saleId: string
  paymentId: string
  buyerName: string
  buyerEmail: string
  buyerPhone?: string | null
  planName: string
  amountCents: number | null
  paymentMethod: string
  provider: PaymentProviderKey | "EXTERNAL"
  confirmedAt?: Date
}

export type NewOpportunityEventInput = {
  leadId: string
  leadName: string
  leadEmail: string
  leadPhone?: string | null
  origin: string
  status: string
  organization?: string | null
  avgUsers?: string | null
  profileFit?: string | null
  notes?: string | null
  createdAt?: Date
}

export type StudioSignupEventInput = {
  profileId: string
  userName: string
  userEmail: string
  userPhone?: string | null
  role: string
  planName?: string | null
  subscriptionStatus?: string | null
  createdAt?: Date
}

export type CriticalErrorCategory = "payment_failed" | "delinquency" | "cron_failure" | "system_error"

export type CriticalErrorEventInput = {
  category: CriticalErrorCategory
  source: string
  title: string
  errorMessage: string
  referenceId: string
  customerEmail?: string | null
  occurredAt?: Date
}

export type WaitlistJoinedEventInput = {
  waitlistEntryId: string
  featureSlug: string
  featureName: string
  profileId: string
  userName: string
  userEmail: string
  userPhone?: string | null
  userRole: "master" | "manager"
  accountName?: string | null
  teamName?: string | null
  notes?: string | null
  createdAt?: Date
}

export type AddonPurchasedEventInput = {
  saleOrigin: PurchaseConfirmedSaleOrigin
  saleId: string
  paymentId: string
  buyerName: string
  buyerEmail: string
  buyerPhone?: string | null
  addonName: string
  productSlug: string
  teamName?: string | null
  billingCycle?: string | null
  amountCents?: number | null
  paymentMethod?: string | null
  provider?: PaymentProviderKey | "EXTERNAL" | null
  confirmedAt?: Date
}

export type BackofficeEventPayloadByKey = {
  [PURCHASE_CONFIRMED_EVENT_KEY]: PurchaseConfirmedEventInput
  [ADDON_PURCHASED_EVENT_KEY]: AddonPurchasedEventInput
  [NEW_OPPORTUNITY_EVENT_KEY]: NewOpportunityEventInput
  [STUDIO_SIGNUP_EVENT_KEY]: StudioSignupEventInput
  [CRITICAL_ERROR_EVENT_KEY]: CriticalErrorEventInput
  [WAITLIST_JOINED_EVENT_KEY]: WaitlistJoinedEventInput
}

export type EventNotifierVariableDescriptor = {
  key: string
  label: string
  example: string
}

export type BackofficeEventCatalogItem = {
  eventKey: BackofficeEventKey
  label: string
  description: string
  variables: EventNotifierVariableDescriptor[]
  defaultBodyTemplate: string
  discordBodyTemplate: string
  slackBodyTemplate: string
}

export type EventNotifierHttpDeliveryResult = {
  ok: boolean
  statusCode: number | null
  responseBody: unknown
  errorMessage: string | null
}

export type EventNotifierWebhookDeliverer = {
  deliver(args: {
    targetUrl: string
    preset: "generic"
    body: unknown
    signingSecret?: string | null
  }): Promise<EventNotifierHttpDeliveryResult>
}

export interface IBackofficeEventNotifierService {
  isSupportedEventKey(value: string): value is BackofficeEventKey
  getEventCatalog(): BackofficeEventCatalogItem[]
  getEventCatalogItem(eventKey: BackofficeEventKey): BackofficeEventCatalogItem
  getDefaultBodyTemplate(eventKey?: BackofficeEventKey): string
  getDiscordBodyTemplate(eventKey?: BackofficeEventKey): string
  getSlackBodyTemplate(eventKey?: BackofficeEventKey): string
  getAvailableVariables(eventKey?: BackofficeEventKey): EventNotifierVariableDescriptor[]
  getSamplePayloadInput<K extends BackofficeEventKey = typeof PURCHASE_CONFIRMED_EVENT_KEY>(
    eventKey?: K
  ): BackofficeEventPayloadByKey[K]
  renderBodyTemplate(
    template: string,
    input: PurchaseConfirmedEventInput
  ): { ok: true; payload: unknown } | { ok: false; error: string }
  renderEventBodyTemplate<K extends BackofficeEventKey>(
    eventKey: K,
    template: string,
    input: BackofficeEventPayloadByKey[K]
  ): { ok: true; payload: unknown } | { ok: false; error: string }
  deliverWebhook(args: {
    targetUrl: string
    payload: unknown
    signingSecret?: string | null
  }): Promise<EventNotifierHttpDeliveryResult>
}
