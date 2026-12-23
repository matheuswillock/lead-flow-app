import * as XLSX from "xlsx"
import { escapeRadarExportFormulaCell } from "@/lib/radar/exportRadarProfiles"
import { getLeadStatusLabel } from "@/lib/lead-status"

export type LeadDeletionSnapshotRow = {
  leadId: string
  leadCode: string
  name: string
  phone: string | null
  email: string | null
  status: string
  sdrName: string | null
  closerName: string | null
  meetingDate: string | null
  meetingLink: string | null
  notes: string | null
  createdAt: string
  deletedByName: string
  deletedAt: string
  kind: "soft" | "purge"
}

const SHEET_NAME = "Leads excluídos"
const SAO_PAULO_TIME_ZONE = "America/Sao_Paulo"
/** Telefone que casa com este padrão segue como texto intacto; o resto é neutralizado. */
const PHONE_PATTERN = /^\+?[\d\s().-]+$/

/** O Excel recusa célula com mais de 32.767 caracteres; sem o corte, uma nota longa impediria o alerta. */
const MAX_CELL_LENGTH = 32_767
const TRUNCATION_MARK = " [texto cortado]"

const KIND_LABELS: Record<LeadDeletionSnapshotRow["kind"], string> = {
  soft: "Lixeira",
  purge: "Exclusão definitiva",
}

export const LEAD_DELETION_REPORT_HEADERS: readonly string[] = [
  "Código",
  "Nome",
  "Telefone",
  "E-mail",
  "SDR",
  "Closer",
  "Data da reunião",
  "Link da reunião",
  "Notas",
  "Status",
  "Criado em",
  "Excluído por",
  "Excluído em",
  "Tipo",
  "Lead ID",
]

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("pt-BR", {
  timeZone: SAO_PAULO_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

export function buildLeadDeletionReport(rows: LeadDeletionSnapshotRow[]): Buffer {
  const sheet = XLSX.utils.aoa_to_sheet([
    [...LEAD_DELETION_REPORT_HEADERS],
    ...rows.map(toReportCells),
  ])
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, SHEET_NAME)
  return XLSX.write(workbook, { bookType: "xlsx", type: "buffer" }) as Buffer
}

function toReportCells(row: LeadDeletionSnapshotRow): string[] {
  return [
    textCell(row.leadCode),
    textCell(row.name),
    phoneCell(row.phone),
    textCell(row.email),
    textCell(row.sdrName),
    textCell(row.closerName),
    dateTimeCell(row.meetingDate),
    textCell(row.meetingLink),
    textCell(row.notes),
    textCell(getLeadStatusLabel(row.status)),
    dateTimeCell(row.createdAt),
    textCell(row.deletedByName),
    dateTimeCell(row.deletedAt),
    textCell(KIND_LABELS[row.kind]),
    textCell(row.leadId),
  ]
}

function textCell(value: string | null): string {
  return truncateCell(escapeRadarExportFormulaCell(value ?? ""))
}

function truncateCell(value: string): string {
  if (value.length <= MAX_CELL_LENGTH) return value
  return value.slice(0, MAX_CELL_LENGTH - TRUNCATION_MARK.length) + TRUNCATION_MARK
}

function phoneCell(value: string | null): string {
  if (!value) return ""
  return PHONE_PATTERN.test(value) ? truncateCell(value) : textCell(value)
}

function dateTimeCell(value: string | null): string {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return textCell(value)
  return formatDateTimeBr(date)
}

function formatDateTimeBr(date: Date): string {
  const parts = new Map(DATE_TIME_FORMAT.formatToParts(date).map((part) => [part.type, part.value]))
  return `${parts.get("day")}/${parts.get("month")}/${parts.get("year")} ${parts.get("hour")}:${parts.get("minute")}`
}
