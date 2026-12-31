import type { TeamLevel } from "@/lib/teams/team-access"
import type { DirectoryUser } from "@/lib/teams/team-directory"

export type MemberLevels = Record<string, TeamLevel>
/** Nulo: a pessoa foi desmarcada. */
export type MemberEdits = Record<string, TeamLevel | null>

/** Aplica as mudanças da tela sobre a lista atual: quem entrou no time enquanto ela estava aberta não é removido ao salvar. */
export function mergeMemberEdits(people: DirectoryUser[], teamId: string, edits: MemberEdits): MemberLevels {
  return Object.fromEntries(
    people.flatMap((person) => {
      const current = person.memberships.find((membership) => membership.teamId === teamId)?.role ?? null
      const level = person.id in edits ? edits[person.id] : current
      return level ? [[person.id, level]] : []
    })
  )
}

/** Guarda só o que a pessoa mudou em relação ao que estava na tela. */
export function recordMemberEdits(edits: MemberEdits, shown: MemberLevels, next: MemberLevels): MemberEdits {
  const changed = [...new Set([...Object.keys(shown), ...Object.keys(next)])].filter((id) => shown[id] !== next[id])
  return { ...edits, ...Object.fromEntries(changed.map((id) => [id, next[id] ?? null])) }
}
