import { auditChangedFieldLabel, auditEventLabel, formatSaoPauloDateTime } from "./deletedLeadRules"
import { EMPTY_TEXT, formatBrl, formatDay, leadOriginLabel, meetingTypeLabel } from "./deletedLeadText"
import type { DeletedLeadAuditEntry, DeletedLeadAuditReference } from "./deletedLeadTypes"

const ACTIVITY_LABELS: Readonly<Record<string, string>> = {
  note: "Comentário",
  schedule: "Agendamento",
  call: "Ligação",
  whatsapp: "WhatsApp",
  email: "E-mail",
  status_change: "Mudança de status",
  task: "Tarefa",
  studio_bot: "Studio Bot",
  meeting: "Reunião",
  visit: "Visita",
  missed: "Contato sem resposta",
}

/** Título da movimentação. Atividade do CRM usa o próprio tipo; o resto vem do evento e da área. */
export function historyTitle(entry: DeletedLeadAuditEntry): string {
  const activity = entry.activityType ? ACTIVITY_LABELS[entry.activityType] : undefined
  return activity ?? auditEventLabel(entry.event, entry.area)
}

type FieldValue = string | number | boolean
type FieldText = { label: string; format?: (value: FieldValue) => string }

const money = (value: FieldValue) => (Number.isFinite(Number(value)) ? formatBrl(Number(value)) : EMPTY_TEXT)
const day = (value: FieldValue) => formatDay(String(value))
const minutes = (value: FieldValue) => `${value} min`
const REQUEST_STATUS: Readonly<Record<string, string>> = { pending: "Pendente", partially_filled: "Enviado em parte", completed: "Concluído" }

/** Campos do próprio lead. Campo fora das listas não aparece: não mostramos chave técnica. */
const LEAD_FIELDS: Readonly<Record<string, FieldText>> = {
  name: { label: "Nome" },
  phone: { label: "Telefone" },
  email: { label: "E-mail" },
  status: { label: "Status" },
  cnpj: { label: "CNPJ" },
  cpfCnpj: { label: "CPF ou CNPJ" },
  razaoSocial: { label: "Razão social" },
  age: { label: "Idades" },
  currentHealthPlan: { label: "Plano atual" },
  currentValue: { label: "Valor atual", format: money },
  referenceHospital: { label: "Hospital de referência" },
  currentTreatment: { label: "Tratamento em andamento" },
  notes: { label: "Observações" },
  originChannel: { label: "Origem do lead", format: (value) => leadOriginLabel(String(value)) },
  meetingDate: { label: "Data da reunião" },
  meetingTitle: { label: "Título da reunião" },
  meetingNotes: { label: "Observações da reunião" },
  meetingLink: { label: "Link da reunião" },
  meetingType: { label: "Tipo da reunião", format: (value) => meetingTypeLabel(String(value)) },
  meeting_duration_minutes: { label: "Duração da reunião", format: minutes },
  meetingHeald: { label: "Reunião realizada", format: (value) => (value === "yes" ? "Sim" : "Não") },
  meetingPresenceConfirmed: { label: "Presença confirmada" },
  followUpAt: { label: "Retorno em" },
  followUpNotes: { label: "Observações do retorno" },
  lossReason: { label: "Motivo da perda" },
  lossReasonDetails: { label: "Detalhes da perda" },
  ticket: { label: "Valor vendido", format: money },
  contractDueDate: { label: "Vigência do contrato", format: day },
  soldPlan: { label: "Plano vendido" },
}

