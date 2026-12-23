import type { DateRange } from "react-day-picker"
import type { TeamMcpGrantItem } from "../services/mcpIntegrationService"
import { memberRoleLabel } from "./mcpGrantsView"

export type MembersFilters = {
  /** Rótulo de função exibido na coluna (Manager, Backoffice, SDR, Closer, Operador) ou "todas". */
  role: string
  connectedAt: DateRange | undefined
  lastUsedAt: DateRange | undefined
}

export const ALL_ROLES = "todas"
export const PAGE_SIZE_OPTIONS = [10, 20, 50] as const

const endOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999)
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0)

function inRange(iso: string | null, range: DateRange | undefined): boolean {
  if (!range?.from) return true
  if (!iso) return false
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return false
  if (time < startOfDay(range.from).getTime()) return false
  if (range.to && time > endOfDay(range.to).getTime()) return false
  return true
}

/** Aplica os três filtros. Filtro de "último uso" exclui quem nunca usou. */
export function filterMemberGrants(grants: TeamMcpGrantItem[], filters: MembersFilters): TeamMcpGrantItem[] {
  return grants.filter((grant) => {
    if (filters.role !== ALL_ROLES && memberRoleLabel(grant) !== filters.role) return false
    if (!inRange(grant.createdAt, filters.connectedAt)) return false
    return inRange(grant.lastUsedAt, filters.lastUsedAt)
  })
}

export function pageCountOf(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize))
}

export function paginate<T>(rows: T[], pageIndex: number, pageSize: number): T[] {
  const start = pageIndex * pageSize
  return rows.slice(start, start + pageSize)
}

/**
 * Números de página para o paginador: sempre primeira e última, a página atual e vizinhas, com "…" nas lacunas.
 * `current` é base zero; o retorno é base um, com "…" onde há lacuna.
 */
export function pageNumbers(current: number, total: number): Array<number | "…"> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1)
  const page = current + 1
  const pages = new Set<number>([1, total, page - 1, page, page + 1])
  const sorted = [...pages].filter((value) => value >= 1 && value <= total).sort((a, b) => a - b)
  const result: Array<number | "…"> = []
  sorted.forEach((value, index) => {
    if (index > 0 && value - sorted[index - 1] > 1) result.push("…")
    result.push(value)
  })
  return result
}
