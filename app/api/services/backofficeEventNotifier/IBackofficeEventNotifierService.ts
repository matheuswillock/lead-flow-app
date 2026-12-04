export const PURCHASE_CONFIRMED_EVENT_KEY = "purchase_confirmed" as const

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
  provider: "ASAAS" | "ABACATE_PAY" | "EXTERNAL"
  confirmedAt?: Date
}

export type EventNotifierVariableDescriptor = {
  key: string
  label: string
  example: string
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
  getDefaultBodyTemplate(): string
  getDiscordBodyTemplate(): string
  getAvailableVariables(): EventNotifierVariableDescriptor[]
  getSamplePayloadInput(): PurchaseConfirmedEventInput
  renderBodyTemplate(
    template: string,
    input: PurchaseConfirmedEventInput
  ): { ok: true; payload: unknown } | { ok: false; error: string }
  deliverWebhook(args: {
    targetUrl: string
    payload: unknown
    signingSecret?: string | null
  }): Promise<EventNotifierHttpDeliveryResult>
}
