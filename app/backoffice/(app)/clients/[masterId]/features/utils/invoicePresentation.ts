import { formatIntimezone, parseDateKeyToUtc } from "@/lib/dates"
import type { BackofficeClientInvoice } from "../context/BackofficeClientDetailsTypes"

type StatusPresentation = { readonly label: string; readonly className: string }

const SUCCESS = "border-semantic-success-border bg-semantic-success-surface text-semantic-success"
const WARNING = "border-semantic-warning-border bg-semantic-warning-surface text-semantic-warning"
const DANGER = "border-semantic-danger-border bg-semantic-danger-surface text-semantic-danger"
const INFO = "border-semantic-info-border bg-semantic-info-surface text-semantic-info"
const NEUTRAL = "bg-muted text-muted-foreground"

export const INVOICE_STATUS_PRESENTATION: Record<BackofficeClientInvoice["status"], StatusPresentation> = {
  PAID: { label: "Paga", className: SUCCESS },
  PAID_EXTERNALLY: { label: "Pago externamente", className: SUCCESS },
  UPCOMING: { label: "A vencer", className: WARNING },
  OVERDUE: { label: "Vencida", className: DANGER },
  EXPIRED: { label: "Expirada", className: NEUTRAL },
  REFUSED: { label: "Recusada", className: DANGER },
  CANCELED: { label: "Cancelada", className: NEUTRAL },
  REFUNDED: { label: "Estornada", className: INFO },
  IN_REVIEW: { label: "Em revisão", className: INFO },
  WAIVED: { label: "Dispensada", className: NEUTRAL },
  UNKNOWN: { label: "Situação não informada", className: NEUTRAL },
}

export const INVOICE_SUMMARY_CLASSES = { paid: SUCCESS, upcoming: WARNING, overdue: DANGER, closed: NEUTRAL } as const

export const BILLING_TYPE_LABELS: Record<BackofficeClientInvoice["billingType"], string> = {
  PIX: "Pix",
  BOLETO: "Boleto",
  CREDIT_CARD: "Cartão de crédito",
  EXTERNAL: "Fora da plataforma",
  UNDEFINED: "Não definido",
}

/** `OUTRO_PSP` vira "Outro Psp": provedor novo aparece na tela sem precisar de cadastro aqui. */
export function formatProviderName(provider: string | null): string {
  if (!provider) return "—"
  return provider
    .toLowerCase()
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

const CHANNEL_LABELS: Record<string, string> = { email: "E-mail", whatsapp: "WhatsApp", sms: "SMS" }

export function formatChannelName(channel: string): string {
  return CHANNEL_LABELS[channel] ?? formatProviderName(channel)
}

const NOTIFICATION_STATUS_LABELS: Record<string, string> = {
  queued: "Na fila",
  scheduled: "Agendado",
  sent: "Enviado",
  delivered: "Entregue",
  delivery_delayed: "Entrega atrasada",
  opened: "Aberto",
  read: "Lido",
  clicked: "Clicado",
  bounced: "Devolvido",
  complained: "Marcado como spam",
  suppressed: "Bloqueado",
  failed: "Falhou",
}

export function formatNotificationStatus(status: string): string {
  return NOTIFICATION_STATUS_LABELS[status.toLowerCase()] ?? formatProviderName(status)
}

export function formatInvoiceCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value)
}

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/

export function formatInvoiceDate(value: string | null, tz: string): string {
  if (!value) return "—"
  return formatIntimezone(DATE_KEY.test(value) ? parseDateKeyToUtc(value, tz) : new Date(value), "dd/MM/yyyy", tz)
}

export function formatInvoiceDateTime(value: string, tz: string): string {
  return formatIntimezone(new Date(value), "dd/MM/yyyy 'às' HH:mm", tz)
}

/** Os ids têm `:`; codificar evita que virem separador na URL. */
export function invoiceHref(clientId: string, invoiceId: string): string {
  return `/backoffice/clients/${clientId}/invoices/${encodeURIComponent(invoiceId)}`
}
