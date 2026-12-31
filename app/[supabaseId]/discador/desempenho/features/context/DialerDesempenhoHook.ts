"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useTeamContext } from "@/app/context/TeamContext"
import { toast } from "@/components/smoothui/toast"
import type { DialerSgsPeriodPreset } from "../../../ao-vivo/features/context/DialerAoVivoTypes"
import type { DialerSgsRecordingAccess } from "../../../operacao/features/context/DialerOperacaoTypes"
import { dialerDesempenhoService } from "../services/DialerDesempenhoService"
import type { IDialerDesempenhoService } from "../services/IDialerDesempenhoService"
import type {
  DialerAgentCallRow,
  DialerDesempenhoContextValue,
  DialerExecutiveData,
  DialerRankingRow,
} from "./DialerDesempenhoTypes"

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

  return {
    from: new Date(startLocal.getTime() + diffMs).toISOString(),
    to: now.toISOString(),
  }
}

export function useDialerDesempenhoHook(
  service: IDialerDesempenhoService = dialerDesempenhoService,
): DialerDesempenhoContextValue {
  const { activeTeamId } = useTeamContext()
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [periodPreset, setPeriodPreset] = useState<DialerSgsPeriodPreset>("7d")
  const [ranking, setRanking] = useState<readonly DialerRankingRow[]>([])
  const [executive, setExecutive] = useState<DialerExecutiveData | null>(null)
  const [meetings, setMeetings] = useState<readonly DialerAgentCallRow[]>([])
  const [monitoring, setMonitoring] = useState<readonly DialerAgentCallRow[]>([])
  const [activeRecordingCallId, setActiveRecordingCallId] = useState<string | null>(null)
  const [activeRecording, setActiveRecording] = useState<DialerSgsRecordingAccess | null>(null)
  const [loadingRecordingCallId, setLoadingRecordingCallId] = useState<string | null>(null)

  const periodRange = useMemo(() => resolvePeriodRange(periodPreset), [periodPreset])
  const inFlightRef = useRef(false)

  const refreshAll = useCallback(async () => {
    if (!activeTeamId || inFlightRef.current) return
    inFlightRef.current = true
    setIsLoading(true)
    setErrorMessage(null)

    try {
      const [nextRanking, nextExec, nextMeetings, nextMonitoring] = await Promise.all([
        service.getRanking(activeTeamId, periodRange),
        service.getExecutive(activeTeamId, periodRange),
        service.getMeetings(activeTeamId, periodRange),
        service.getMonitoring(activeTeamId, periodRange),
      ])
      setRanking(nextRanking)
      setExecutive(nextExec)
      setMeetings(nextMeetings)
      setMonitoring(nextMonitoring)
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Não foi possível carregar os relatórios da discadora."
      setErrorMessage(message)
    } finally {
      inFlightRef.current = false
      setIsLoading(false)
    }
  }, [activeTeamId, periodRange, service])

  useEffect(() => {
    if (!activeTeamId) return
    void refreshAll()
  }, [activeTeamId, refreshAll])

  const loadRecording = useCallback(
    async (callLogId: string) => {
      if (!activeTeamId) return
      setLoadingRecordingCallId(callLogId)
      try {
        const recording = await service.getRecordingAccess(activeTeamId, callLogId)
        setActiveRecordingCallId(callLogId)
        setActiveRecording(recording)
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Erro ao reproduzir gravação."
        toast.error(message)
      } finally {
        setLoadingRecordingCallId(null)
      }
    },
    [activeTeamId, service],
  )

  const clearRecording = useCallback(() => {
    setActiveRecordingCallId(null)
    setActiveRecording(null)
  }, [])

  return {
    isLoading,
    errorMessage,
    periodPreset,
    ranking,
    executive,
    meetings,
    monitoring,
    activeRecordingCallId,
    activeRecording,
    loadingRecordingCallId,
    setPeriodPreset,
    refreshAll,
    loadRecording,
    clearRecording,
  }
}
