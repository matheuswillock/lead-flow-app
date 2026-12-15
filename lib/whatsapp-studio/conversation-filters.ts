import { LeadStatus } from "@prisma/client"

/** Valor especial dos filtros de responsável/SDR/closer: conversas sem atribuição. */
export const UNASSIGNED_FILTER_VALUE = "none"

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LEAD_STATUS_VALUES: readonly string[] = Object.values(LeadStatus)

export interface ConversationListFilterValues {
  tagIds?: string[]
  leadStatuses?: string[]
  responsibleIds?: string[]
  sdrIds?: string[]
  closerIds?: string[]
}

export interface AssignmentFilter {
  profileIds: string[]
  includeUnassigned: boolean
}

/** Lê uma lista separada por vírgula (ex.: `?tagIds=a,b`), sem vazios nem duplicados. */
export function parseFilterList(raw: string | null | undefined): string[] {
  if (!raw) return []
  return [...new Set(raw.split(",").map((part) => part.trim()).filter(Boolean))]
}

/** Mensagem de erro do primeiro filtro inválido, ou null quando todos são válidos. */
export function findConversationFilterError(filters: ConversationListFilterValues): string | null {
  if ((filters.tagIds ?? []).some((id) => !UUID_PATTERN.test(id))) {
    return "Etiqueta inválida no filtro"
  }
  if ((filters.leadStatuses ?? []).some((status) => !LEAD_STATUS_VALUES.includes(status))) {
    return "Status de lead inválido no filtro"
  }
  const assignmentLists = [filters.responsibleIds, filters.sdrIds, filters.closerIds]
  for (const ids of assignmentLists) {
    const invalid = (ids ?? []).some(
      (id) => id !== UNASSIGNED_FILTER_VALUE && !UUID_PATTERN.test(id),
    )
    if (invalid) return "Responsável inválido no filtro"
  }
  return null
}

/**
 * Lista vazia ou ausente não filtra. `none` vira "sem atribuição" e combina por OR com os ids reais.
 */
export function normalizeAssignmentFilter(values: string[] | undefined): AssignmentFilter | null {
  if (!values || values.length === 0) return null
  return {
    profileIds: values.filter((value) => value !== UNASSIGNED_FILTER_VALUE),
    includeUnassigned: values.includes(UNASSIGNED_FILTER_VALUE),
  }
}
