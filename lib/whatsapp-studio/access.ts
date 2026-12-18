import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"

export interface ConversationOwnership {
  sdrProfileId: string | null
  closerProfileId: string | null
  /** Responsável enxerga a conversa, mas não conta como dono para a regra de "sem dono". */
  responsibleProfileId?: string | null
}

export interface ConversationAssignmentInput {
  sdrProfileId?: string | null
  closerProfileId?: string | null
}

export function canManageWhatsAppConnection(
  access: Pick<TeamAccess, "isMaster" | "canManageTeamWhatsApp" | "teamMember">,
): boolean {
  if (access.isMaster) return true
  return access.teamMember.role === "manager" && access.canManageTeamWhatsApp === true
}

export function hasFullWhatsAppConversationVisibility(
  access: Pick<TeamAccess, "isMaster" | "teamMember">,
): boolean {
  if (access.isMaster) return true
  return access.teamMember.role === "manager" || access.teamMember.role === "backoffice"
}

export function isWhatsAppConversationUnowned(conversation: ConversationOwnership): boolean {
  return conversation.sdrProfileId === null && conversation.closerProfileId === null
}

export function canViewWhatsAppConversation(
  access: Pick<TeamAccess, "isMaster" | "profileId" | "teamMember">,
  conversation: ConversationOwnership,
): boolean {
  if (hasFullWhatsAppConversationVisibility(access)) return true
  if (isWhatsAppConversationUnowned(conversation)) return true
  return (
    conversation.sdrProfileId === access.profileId ||
    conversation.closerProfileId === access.profileId ||
    (conversation.responsibleProfileId ?? null) === access.profileId
  )
}

export function canAssignWhatsAppConversation(
  access: Pick<TeamAccess, "isMaster" | "profileId" | "teamMember">,
  conversation: ConversationOwnership,
  target: ConversationAssignmentInput,
): boolean {
  if (hasFullWhatsAppConversationVisibility(access)) return true
  if (access.teamMember.role !== "operator") return false
  if (!isWhatsAppConversationUnowned(conversation)) return false

  const sdrTarget = target.sdrProfileId ?? null
  const closerTarget = target.closerProfileId ?? null
  const assignsSelf = sdrTarget === access.profileId || closerTarget === access.profileId
  const assignsOther =
    (sdrTarget !== null && sdrTarget !== access.profileId) ||
    (closerTarget !== null && closerTarget !== access.profileId)

  return assignsSelf && !assignsOther
}

export function resolveOperatorSelfAssignTarget(
  access: Pick<TeamAccess, "profileId" | "teamMember">,
): ConversationAssignmentInput {
  // Só assume o papel da própria função; sem SDR nem CLOSER, não há papel a assumir.
  const functions = access.teamMember.functions ?? []
  if (functions.includes("SDR")) return { sdrProfileId: access.profileId }
  if (functions.includes("CLOSER")) return { closerProfileId: access.profileId }
  return {}
}
