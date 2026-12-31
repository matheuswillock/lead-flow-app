"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useParams } from "next/navigation"
import { toast } from "@/components/smoothui/toast"
import type { OutputResponse } from "@/lib/http/request-output"
import type { DirectorySession } from "../services/ITeamDirectoryService"
import type { ITeamSettingsService } from "../services/ITeamSettingsService"
import { teamSettingsService } from "../services/TeamSettingsService"

type TeamRequest<T> = (service: ITeamSettingsService, session: DirectorySession) => Promise<OutputResponse<T>>

/** Chama as APIs de ajuste de um time. `run` trava enquanto grava e avisa o resultado. */
export function useTeamActions(teamId: string, service: ITeamSettingsService = teamSettingsService) {
  const { supabaseId } = useParams<{ supabaseId: string }>()
  const session = useMemo<DirectorySession>(() => ({ supabaseId, teamId }), [supabaseId, teamId])
  const [isBusy, setIsBusy] = useState(false)
  const lock = useRef(false)

  const request = useCallback(<T,>(call: TeamRequest<T>) => call(service, session), [service, session])

  const run = useCallback(
    async <T,>(call: TeamRequest<T>, successMessage?: string): Promise<OutputResponse<T> | null> => {
      if (lock.current) return null
      lock.current = true
      setIsBusy(true)
      try {
        const response = await request(call)
        if (!response.ok) toast.error(response.message)
        else if (successMessage) toast.success(successMessage)
        return response
      } finally {
        lock.current = false
        setIsBusy(false)
      }
    },
    [request]
  )

  return { isBusy, request, run }
}

export type TeamResource<T> = { data: T | null; error: string | null; reload: () => Promise<void> }

/** Leitura de uma seção, com erro e nova tentativa. A resposta antiga nunca substitui a mais recente. */
export function useTeamResource<T>(teamId: string, call: TeamRequest<T>): TeamResource<T> {
  const { request } = useTeamActions(teamId)
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const latestRequest = useRef(0)

  const reload = useCallback(async () => {
    const requestId = ++latestRequest.current
    setError(null)
    const response = await request(call)
    if (latestRequest.current !== requestId) return
    if (response.ok) setData(response.data)
    else setError(response.message)
  }, [call, request])

  useEffect(() => {
    void reload()
    return () => {
      latestRequest.current += 1
    }
  }, [reload])

  return { data, error, reload }
}