const AREA_FIELDS: Readonly<Record<string, Readonly<Record<string, FieldText>>>> = {
  schedule: {
    date: { label: "Data e hora" },
    meetingTitle: { label: "Título" },
    meetingType: { label: "Tipo", format: (value) => meetingTypeLabel(String(value)) },
    meetingLink: { label: "Link" },
    meeting_duration_minutes: { label: "Duração", format: minutes },
    extraGuests: { label: "Convidados" },
    notes: { label: "Observações" },
    noShowCount: { label: "Faltas" },
    isCanceled: { label: "Cancelado" },
    cancelReason: { label: "Motivo do cancelamento" },
  },
  task: {
    title: { label: "Tarefa" },
    body: { label: "Descrição" },
    isUrgent: { label: "Urgente" },
    startAt: { label: "Início" },
    endAt: { label: "Fim" },
  },
  activity: { body: { label: "Texto" } },
  attachment: { fileName: { label: "Arquivo" } },
  customField: { value: { label: "Valor" } },
  document: {
    name: { label: "Documento" },
    message: { label: "Mensagem" },
    status: { label: "Situação", format: (value) => REQUEST_STATUS[String(value)] ?? EMPTY_TEXT },
    uploadedAt: { label: "Recebido em" },
  },
  contract: {
    amount: { label: "Valor", format: money },
    operadora: { label: "Operadora" },
    productName: { label: "Plano" },
    startDateAt: { label: "Início da vigência", format: day },
    finalizedDateAt: { label: "Fechado em", format: day },
    notes: { label: "Observações" },
  },
}

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
const REFERENCE_LABELS: Readonly<Record<DeletedLeadAuditReference["field"], string>> = {
  sdr: "SDR",
  closer: "Closer",
  team: "Time",
  tag: "Tag",
}

function formatField(
  key: string,
  field: FieldText,
  value: FieldValue | null | undefined,
  statusLabel: (status: string) => string,
): string {
  if (value === null || value === undefined || value === "") return EMPTY_TEXT
  if (field.format) return field.format(value)
  if (key === "status") return statusLabel(String(value))
  if (typeof value === "boolean") return value ? "Sim" : "Não"
  if (typeof value === "string" && ISO_DATE_TIME.test(value)) return formatSaoPauloDateTime(value)
  return String(value)
}

function referenceLine(reference: DeletedLeadAuditReference): string {
  const label = REFERENCE_LABELS[reference.field]
  if (reference.field === "tag" || !reference.before) return `${label}: ${reference.after ?? reference.before}`
  return `${label}: ${reference.before} → ${reference.after ?? EMPTY_TEXT}`
}

/** Valor que não diz nada na criação: vazio, zero ou "não". */
function isInitialNoise(value: unknown): boolean {
  return value === null || value === undefined || value === "" || value === 0 || value === false
}

/** Linhas de uma movimentação: texto da atividade, pessoas e tags pelo nome, e campos com antes e depois. */
export function historyLines(entry: DeletedLeadAuditEntry, statusLabel: (status: string) => string): string[] {
  const creation = entry.event === "CREATE"
  const lines = entry.detail ? [entry.detail] : []

  // Na criação o time é sempre o do lead: não é uma mudança.
  const references = entry.references.filter((reference) => !(creation && reference.field === "team"))
  lines.push(...references.map(referenceLine))

  const named = new Set<string>(entry.references.map((reference) => reference.field))
  if (!creation) {
    for (const field of entry.changedFields) {
      const label = named.has(field) ? null : auditChangedFieldLabel(field)
      if (label) lines.push(label)
    }
  }

  const fields = AREA_FIELDS[entry.area ?? ""] ?? (entry.area === null || entry.area === "lead" ? LEAD_FIELDS : {})
  for (const [key, field] of Object.entries(fields)) {
    if (!entry.changedFields.includes(key)) continue
    const before = entry.before?.[key]
    const after = entry.after?.[key]
    if (creation) {
      if (!isInitialNoise(after)) lines.push(`${field.label}: ${formatField(key, field, after, statusLabel)}`)
    } else if (entry.after === null) {
      if (!isInitialNoise(before)) lines.push(`${field.label}: ${formatField(key, field, before, statusLabel)}`)
    } else {
      lines.push(`${field.label}: ${formatField(key, field, before, statusLabel)} → ${formatField(key, field, after, statusLabel)}`)
    }
  }
  return lines
}
