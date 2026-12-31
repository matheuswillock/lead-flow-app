import type { ReactNode } from "react"
import {
  ArrowRight,
  ArrowRightLeft,
  Bot,
  Calculator,
  Calendar,
  ClipboardList,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  PhoneMissed,
  Users,
  type LucideIcon,
} from "lucide-react"
import type { LeadActivityResponseDTO } from "@/app/api/v1/leads/DTO/leadResponseDTO"
import { Badge } from "@/components/reui/badge"
import { outcomeLabel } from "@/lib/lead-activities/contactOutcomes"

export type ActivityLink = { label: string; href: string; isExternal?: boolean }

/** O que um tipo pode informar. Posição, fonte e espaçamento são do `ActivityCard`. */
export type ActivityParts = {
  title?: string | null
  description?: string | null
  content?: ReactNode[]
  links?: ActivityLink[]
}

type DescribeContext = { supabaseId: string }

type ActivityKind = {
  label: string
  icon: LucideIcon
  /** Opção do filtro do feed em que o tipo aparece; sem ela, só em "Todas". */
  filter?: ActivityFilter
  describe: (activity: LeadActivityResponseDTO, context: DescribeContext) => ActivityParts
}

export type ActivityFilter = "note" | "quote" | "call" | "whatsapp" | "email" | "status_change" | "task" | "studio_bot"

type Payload = Record<string, unknown>

function payloadOf(activity: LeadActivityResponseDTO): Payload {
  const { payload } = activity
  return payload && typeof payload === "object" && !Array.isArray(payload) ? (payload as Payload) : {}
}

function textOf(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null
}

function counted(value: unknown, one: string, many: string): string | null {
  return typeof value === "number" && value > 0 ? `${value} ${value === 1 ? one : many}` : null
}

function present<T>(items: Array<T | null | undefined | false>): T[] {
  return items.filter((item): item is T => Boolean(item))
}

// As variantes claras do Badge não chegam a 4,5:1 sobre o próprio fundo (a "destructive-light" usa texto branco).
const READABLE_ON_TINT = "text-foreground dark:text-foreground"

function describeText({ body }: LeadActivityResponseDTO): ActivityParts {
  return { description: body }
}

function describeContact(activity: LeadActivityResponseDTO): ActivityParts {
  return {
    title: outcomeLabel(activity.type, activity.outcome),
    description: activity.body,
    content: present([activity.duration != null && `Duração: ${activity.duration} min`]),
  }
}

function describeWhatsApp(activity: LeadActivityResponseDTO, { supabaseId }: DescribeContext): ActivityParts {
  const payload = payloadOf(activity)
  const preview = textOf(payload.preview)
  const conversationId = textOf(payload.conversationId)
  const parts = preview ? { title: activity.body, description: preview } : describeContact(activity)
  if (!conversationId || !supabaseId) return parts
  const href = `/${supabaseId}/whatsapp?conversationId=${encodeURIComponent(conversationId)}`
  return { ...parts, links: [{ label: "Abrir conversa", href }] }
}

function describeEmail(activity: LeadActivityResponseDTO): ActivityParts {
  const payload = payloadOf(activity)
  const contact = describeContact(activity)
  const campaign = textOf(payload.campaignName) ?? (payload.campaignId ? "Campanha de e-mail" : null)
  return {
    ...contact,
    title: textOf(payload.subject) ?? contact.title,
    content: present([campaign && `Campanha: ${campaign}`, ...(contact.content ?? [])]),
  }
}

function describeStatusChange(activity: LeadActivityResponseDTO): ActivityParts {
  const payload = payloadOf(activity)
  const from = textOf(payload.fromLabel) ?? textOf(payload.from)
  const to = textOf(payload.toLabel) ?? textOf(payload.to)
  return {
    title: "Status alterado",
    description: activity.body,
    content: present([
      (from || to) && (
        <span className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{from ?? "—"}</Badge>
          <ArrowRight className="size-3.5" aria-label="para" />
          <Badge variant="primary-light" className={READABLE_ON_TINT}>{to ?? "—"}</Badge>
        </span>
      ),
    ]),
  }
}

function assigneesOf(payload: Payload): string | null {
  const mentions = Array.isArray(payload.assigneeMentions) ? payload.assigneeMentions : []
  const names = present(mentions.map((mention: { label?: unknown } | null) => textOf(mention?.label)))
  return names.map((name) => (name.startsWith("@") ? name : `@${name}`)).join(", ") || null
}

