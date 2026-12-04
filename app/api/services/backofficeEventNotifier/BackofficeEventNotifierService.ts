import type {
  EventNotifierHttpDeliveryResult,
  EventNotifierVariableDescriptor,
  EventNotifierWebhookDeliverer,
  IBackofficeEventNotifierService,
  PurchaseConfirmedEventInput,
  PurchaseConfirmedSaleOrigin,
} from "./IBackofficeEventNotifierService"

const SALE_ORIGIN_LABELS: Record<PurchaseConfirmedSaleOrigin, string> = {
  adhesion: "Adesão backoffice",
  self_checkout: "Self-checkout",
  platform_purchase: "Add-on / Compra na plataforma",
  subscription_renewal: "Renovação de assinatura",
  operator_checkout: "Checkout de operador",
  pending_action: "Ação pendente paga",
  subscription_change_order: "Alteração de assinatura",
  standalone_charge: "Cobrança avulsa",
}

export const DEFAULT_PURCHASE_CONFIRMED_TEMPLATE = JSON.stringify(
  {
    event: "{{event}}",
    saleOrigin: "{{saleOrigin}}",
    saleOriginLabel: "{{saleOriginLabel}}",
    message:
      "Compra confirmada ({{saleOriginLabel}}): {{buyerName}} — {{planName}} ({{amountFormatted}})",
    data: {
      saleId: "{{saleId}}",
      paymentId: "{{paymentId}}",
      buyerName: "{{buyerName}}",
      buyerEmail: "{{buyerEmail}}",
      buyerPhone: "{{buyerPhone}}",
      planName: "{{planName}}",
      amountCents: "{{amountCents}}",
      amountFormatted: "{{amountFormatted}}",
      paymentMethod: "{{paymentMethod}}",
      provider: "{{provider}}",
      confirmedAt: "{{confirmedAt}}",
    },
  },
  null,
  2
)

export const DISCORD_PURCHASE_CONFIRMED_TEMPLATE = JSON.stringify(
  {
    content:
      "Compra confirmada ({{saleOriginLabel}}): **{{buyerName}}** — {{planName}} ({{amountFormatted}})",
    embeds: [
      {
        title: "Compra confirmada ({{saleOriginLabel}})",
        color: 15879747,
        fields: [
          { name: "Comprador", value: "{{buyerName}}", inline: true },
          { name: "E-mail", value: "{{buyerEmail}}", inline: true },
          { name: "Telefone", value: "{{buyerPhone}}", inline: true },
          { name: "Plano / Produto", value: "{{planName}}", inline: true },
          { name: "Valor", value: "{{amountFormatted}}", inline: true },
          { name: "Pagamento", value: "{{paymentMethod}} ({{provider}})", inline: true },
          { name: "ID da venda", value: "{{saleId}}", inline: true },
          { name: "ID do pagamento", value: "{{paymentId}}", inline: true },
        ],
        timestamp: "{{confirmedAt}}",
      },
    ],
  },
  null,
  2
)

const AVAILABLE_VARIABLES: EventNotifierVariableDescriptor[] = [
  { key: "event", label: "Nome do evento", example: "purchase.confirmed" },
  { key: "saleOrigin", label: "Código da origem da compra", example: "self_checkout" },
  { key: "saleOriginLabel", label: "Origem legível da compra", example: "Self-checkout" },
  { key: "saleId", label: "ID da venda/assinatura", example: "sale_123456" },
  { key: "paymentId", label: "ID do pagamento", example: "pay_123456" },
  { key: "buyerName", label: "Nome do comprador", example: "Maria Silva" },
  { key: "buyerEmail", label: "E-mail do comprador", example: "maria@corretora.com.br" },
  { key: "buyerPhone", label: "Telefone do comprador", example: "(11) 99999-0000" },
  { key: "planName", label: "Plano ou produto", example: "Corretor Studio Pro" },
  { key: "amountCents", label: "Valor em centavos", example: "29700" },
  { key: "amountFormatted", label: "Valor formatado (BRL)", example: "R$ 297,00" },
  { key: "paymentMethod", label: "Forma de pagamento", example: "PIX" },
  { key: "provider", label: "Provedor", example: "ASAAS" },
  { key: "confirmedAt", label: "Data da confirmação (ISO)", example: "2026-11-27T18:00:00.000Z" },
]

