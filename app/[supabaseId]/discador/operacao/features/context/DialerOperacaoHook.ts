"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type {
  DialerCampaign,
  DialerCreateCampaignInput,
  DialerMailingList,
  DialerQualification,
  DialerUpdateCampaignInput,
} from "@/lib/dialer-provider/contracts"
import { useTeamContext } from "@/app/context/TeamContext"
import { toast } from "@/components/smoothui/toast"
import { dialerOperacaoService } from "../services/DialerOperacaoService"
import type { IDialerOperacaoService } from "../services/IDialerOperacaoService"
import type {
  DialerOperacaoContextValue,
  DialerSgsAgentSummaryItem,
  DialerSgsCallsPage,
  DialerSgsLoginSnapshotItem,
  DialerSgsRecordingAccess,
} from "./DialerOperacaoTypes"

const DEFAULT_PAGE_SIZE = 20

export function useDialerOperacaoHook(
  service: IDialerOperacaoService = dialerOperacaoService,
): DialerOperacaoContextValue {
  const { activeTeamId } = useTeamContext()
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingCalls, setIsLoadingCalls] = useState(false)
  const [isMutatingCampaign, setIsMutatingCampaign] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [search, setSearchState] = useState("")
  const [page, setPage] = useState(1)
  const [calls, setCalls] = useState<DialerSgsCallsPage | null>(null)
  const [campaigns, setCampaigns] = useState<readonly DialerCampaign[]>([])
  const [lists, setLists] = useState<readonly DialerMailingList[]>([])
  const [qualifications, setQualifications] = useState<readonly DialerQualification[]>([])
  const [agents, setAgents] = useState<readonly DialerSgsAgentSummaryItem[]>([])
  const [loginSnapshots, setLoginSnapshots] = useState<readonly DialerSgsLoginSnapshotItem[]>([])
  const [activeRecordingCallId, setActiveRecordingCallId] = useState<string | null>(null)
  const [activeRecording, setActiveRecording] = useState<DialerSgsRecordingAccess | null>(null)
  const [loadingRecordingCallId, setLoadingRecordingCallId] = useState<string | null>(null)

  const loadedTeamRef = useRef<string | null>(null)

  const fetchCalls = useCallback(
    async (teamId: string, nextPage: number, nextSearch: string) => {
      setIsLoadingCalls(true)
      try {
        const result = await service.listCalls(teamId, {
          page: nextPage,
          pageSize: DEFAULT_PAGE_SIZE,
          search: nextSearch,
        })
        setCalls(result)
      } finally {
        setIsLoadingCalls(false)
      }
    },
    [service],
  )

  const refreshAll = useCallback(async () => {
    if (!activeTeamId) return
    setIsLoading(true)
    setErrorMessage(null)

    try {
      const [
        callsPage,
        teamCampaigns,
        teamLists,
        teamQualifications,
        teamAgents,
        teamLoginSnapshots,
      ] = await Promise.all([
        service.listCalls(activeTeamId, {
          page,
          pageSize: DEFAULT_PAGE_SIZE,
          search,
        }),
        service.listCampaigns(activeTeamId),
        service.listLists(activeTeamId).catch(() => []),
        service.listQualifications(activeTeamId).catch(() => []),
        service.listAgents(activeTeamId).catch(() => []),
        service.listLoginSnapshots(activeTeamId).catch(() => []),
      ])
      setCalls(callsPage)
      setCampaigns(teamCampaigns)
      setLists(teamLists)
      setQualifications(teamQualifications)
      setAgents(teamAgents)
      setLoginSnapshots(teamLoginSnapshots)
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Não foi possível carregar os dados operacionais da discadora."
      setErrorMessage(message)
    } finally {
      setIsLoading(false)
    }
  }, [activeTeamId, page, search, service])

  useEffect(() => {
    if (!activeTeamId) return
    if (loadedTeamRef.current !== activeTeamId) {
      loadedTeamRef.current = activeTeamId
      void refreshAll()
      return
    }
    void fetchCalls(activeTeamId, page, search).catch((error) => {
      const message =
        error instanceof Error ? error.message : "Erro ao atualizar listagem de ligações."
      toast.error(message)
    })
  }, [activeTeamId, page, search, refreshAll, fetchCalls])

  const setSearch = useCallback((value: string) => {
    setPage(1)
    setSearchState(value)
  }, [])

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
          error instanceof Error ? error.message : "Não foi possível reproduzir esta gravação."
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

  const createCampaign = useCallback(
    async (input: DialerCreateCampaignInput): Promise<boolean> => {
      if (!activeTeamId) return false
      setIsMutatingCampaign(true)
      try {
        await service.createCampaign(activeTeamId, input)
        const updated = await service.listCampaigns(activeTeamId)
        setCampaigns(updated)
        toast.success("Campanha criada com sucesso.")
        return true
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao criar campanha.")
        return false
      } finally {
        setIsMutatingCampaign(false)
      }
    },
    [activeTeamId, service],
  )

  const updateCampaign = useCallback(
    async (campaignId: number, input: DialerUpdateCampaignInput): Promise<boolean> => {
      if (!activeTeamId) return false
      setIsMutatingCampaign(true)
      try {
        await service.updateCampaign(activeTeamId, campaignId, input)
        const updated = await service.listCampaigns(activeTeamId)
        setCampaigns(updated)
        toast.success("Campanha atualizada com sucesso.")
        return true
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao atualizar campanha.")
        return false
      } finally {
        setIsMutatingCampaign(false)
      }
    },
    [activeTeamId, service],
  )

  return {
    isLoading,
    isLoadingCalls,
    isMutatingCampaign,
    errorMessage,
    search,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
    calls,
    campaigns,
    lists,
    qualifications,
    agents,
    loginSnapshots,
    activeRecordingCallId,
    activeRecording,
    loadingRecordingCallId,
    setSearch,
    setPage,
    refreshAll,
    loadRecording,
    clearRecording,
    createCampaign,
    updateCampaign,
  }
}
