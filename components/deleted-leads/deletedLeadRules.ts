/** Regras de exibição da lixeira de leads. Puras: sem rota, sem contexto do app e sem I/O. */

export type CountdownTone = "normal" | "soon" | "today" | "none"

/** A partir de 7 dias para expirar, a contagem ganha destaque. */
const SOON_THRESHOLD_DAYS = 7

export function countdownTone(days: number | null): CountdownTone {
  if (days === null) return "none"
  if (days <= 0) return "today"
  if (days <= SOON_THRESHOLD_DAYS) return "soon"
  return "normal"
}

export function countdownLabel(days: number | null): string {
  if (days === null) return "—"
  if (days <= 0) return "Expira hoje"
  return days === 1 ? "1 dia" : `${days} dias`
}

/** Prazo com verbo, para a lista do celular, onde "30 dias" sozinho não diz nada. */
export function countdownPhrase(days: number | null): string {
  if (days === null || days <= 0) return countdownLabel(days)
  return `Expira em ${countdownLabel(days)}`
}

/**
 * O painel lateral fica fechado enquanto um diálogo de restaurar ou excluir está aberto.
 * Os dois são overlays de bibliotecas Radix diferentes: abertos juntos, o Esc e o pointer-events do body se perdem.
 */
export function sidePanelIsOpen(hasSelection: boolean, dialogsOpen: readonly boolean[]): boolean {
  return hasSelection && !dialogsOpen.some(Boolean)
}

/** Origens automáticas ganham nome próprio quando não há autor humano. Nunca inventa um nome. */
export const AUDIT_SOURCE_LABELS: Readonly<Record<string, string>> = {
  app: "Usuário do app",
  mcp: "MCP",
  backoffice: "Backoffice",
  automation: "Automação",
  webhook: "Webhook",
  public_form: "Formulário público",
  import: "Importação",
  radar: "Radar",
  whatsapp: "WhatsApp",
  bot: "Bot",
  cron: "Rotina automática",
  script: "Script",
}

export const UNIDENTIFIED_AUTHOR_LABEL = "Autor não identificado"

/**
 * Quem aparece como autor de uma movimentação. Nome da pessoa quando existe; senão a origem
 * automática; senão "Autor não identificado" (inclusive para origem "app" sem usuário).
 */
export function auditActorLabel(actorName: string | null, source: string | null): string {
  const name = actorName?.trim()
  if (name) return name
  if (source && source !== "app" && AUDIT_SOURCE_LABELS[source]) return AUDIT_SOURCE_LABELS[source]
  return UNIDENTIFIED_AUTHOR_LABEL
}

const SAO_PAULO_TZ = "America/Sao_Paulo"

type DateParts = Partial<Record<"day" | "month" | "year" | "hour" | "minute", string>>

function saoPauloParts(iso: string): DateParts {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: SAO_PAULO_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso))
  return Object.fromEntries(parts.map((part) => [part.type, part.value])) as DateParts
}

/** dd/mm/aaaa hh:mm no horário de São Paulo. */
export function formatSaoPauloDateTime(iso: string): string {
  const parts = saoPauloParts(iso)
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`
}

/** hh:mm no horário de São Paulo. */
export function formatSaoPauloTime(iso: string): string {
  const parts = saoPauloParts(iso)
  return `${parts.hour}:${parts.minute}`
}

type AuditVerbs = { create: string; update: string; remove: string }

/** Frases por área da trilha. A área vem da tabela gravada pelo trigger; nunca o nome técnico. */
const AUDIT_AREA_VERBS: Readonly<Record<string, AuditVerbs>> = {
  schedule: { create: "Agendamento criado", update: "Agendamento alterado", remove: "Agendamento removido" },
  tag: { create: "Tag adicionada", update: "Tag alterada", remove: "Tag removida" },
  task: { create: "Tarefa criada", update: "Tarefa alterada", remove: "Tarefa removida" },
  activity: { create: "Atividade registrada", update: "Atividade alterada", remove: "Atividade removida" },
  transfer: { create: "Transferência registrada", update: "Transferência alterada", remove: "Transferência removida" },
  attachment: { create: "Anexo adicionado", update: "Anexo alterado", remove: "Anexo removido" },
  customField: { create: "Campo personalizado preenchido", update: "Campo personalizado alterado", remove: "Campo personalizado removido" },
  document: { create: "Documento solicitado", update: "Documento alterado", remove: "Documento removido" },
  contract: { create: "Contrato registrado", update: "Contrato alterado", remove: "Contrato removido" },
  portfolio: { create: "Carteira alterada", update: "Carteira alterada", remove: "Carteira alterada" },
}

const LEAD_EVENT_LABELS: Readonly<Record<string, string>> = {
  CREATE: "Lead criado",
  UPDATE: "Lead alterado",
  SOFT_DELETE: "Lead excluído",
  RESTORE: "Lead restaurado",
  MERGE: "Lead mesclado",
  PURGE: "Lead excluído definitivamente",
}

export const UNKNOWN_AUDIT_LABEL = "Movimentação"

/** O que aconteceu, em português, a partir do evento e da área da trilha. */
export function auditEventLabel(event: string | null, area: string | null): string {
  if (!event) return UNKNOWN_AUDIT_LABEL
  if (area === "lead") return LEAD_EVENT_LABELS[event] ?? UNKNOWN_AUDIT_LABEL
  const verbs = area ? AUDIT_AREA_VERBS[area] : undefined
  if (!verbs) return UNKNOWN_AUDIT_LABEL
  if (event === "CREATE") return verbs.create
  if (event === "RESTORE" || event === "UPDATE") return verbs.update
  return verbs.remove
}

/** Campos que a API nomeia sem expor o id (ex.: sdrProfileId vira "sdr"). */
const CHANGED_FIELD_LABELS: Readonly<Record<string, string>> = {
  sdr: "SDR alterado",
  closer: "Closer alterado",
  team: "Time alterado",
}

export function auditChangedFieldLabel(field: string): string | null {
  return CHANGED_FIELD_LABELS[field] ?? null
}
