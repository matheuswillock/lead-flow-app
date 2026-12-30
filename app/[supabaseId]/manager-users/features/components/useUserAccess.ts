"use client"

import type { DirectoryUser } from "@/lib/teams/team-directory"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { formatElapsed } from "../utils/directoryFormat"
import { resolveSituation, type UserSituation } from "../utils/directoryUsers"

/** Situação e último acesso prontos para a tela. `null` carregando, `undefined` indisponível. */
export function useUserAccess(): (user: DirectoryUser) => {
  situation: UserSituation | null | undefined
  lastAccess: string | null | undefined
} {
  const { accessByUserId, accessState } = useTeamDirectory()
  return (user) => {
    const summary = accessByUserId.get(user.id)
    if (!summary) {
      const unknown = accessState === "loading" ? null : undefined
      return { situation: unknown, lastAccess: unknown }
    }
    return {
      situation: resolveSituation(summary),
      lastAccess: summary.lastSignInAt ? formatElapsed(summary.lastSignInAt, new Date()) : "Nunca acessou",
    }
  }
}
