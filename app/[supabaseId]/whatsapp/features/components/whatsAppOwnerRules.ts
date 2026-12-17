import type { TeamMemberOption } from "../context/WhatsAppStudioFilterTypes"
import type { AssignConversationPayload } from "../services/IWhatsAppStudioService"

export type WhatsAppOwnerRole = "responsible" | "sdr" | "closer"

export interface WhatsAppOwnerState {
  responsibleProfileId: string | null
}

/**
 * Monta o PATCH de atribuição enviando só o campo alterado.
 * Escolher um SDR preenche o Responsável somente quando ele está vazio:
 * um responsável já definido nunca é sobrescrito.
 */
export function resolveOwnerPatch(
  role: WhatsAppOwnerRole,
  value: string | null,
  current: WhatsAppOwnerState,
): AssignConversationPayload {
  if (role === "responsible") return { responsibleProfileId: value }
  if (role === "closer") return { closerProfileId: value }

  const patch: AssignConversationPayload = { sdrProfileId: value }
  if (value !== null && !current.responsibleProfileId) {
    patch.responsibleProfileId = value
  }
  return patch
}

export interface WhatsAppOwnerAccess {
  isMaster: boolean
  role: string
  profileId: string | null
  functions: string[]
}

/**
 * - full: pode escolher qualquer membro do papel.
 * - self: operador com a função do papel pode assumir a conversa sem dono, para si mesmo.
 * - none: só exibe o chip, sem edição.
 * Espelha `canAssignWhatsAppConversation` (lib/whatsapp-studio/access.ts).
 */
export type WhatsAppOwnerRoleAccess = "full" | "self" | "none"

export function resolveOwnerRoleAccess(
  role: WhatsAppOwnerRole,
  access: WhatsAppOwnerAccess,
  isConversationUnowned: boolean,
): WhatsAppOwnerRoleAccess {
  if (role === "responsible") {
    return access.isMaster || access.role === "manager" ? "full" : "none"
  }

  if (access.isMaster || access.role === "manager" || access.role === "backoffice") {
    return "full"
  }

  const requiredFunction = role === "sdr" ? "SDR" : "CLOSER"
  const isOperatorWithFunction = access.role === "operator" && access.functions.includes(requiredFunction)
  return isOperatorWithFunction && isConversationUnowned && access.profileId ? "self" : "none"
}

/** Opções do combobox conforme o acesso; `self` restringe a si mesmo. */
export function resolveOwnerOptions(
  role: WhatsAppOwnerRole,
  roleAccess: WhatsAppOwnerRoleAccess,
  members: TeamMemberOption[],
  selfProfileId: string | null,
): TeamMemberOption[] {
  if (roleAccess === "none") return []
  const eligible =
    role === "responsible"
      ? members
      : members.filter((member) => member.functions.includes(role === "sdr" ? "SDR" : "CLOSER"))
  if (roleAccess === "full") return eligible
  return eligible.filter((member) => member.profileId === selfProfileId)
}
