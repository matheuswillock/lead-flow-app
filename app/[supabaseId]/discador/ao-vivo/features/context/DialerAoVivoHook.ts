"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { DialerRadarRulesConfig } from "@/app/api/services/dialer/IDialerRadarEvaluatorService"
import { useTeamContext } from "@/app/context/TeamContext"
import { toast } from "@/components/smoothui/toast"
import { createSupabaseBrowser } from "@/lib/supabase/browser"
import { shouldSkipRealtimeSubscribe } from "@/lib/supabase/realtime-guard"
import { dialerAoVivoService } from "../services/DialerAoVivoService"
import type { IDialerAoVivoService } from "../services/IDialerAoVivoService"
import type {
  DialerAoVivoContextValue,
  DialerSgsLiveData,
  DialerSgsOverviewData,
  DialerSgsPeriodPreset,
  DialerSgsRadarData,
} from "./DialerAoVivoTypes"

function resolvePeriodRange(preset: DialerSgsPeriodPreset): { from: string; to: string } {
  const now = new Date()
  const saoPauloNow = new Date(
    now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }),
  )
  const diffMs = now.getTime() - saoPauloNow.getTime()

  const startLocal = new Date(saoPauloNow)
  startLocal.setHours(0, 0, 0, 0)
  if (preset === "7d") {
    startLocal.setDate(startLocal.getDate() - 6)
  } else if (preset === "30d") {
    startLocal.setDate(startLocal.getDate() - 29)
  }

  const from = new Date(startLocal.getTime() + diffMs)
  return {
    from: from.toISOString(),
    to: now.toISOString(),
  }
}

export function useDialerAoVivoHook(
  service: IDialerAoVivoService = dialerAoVivoService,
): DialerAoVivoContextValue {
  const { activeTeamId } = useTeamContext()
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isSavingRules, setIsSavingRules] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [periodPreset, setPeriodPreset] = useState<DialerSgsPeriodPreset>("today")
  const [overview, setOverview] = useState<DialerSgsOverviewData | null>(null)
  const [live, setLive] = useState<DialerSgsLiveData | null>(null)
  const [radar, setRadar] = useState<DialerSgsRadarData | null>(null)

  const periodRange = useMemo(() => resolvePeriodRange(periodPreset), [periodPreset])
  const inFlightRef = useRef(false)

  const refreshLive = useCallback(async () => {
    if (!activeTeamId) return
    try {
      const nextLive = await service.getLive(activeTeamId)
      setLive(nextLive)
    } catch (error) {
      console.error("[DialerAoVivoHook.refreshLive]", error)
    }
  }, [activeTeamId, service])

  const refreshAll = useCallback(async () => {
    if (!activeTeamId || inFlightRef.current) return
    inFlightRef.current = true
    setIsRefreshing(true)
    setErrorMessage(null)

    try {
      const [nextOverview, nextLive, nextRadar] = await Promise.all([
        service.getOverview(activeTeamId, periodRange),
        service.getLive(activeTeamId),
        service.getRadar(activeTeamId, periodRange),
      ])
      setOverview(nextOverview)
      setLive(nextLive)
      setRadar(nextRadar)
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Não foi possível carregar o monitoramento da discadora."
      setErrorMessage(message)
    } finally {
      inFlightRef.current = false
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }, [activeTeamId, periodRange, service])

  useEffect(() => {
    if (!activeTeamId) return
    setIsLoading(true)
    void refreshAll()
  }, [activeTeamId, refreshAll])

  const realtimeTopic = live?.realtimeTopic ?? null

  useEffect(() => {
    if (!activeTeamId || !realtimeTopic || shouldSkipRealtimeSubscribe()) return
    const supabase = createSupabaseBrowser()
    if (!supabase) return

    const channel = supabase
      .channel(realtimeTopic)
      .on("broadcast", { event: "dialer_event" }, () => {
        void refreshLive()
      })
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [activeTeamId, realtimeTopic, refreshLive])

  const saveRadarRules = useCallback(
    async (rules: DialerRadarRulesConfig): Promise<boolean> => {
      if (!activeTeamId) return false
      setIsSavingRules(true)
      try {
        await service.updateRadarRules(activeTeamId, rules)
        const updatedRadar = await service.getRadar(activeTeamId, periodRange)
        setRadar(updatedRadar)
        toast.success("Regras do Radar atualizadas.")
        return true
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Erro ao salvar regras do Radar."
        toast.error(message)
        return false
      } finally {
        setIsSavingRules(false)
      }
    },
    [activeTeamId, periodRange, service],
  )

  return {
    isLoading,
    isRefreshing,
    isSavingRules,
    errorMessage,
    periodPreset,
    overview,
    live,
    radar,
    setPeriodPreset,
    refreshAll,
    refreshLive,
    saveRadarRules,
  }
}
