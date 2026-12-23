import type { Tx } from "./leadDeletionGuardStore"

export type DeletionRecipient = { profileId: string; email: string }

/**
 * Master do time e gerentes ativos. Perfil removido (deletedAt) não recebe; o master aparece
 * também como membro gerente, por isso a lista passa pela deduplicação por perfil e por e-mail.
 */
export async function loadTeamDeletionRecipients(tx: Tx, teamId: string): Promise<DeletionRecipient[]> {
  const team = await tx.team.findFirst({
    where: { id: teamId, deletedAt: null },
    select: { masterId: true },
  })
  if (!team) return []

  const [master, managers] = await Promise.all([
    tx.profile.findFirst({
      where: { id: team.masterId, deletedAt: null },
      select: { id: true, email: true },
    }),
    tx.teamMember.findMany({
      where: { teamId, role: "manager", profile: { deletedAt: null } },
      select: { profile: { select: { id: true, email: true } } },
    }),
  ])

  const candidates: DeletionRecipient[] = managers.map((member) => ({
    profileId: member.profile.id,
    email: member.profile.email,
  }))
  if (master) candidates.unshift({ profileId: master.id, email: master.email })
  return uniqueRecipients(candidates)
}

/** Um destinatário por perfil e um por e-mail (comparação em minúsculas). */
export function uniqueRecipients(candidates: DeletionRecipient[]): DeletionRecipient[] {
  const profileIds = new Set<string>()
  const emails = new Set<string>()
  const unique: DeletionRecipient[] = []

  for (const candidate of candidates) {
    const emailKey = candidate.email.trim().toLowerCase()
    if (profileIds.has(candidate.profileId) || emails.has(emailKey)) continue
    profileIds.add(candidate.profileId)
    emails.add(emailKey)
    unique.push(candidate)
  }
  return unique
}
