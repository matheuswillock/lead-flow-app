"use client"

import { useCallback, useEffect, useState } from "react"
import type { CountryCode } from "libphonenumber-js/min"
import { useTeamContext } from "@/app/context/TeamContext"
import { toast } from "@/components/smoothui/toast"
import { createPhoneContact } from "@/lib/phone-contact"
import { toastUserError } from "@/lib/ui/to-user-toast-message"
import type { IFeatureWaitlistService } from "../services/IFeatureWaitlistService"
import { featureWaitlistService } from "../services/FeatureWaitlistService"
import type {
  FeatureWaitlistContextValue,
  FeatureWaitlistStatusData,
} from "./FeatureWaitlistTypes"

function resolveWaitlistPhoneState(rawPhone: string | null | undefined): {
  phone: string
  country: CountryCode
} {
  const trimmed = rawPhone?.trim() ?? ""
  if (!trimmed) {
    return { phone: "", country: "BR" }
  }

  const parsed = createPhoneContact(trimmed, trimmed.startsWith("+") ? undefined : "BR")
  if (parsed) {
    return { phone: parsed.phone, country: parsed.phoneCountry }
  }

  return { phone: trimmed, country: "BR" }
}

function serializeWaitlistPhone(phone: string, country: CountryCode): string | null {
  const trimmed = phone.trim()
  if (!trimmed) return null
  if (country !== "BR") {
    return createPhoneContact(trimmed, country)?.phoneE164 ?? trimmed
  }
  return trimmed
}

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
  const [contactPhoneCountry, setContactPhoneCountry] = useState<CountryCode>("BR")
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
      const phoneState = resolveWaitlistPhoneState(
        nextStatus.entry?.contactPhone ?? nextStatus.requester.phone
      )
      setContactPhone(phoneState.phone)
      setContactPhoneCountry(phoneState.country)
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
          contactPhone: serializeWaitlistPhone(contactPhone, contactPhoneCountry),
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
      const savedPhoneState = resolveWaitlistPhoneState(result.entry.contactPhone)
      setContactPhone(savedPhoneState.phone)
      setContactPhoneCountry(savedPhoneState.country)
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
  }, [activeTeamId, canAccess, contactPhone, contactPhoneCountry, featureSlug, notes, service])

  return {
    featureSlug,
    status,
    isLoading,
    isSubmitting,
    errorMessage,
    canAccess,
    contactPhone,
    contactPhoneCountry,
    notes,
    setContactPhone,
    setContactPhoneCountry,
    setNotes,
    joinWaitlist,
    refresh: loadStatus,
  }
}
