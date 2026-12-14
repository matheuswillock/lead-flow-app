"use client"

import { useCallback, useEffect, useState } from "react"
import { useTeamContext } from "@/app/context/TeamContext"
import { toast } from "@/components/smoothui/toast"
import { toastUserError } from "@/lib/ui/to-user-toast-message"
import type { IFeatureWaitlistService } from "../services/IFeatureWaitlistService"
import { featureWaitlistService } from "../services/FeatureWaitlistService"
import type {
  FeatureWaitlistContextValue,
  FeatureWaitlistStatusData,
} from "./FeatureWaitlistTypes"

interface UseFeatureWaitlistHookParams {
  featureSlug: string
  service?: IFeatureWaitlistService
}

export function useFeatureWaitlistHook({
  featureSlug,
  service = featureWaitlistService,
}: UseFeatureWaitlistHookParams): FeatureWaitlistContextValue {
  const { activeTeamId, activeRole, isTeamMaster } = useTeamContext()
  const canAccess = isTeamMaster || activeRole === "manager"

  const [status, setStatus] = useState<FeatureWaitlistStatusData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [contactPhone, setContactPhone] = useState("")
  const [notes, setNotes] = useState("")

  const loadStatus = useCallback(async () => {
    if (!activeTeamId || !featureSlug || !canAccess) {
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    setErrorMessage(null)
    try {
      const nextStatus = await service.getStatus(featureSlug, activeTeamId)
      setStatus(nextStatus)
      setContactPhone(nextStatus.entry?.contactPhone ?? nextStatus.requester.phone ?? "")
      setNotes(nextStatus.entry?.notes ?? "")
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Não foi possível carregar os dados da lista de espera"
      setErrorMessage(message)
    } finally {
      setIsLoading(false)
    }
  }, [activeTeamId, canAccess, featureSlug, service])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  const joinWaitlist = useCallback(async () => {
    if (!activeTeamId || !featureSlug || !canAccess) {
      return false
    }

    setIsSubmitting(true)
    try {
      const result = await service.join(
        {
          featureSlug,
          contactPhone: contactPhone.trim() || null,
          notes: notes.trim() || null,
        },
        activeTeamId
      )

      setStatus((prev) =>
        prev
          ? {
              ...prev,
              isJoined: true,
              entry: result.entry,
            }
          : prev
      )
      setContactPhone(result.entry.contactPhone ?? "")
      setNotes(result.entry.notes ?? "")

      toast.success(
        result.created
          ? "Inscrição na lista de espera confirmada!"
          : "Preferências da lista de espera atualizadas!",
        {
          description: result.created
            ? "Você receberá novidades em primeira mão quando a funcionalidade for liberada."
            : undefined,
        }
      )

      return true
    } catch (error) {
      toastUserError(error)
      return false
    } finally {
      setIsSubmitting(false)
    }
  }, [activeTeamId, canAccess, contactPhone, featureSlug, notes, service])

  return {
    featureSlug,
    status,
    isLoading,
    isSubmitting,
    errorMessage,
    canAccess,
    contactPhone,
    notes,
    setContactPhone,
    setNotes,
    joinWaitlist,
    refresh: loadStatus,
  }
}