function describeTask(activity: LeadActivityResponseDTO): ActivityParts {
  const payload = payloadOf(activity)
  const assignees = assigneesOf(payload)
  const statusText = payload.status === "DONE" ? "Tarefa concluída" : "Status da tarefa atualizado"
  const assignedText = assignees ? `Atribuída para ${assignees}` : "Nova tarefa atribuída"
  return {
    title: textOf(payload.title) ?? "Tarefa sem título",
    description: activity.body,
    content: present([
      payload.kind === "task_status_update" ? statusText : assignedText,
      payload.isUrgent === true && <Badge variant="destructive-light" className={READABLE_ON_TINT}>Urgente</Badge>,
    ]),
  }
}

const QUOTE_ACTIONS: Record<string, string> = {
  shared: "Cotação enviada ao cliente",
  created: "Cotação criada",
}

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

function describeQuote(activity: LeadActivityResponseDTO): ActivityParts {
  const payload = payloadOf(activity)
  const action = QUOTE_ACTIONS[String(payload.action)] ?? "Cotação vinculada ao lead"
  const token = textOf(payload.shareToken)
  return {
    title: present([action, textOf(payload.quoteName)]).join(": "),
    content: present([
      counted(payload.vidas, "vida", "vidas"),
      textOf(payload.uf),
      counted(payload.selecionados, "plano escolhido", "planos escolhidos"),
      typeof payload.minPrice === "number" && `A partir de ${formatBrl(payload.minPrice)}`,
    ]),
    links: token ? [{ label: "Ver cotação do cliente", href: `/cotacao/${token}`, isExternal: true }] : [],
  }
}

const PARTICIPANTS_HEADING = "\nParticipantes:"

function describeSchedule(activity: LeadActivityResponseDTO): ActivityParts {
  const payload = payloadOf(activity)
  const participants = present((Array.isArray(payload.participants) ? payload.participants : []).map(textOf))
  return {
    title: textOf(payload.meetingTitle),
    // Com os participantes no conteúdo, a lista repetida no texto sai.
    description: participants.length > 0 ? activity.body?.split(PARTICIPANTS_HEADING)[0] : activity.body,
    content: participants,
  }
}

const NOTE: ActivityKind = { label: "Comentário", icon: MessageSquare, filter: "note", describe: describeText }

/**
 * Registro único de tipos: ícone, nome, filtro e dados. Para criar uma atividade nova, acrescente
 * uma linha aqui. O teste do `ActivityCard` falha se um tipo do banco ficar de fora.
 */
export const ACTIVITY_KINDS: Record<string, ActivityKind> = {
  note: NOTE,
  quote: { label: "Cotação", icon: Calculator, filter: "quote", describe: describeQuote },
  schedule: { label: "Agendamento", icon: Calendar, filter: "note", describe: describeSchedule },
  call: { label: "Ligação", icon: Phone, filter: "call", describe: describeContact },
  missed: { label: "Contato sem resposta", icon: PhoneMissed, filter: "call", describe: describeContact },
  whatsapp: { label: "WhatsApp", icon: MessageCircle, filter: "whatsapp", describe: describeWhatsApp },
  email: { label: "E-mail", icon: Mail, filter: "email", describe: describeEmail },
  meeting: { label: "Reunião", icon: Users, describe: describeContact },
  visit: { label: "Visita", icon: MapPin, describe: describeContact },
  status_change: { label: "Status", icon: ArrowRightLeft, filter: "status_change", describe: describeStatusChange },
  task: { label: "Tarefa", icon: ClipboardList, filter: "task", describe: describeTask },
  studio_bot: { label: "Studio Bot", icon: Bot, filter: "studio_bot", describe: describeText },
}

function isSchedule(activity: LeadActivityResponseDTO): boolean {
  return payloadOf(activity).kind === "schedule" || /^(Agendamento|Reagendamento)/.test(activity.body ?? "")
}

export function resolveActivityKind(activity: LeadActivityResponseDTO): ActivityKind {
  if (activity.type === "note") {
    if (payloadOf(activity).kind === "plan_quote") return ACTIVITY_KINDS.quote
    if (isSchedule(activity)) return ACTIVITY_KINDS.schedule
  }
  return ACTIVITY_KINDS[activity.type] ?? NOTE
}
