"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "@/components/smoothui/toast"
import { backofficeDialerService } from "../services/BackofficeDialerService"
import type { IBackofficeDialerService } from "../services/IBackofficeDialerService"
import type {
  BackofficeDialerAccountSummary,
  BackofficeDialerContextValue,
  BackofficeDialerMatrixRow,
  BackofficeDialerOverview,
  BackofficeDialerTeamConfigRow,
} from "./BackofficeDialerTypes"

export function useBackofficeDialerHook(
  service: IBackofficeDialerService = backofficeDialerService,
): BackofficeDialerContextValue {
  const [isLoading, setIsLoading] = useState(true)
  const [isMutating, setIsMutating] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [overview, setOverview] = useState<BackofficeDialerOverview | null>(null)
  const [accounts, setAccounts] = useState<readonly BackofficeDialerAccountSummary[]>([])
  const [teams, setTeams] = useState<readonly BackofficeDialerTeamConfigRow[]>([])
  const [matrix, setMatrix] = useState<readonly BackofficeDialerMatrixRow[]>([])

  const refreshAll = useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const [ov, accs, tms, mtx] = await Promise.all([
        service.getOverview(),
        service.listAccounts(),
        service.listTeams(),
        service.getMatrix(),
      ])
      setOverview(ov)
      setAccounts(accs)
      setTeams(tms)
      setMatrix(mtx)
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : "Erro ao carregar painel backoffice da discadora."
      setErrorMessage(msg)
    } finally {
      setIsLoading(false)
    }
  }, [service])

  useEffect(() => {
    void refreshAll()
  }, [refreshAll])

  const toggleTeam = useCallback(
    async (teamId: string, isEnabled: boolean) => {
      setIsMutating(true)
      try {
        await service.toggleTeam(teamId, isEnabled)
        toast.success(isEnabled ? "Discadora ativada para o time." : "Discadora desativada para o time.")
        await refreshAll()
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Falha ao atualizar time.")
      } finally {
        setIsMutating(false)
      }
    },
    [service, refreshAll],
  )

  const syncAccountPool = useCallback(
    async (accountId: string) => {
      setIsMutating(true)
      try {
        await service.syncPool(accountId)
        toast.success("Pool de licenças sincronizado com sucesso.")
        await refreshAll()
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Falha ao sincronizar pool.")
      } finally {
        setIsMutating(false)
      }
    },
    [service, refreshAll],
  )

  return {
    isLoading,
    isMutating,
    errorMessage,
    overview,
    accounts,
    teams,
    matrix,
    refreshAll,
    toggleTeam,
    syncAccountPool,
  }
}
