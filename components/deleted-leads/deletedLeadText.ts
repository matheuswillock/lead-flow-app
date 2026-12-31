import { maskPhone } from "@/lib/masks"
import { formatSaoPauloDateTime } from "./deletedLeadRules"

/** Valores do lead em texto. Compartilhado pelo histórico e pelo card completo. */

export const EMPTY_TEXT = "—"

const MEETING_TYPE_LABELS: Readonly<Record<string, string>> = { online: "Online", call: "Ligação", whatsapp: "WhatsApp" }

export function meetingTypeLabel(type: string | null): string {
  return type ? (MEETING_TYPE_LABELS[type] ?? EMPTY_TEXT) : EMPTY_TEXT
}

const ORIGIN_LABELS: Readonly<Record<string, string>> = {
  manual: "Cadastro manual",
  csv_import: "Importação de planilha",
  public_form: "Formulário público",
  legacy_public_widget: "Formulário do site",
  studio_webhook: "Webhook",
  meta_webhook: "Meta Ads",
  whatsapp_manual: "WhatsApp",
  email_campaign: "Campanha de e-mail",
}

/** Origem do lead. No backoffice é texto livre, então valor fora da lista aparece como está. */
export function leadOriginLabel(origin: string): string {
  return ORIGIN_LABELS[origin] ?? origin
}

export function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`
}

/** Telefone brasileiro como no CRM. Número de outro formato aparece como foi gravado, sem cortar dígitos. */
export function formatLeadPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "")
  const national = digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits
  return national.length === 10 || national.length === 11 ? maskPhone(national) : phone
}

const DATE_ONLY_INSTANT = /T00:00:00(\.0+)?(Z|\+00:00)$/

/** Só o dia. Data gravada sem hora (meia-noite UTC) não volta um dia no horário de São Paulo. */
export function formatDay(iso: string): string {
  if (!DATE_ONLY_INSTANT.test(iso) && iso.includes("T")) return formatSaoPauloDateTime(iso).slice(0, 10)
  const [year, month, day] = iso.slice(0, 10).split("-")
  return `${day}/${month}/${year}`
}
