"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { toast } from "@/components/smoothui/toast"
import { useTeamContext } from "@/app/context/TeamContext"
import type { OutputResponse } from "@/lib/http/request-output"
import type { DirectoryUser, TeamDirectory, UserCreationOutcome } from "@/lib/teams/team-directory"
import type { DirectorySession, ITeamDirectoryService } from "../services/ITeamDirectoryService"
import { teamDirectoryService } from "../services/TeamDirectoryService"
import type { TeamDirectoryContextValue } from "./TeamDirectoryTypes"
import { useDirectoryData } from "./useDirectoryData"

const PAYMENT_POLL_MS = 10_000

function describeCreation(name: string, outcome: UserCreationOutcome, isMaster: boolean): string {
  if (outcome.status === "created") return `${name}: e-mail para criar a senha enviado.`
  return isMaster
    ? `Falta o pagamento para liberar o acesso de ${name}.`
    : `${name} aguarda o pagamento, que foi enviado ao master.`
}

/** O e-mail de acesso é conferido pelo time: usa um em que a pessoa está e que o gestor administra. */
function sharedTeamId(directory: TeamDirectory | null, user: DirectoryUser): string | null {
  const managedIds = directory?.teams.filter((team) => team.canManageUsers).map((team) => team.id) ?? []
  return user.memberships.find((membership) => managedIds.includes(membership.teamId))?.teamId ?? null
}

export function useTeamDirectoryState(
  service: ITeamDirectoryService = teamDirectoryService
): TeamDirectoryContextValue {
  const { supabaseId } = useParams<{ supabaseId: string }>()
  const router = useRouter()
  const { activeTeamId, refreshTeams } = useTeamContext()
  const session = useMemo<DirectorySession | null>(
    () => (supabaseId && activeTeamId ? { supabaseId, teamId: activeTeamId } : null),
    [supabaseId, activeTeamId]
  )
  const { directory, refresh, refreshQuietly, ...data } = useDirectoryData(session, service)
  const [isSaving, setIsSaving] = useState(false)
  const saveLock = useRef(false)
  const hasPayments = (directory?.payments.length ?? 0) > 0

  // O pagamento é confirmado fora desta tela: o item some de Pendências sem precisar recarregar.
  useEffect(() => {
    if (!hasPayments) return
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible" || saveLock.current) return
      void Promise.all([refreshQuietly(), refreshTeams()])
    }, PAYMENT_POLL_MS)
    return () => window.clearInterval(timer)
  }, [hasPayments, refreshQuietly, refreshTeams])

  /** Trava no primeiro clique, grava e recarrega a lista. Nulo quando já havia uma gravação em andamento. */
  const save = useCallback(
    async <T,>(
      request: (session: DirectorySession) => Promise<OutputResponse<T>>,
      options: { refreshes?: boolean } = {}
    ): Promise<OutputResponse<T> | null> => {
      if (!session || saveLock.current) return null
      saveLock.current = true
      setIsSaving(true)
      try {
        const response = await request(session)
        if (response.ok && options.refreshes !== false) await refresh()
        return response
      } finally {
        saveLock.current = false
        setIsSaving(false)
      }
    },
    [refresh, session]
  )

  const saveAndNotify = useCallback(
    async <T,>(
      request: (session: DirectorySession) => Promise<OutputResponse<T>>,
      describe?: (data: T) => string
    ): Promise<OutputResponse<T> | null> => {
      const response = await save(request)
      if (response?.ok) toast.success(describe?.(response.data) ?? response.message ?? "Alterações salvas.")
      else if (response) toast.error(response.message)
      return response
    },
    [save]
  )

  const isMaster = directory?.viewer.isMaster ?? false
  /** Só o master recebe o caminho do pagamento; se ele sair sem pagar, o item segue em Pendências. */
  const openCheckout = (path: string | null) => {
    if (path) router.push(path)
  }

  return {
    directory,
    ...data,
    isSaving,
    reload: () => void refresh(),
    createUser: async (person, access) => {
      const response = await save((current) => service.createUser(current, { person, access }))
      if (response?.ok) {
        toast.success(describeCreation(person.name.trim(), response.data, isMaster))
        openCheckout(response.data.checkoutPath)
      }
      return response
    },
    updateUser: async (userId, input) => {
      const response = await save((current) => service.updateUser(current, userId, input))
      if (response?.ok) toast.success(response.message ?? "Alterações salvas.")
      return response
    },
    removeUser: async (user) => {
      const response = await saveAndNotify((current) => service.removeUser(current, user.id))
      return response?.ok === true
    },
    resendAccess: async (user) => {
      const teamId = sharedTeamId(directory, user)
      if (!teamId) return false
      const response = await saveAndNotify(
        (current) => service.resendAccess({ ...current, teamId }, user.id),
        () => `Acesso reenviado para ${user.email}.`
      )
      return response?.ok === true
    },
    getAccessHistory: async (user) => {
      const teamId = sharedTeamId(directory, user)
      if (!session || !teamId) return { ok: false, status: 0, message: "Histórico indisponível para este usuário." }
      return service.getAccessHistory({ ...session, teamId }, user.id)
    },
    createTeam: async (input) => {
      // A permissão de criar é conferida no time enviado: usa um que a pessoa administra.
      const teamId = directory?.teams.find((team) => team.canEdit)?.id
      const response = await saveAndNotify(
        (current) => service.createTeam({ ...current, teamId: teamId ?? current.teamId }, input),
        (result) => {
          if (result.created) return `Time ${input.name} criado.`
          return isMaster
            ? `Falta o pagamento para liberar o time ${input.name}.`
            : `Time ${input.name} aguarda o pagamento do master.`
        }
      )
      if (!response?.ok) return false
      const { pendingActionId } = response.data
      if (isMaster && pendingActionId) openCheckout(`/addon-checkout/${pendingActionId}`)
      else await refreshTeams()
      return true
    },
    updateTeam: async (teamId, input) => {
      const response = await saveAndNotify((current) => service.updateTeam(current, teamId, input))
      if (response?.ok) await refreshTeams()
      return response?.ok === true
    },
    createLink: async (teamId) => {
      const response = await save((current) => service.createLink(current, teamId))
      if (response && !response.ok) toast.error(response.message)
      return response?.ok ? response.data : null
    },
    cancelLink: async (linkId) => {
      const response = await saveAndNotify((current) => service.cancelLink(current, linkId))
      return response?.ok === true
    },
    approveRequest: async (request, access) => {
      const response = await saveAndNotify(
        (current) => service.approveRequest(current, request.id, access),
        (outcome) => describeCreation(request.name, outcome, isMaster)
      )
      if (response?.ok) openCheckout(response.data.checkoutPath)
      return response?.ok === true
    },
    rejectRequest: async (requestId) => {
      const response = await saveAndNotify((current) => service.rejectRequest(current, requestId))
      return response?.ok === true
    },
    cancelPayment: async (paymentId) => {
      const response = await saveAndNotify((current) => service.cancelPayment(current, paymentId))
      return response?.ok === true
    },
  }
}