function formatCurrencyBrl(amountCents: number | null): string {
  if (amountCents === null || !Number.isFinite(amountCents)) {
    return "R$ 0,00"
  }
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(amountCents / 100)
}

function escapeJsonStringContent(value: string): string {
  const serialized = JSON.stringify(value)
  return serialized.slice(1, -1)
}

function buildVariableMap(input: PurchaseConfirmedEventInput): Record<string, string> {
  const confirmedAt = (input.confirmedAt ?? new Date()).toISOString()
  return {
    event: "purchase.confirmed",
    saleOrigin: input.saleOrigin,
    saleOriginLabel: SALE_ORIGIN_LABELS[input.saleOrigin] ?? input.saleOrigin,
    saleId: input.saleId,
    paymentId: input.paymentId,
    buyerName: input.buyerName,
    buyerEmail: input.buyerEmail,
    buyerPhone: input.buyerPhone ?? "",
    planName: input.planName,
    amountCents: input.amountCents !== null ? String(input.amountCents) : "0",
    amountFormatted: formatCurrencyBrl(input.amountCents),
    paymentMethod: input.paymentMethod,
    provider: input.provider,
    confirmedAt,
  }
}

export class BackofficeEventNotifierService implements IBackofficeEventNotifierService {
  constructor(private readonly deliveryService?: EventNotifierWebhookDeliverer) {}

  getDefaultBodyTemplate(): string {
    return DEFAULT_PURCHASE_CONFIRMED_TEMPLATE
  }

  getDiscordBodyTemplate(): string {
    return DISCORD_PURCHASE_CONFIRMED_TEMPLATE
  }

  getAvailableVariables(): EventNotifierVariableDescriptor[] {
    return AVAILABLE_VARIABLES
  }

  getSamplePayloadInput(): PurchaseConfirmedEventInput {
    return {
      saleOrigin: "self_checkout",
      saleId: "sale_exemplo_001",
      paymentId: "pay_exemplo_001",
      buyerName: "Maria Silva",
      buyerEmail: "maria@corretora.com.br",
      buyerPhone: "(11) 99999-0000",
      planName: "Corretor Studio Pro",
      amountCents: 29700,
      paymentMethod: "PIX",
      provider: "ASAAS",
      confirmedAt: new Date("2026-11-27T18:00:00.000Z"),
    }
  }

  renderBodyTemplate(
    template: string,
    input: PurchaseConfirmedEventInput
  ): { ok: true; payload: unknown } | { ok: false; error: string } {
    const trimmed = template.trim()
    if (!trimmed) {
      return { ok: false, error: "O corpo da mensagem não pode ficar vazio" }
    }

    const variables = buildVariableMap(input)
    const interpolated = trimmed.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
      if (!(key in variables)) {
        return match
      }
      return escapeJsonStringContent(variables[key])
    })

    try {
      const parsed: unknown = JSON.parse(interpolated)
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { ok: false, error: "O corpo da mensagem deve ser um objeto JSON válido" }
      }
      return { ok: true, payload: parsed }
    } catch {
      return { ok: false, error: "O corpo da mensagem precisa gerar um JSON válido" }
    }
  }

  async deliverWebhook(args: {
    targetUrl: string
    payload: unknown
    signingSecret?: string | null
  }): Promise<EventNotifierHttpDeliveryResult> {
    if (!this.deliveryService) {
      throw new Error("Delivery service não configurado")
    }
    return this.deliveryService.deliver({
      targetUrl: args.targetUrl,
      preset: "generic",
      body: args.payload,
      signingSecret: args.signingSecret ?? null,
    })
  }
}
