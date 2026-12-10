"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { toUserToastMessage } from "@/lib/ui/to-user-toast-message"
import type { IBackofficeMonthlyPixOfferService } from "../services/IBackofficeMonthlyPixOfferService"
import type {
  IBackofficeMonthlyPixOfferContext,
  MonthlyPixOfferMasterItem,
} from "./BackofficeMonthlyPixOfferTypes"

export function useBackofficeMonthlyPixOfferHook(
  service: IBackofficeMonthlyPixOfferService,
): IBackofficeMonthlyPixOfferContext {
  const [masters, setMasters] = useState<MonthlyPixOfferMasterItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingProfileId, setUpdatingProfileId] = useState<string | null>(null)

  const inFlightRef = useRef(false)
  const lastSuccessKeyRef = useRef<string | null>(null)

  const fetchMasters = useCallback(async () => {
    if (inFlightRef.current) return

    inFlightRef.current = true
    setIsLoading(true)
    setError(null)
    try {
      const result = await service.list()
      setMasters(result.masters)
      lastSuccessKeyRef.current = "monthly-pix-offer-masters"
    } catch (fetchError) {
      setError(toUserToastMessage(fetchError))
    } finally {
      inFlightRef.current = false
      setIsLoading(false)
    }
  }, [service])

  useEffect(() => {
    if (lastSuccessKeyRef.current === "monthly-pix-offer-masters") return
    void fetchMasters()
  }, [fetchMasters])

  const toggleMaster = useCallback(
    async (profileId: string, enabled: boolean) => {
      if (updatingProfileId) return false
      setUpdatingProfileId(profileId)
      setError(null)
      try {
        const updated = await service.setEnabled(profileId, enabled)
        setMasters((current) =>
          current.map((item) => (item.profileId === profileId ? updated : item)),
        )
        return true
      } catch (updateError) {
        setError(toUserToastMessage(updateError))
        return false
      } finally {
        setUpdatingProfileId(null)
      }
    },
    [service, updatingProfileId],
  )

  return {
    masters,
    isLoading,
    error,
    updatingProfileId,
    fetchMasters,
    toggleMaster,
  }
}
