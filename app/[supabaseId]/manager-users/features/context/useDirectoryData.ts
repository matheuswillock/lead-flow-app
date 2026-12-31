"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { DirectoryAccessSummary, TeamDirectory } from "@/lib/teams/team-directory"
import type { DirectorySession, ITeamDirectoryService } from "../services/ITeamDirectoryService"
import type { AccessSummaryState } from "./TeamDirectoryTypes"

/** Leitura da tela: a lista primeiro, o último acesso de cada pessoa em seguida. */
export function useDirectoryData(session: DirectorySession | null, service: ITeamDirectoryService) {
  const [directory, setDirectory] = useState<TeamDirectory | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [accessState, setAccessState] = useState<AccessSummaryState>("loading")
  const [accessSummaries, setAccessSummaries] = useState<DirectoryAccessSummary[]>([])
  const latestRequest = useRef(0)
  const requestedKey = useRef<string | null>(null)
  const key = session ? `${session.supabaseId}|${session.teamId}` : null

  const load = useCallback(
    async (target: DirectorySession) => {
      const requestId = ++latestRequest.current
      const isCurrent = () => latestRequest.current === requestId
      setLoadError(null)
      const loadAccess = async () => {
        const summary = await service.getAccessSummary(target)
        if (!isCurrent()) return
        if (summary.ok) setAccessSummaries(summary.data)
        setAccessState(summary.ok ? "ready" : "failed")
      }
      const loadList = async () => {
        const response = await service.getDirectory(target)
        if (!isCurrent()) return
        if (response.ok) setDirectory(response.data)
        else setLoadError(response.message)
      }
      await Promise.all([loadList(), loadAccess()])
    },
    [service]
  )

  useEffect(() => {
    if (!session || !key || requestedKey.current === key) return
    requestedKey.current = key
    setDirectory(null)
    setAccessState("loading")
    void load(session)
  }, [key, load, session])

  const refresh = useCallback(async () => {
    if (session) await load(session)
  }, [load, session])

  const accessByUserId = useMemo(
    () => new Map(accessSummaries.map((summary) => [summary.profileId, summary])),
    [accessSummaries]
  )
  return { directory, loadError, accessState, accessByUserId, refresh }
}
