import type { WhatsAppConversation } from "./WhatsAppStudioTypes"

/** Valor de filtro para "sem atribuição" em responsável, SDR e closer. */
export const UNASSIGNED_FILTER_VALUE = "none"

export interface ConversationListFilters {
  tagIds: string[]
  leadStatuses: string[]
  responsibleIds: string[]
  sdrIds: string[]
  closerIds: string[]
}

export const EMPTY_CONVERSATION_LIST_FILTERS: ConversationListFilters = {
  tagIds: [],
  leadStatuses: [],
  responsibleIds: [],
  sdrIds: [],
  closerIds: [],
}

export interface ConversationListLeadTag {
  id: string
  name: string
  color: string
}

/** O DTO compartilhado já traz `responsible` e `lead.tags`. */
export type ConversationListItem = WhatsAppConversation

export interface LeadTagOption {
  id: string
  name: string
  color: string
  assignmentCount: number
}

export interface TeamMemberOption {
  profileId: string
  fullName: string | null
  email: string
  profileIconUrl: string | null
  role: string
  functions: string[]
}

/**
 * Paleta fixa de etiquetas. Cada cor passa 4,5:1 com o texto derivado
 * (`color-mix` com a cor do estágio), como em `.lead-status-badge`.
 */
export const TAG_COLOR_PALETTE = [
  "#c96060",
  "#c99530",
  "#8fb85a",
  "#3faa8a",
  "#5b86d4",
  "#9b7ec8",
  "#d47aa8",
  "#6b7280",
] as const
