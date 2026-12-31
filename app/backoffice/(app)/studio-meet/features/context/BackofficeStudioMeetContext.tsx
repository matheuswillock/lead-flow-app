"use client"

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { toast } from "@/components/smoothui/toast"
import { toastUserError } from "@/lib/ui/to-user-toast-message"
import {
  fetchBackofficeStudioMeetConfig,
  fetchBackofficeStudioMeetMonitoring,
  saveBackofficeStudioMeetConfig,
  type BackofficeStudioMeetConfigDto,
  type BackofficeStudioMeetMonitoringDto,
} from "../services/BackofficeStudioMeetService"

interface BackofficeStudioMeetContextValue {
  config: BackofficeStudioMeetConfigDto | null
  monitoring: BackofficeStudioMeetMonitoringDto | null
  isLoading: boolean
  isSaving: boolean
  errorMessage: string | null
  reload: () => Promise<void>
  saveConfig: (input: {
    livekitUrl: string
    apiKey: string
    apiSecret?: string
    recordingChunkDurationMinutes: number
    recordingRetentionDays: number
    recordingQualityPreset: "480p" | "720p"
  }) => Promise<boolean>
}

const BackofficeStudioMeetContext = createContext<BackofficeStudioMeetContextValue | null>(null)

export function BackofficeStudioMeetProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<BackofficeStudioMeetConfigDto | null>(null)
  const [monitoring, setMonitoring] = useState<BackofficeStudioMeetMonitoringDto | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const [cfg, mon] = await Promise.all([
        fetchBackofficeStudioMeetConfig(),
        fetchBackofficeStudioMeetMonitoring(),
      ])
      setConfig(cfg)
      setMonitoring(mon)
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Erro ao carregar dados do Studio Meet."
      setErrorMessage(msg)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const saveConfig = useCallback(
    async (input: {
      livekitUrl: string
      apiKey: string
      apiSecret?: string
      recordingChunkDurationMinutes: number
      recordingRetentionDays: number
      recordingQualityPreset: "480p" | "720p"
    }) => {
      setIsSaving(true)
      try {
        const updated = await saveBackofficeStudioMeetConfig(input)
        setConfig(updated)
        toast.success("Configurações do Studio Meet salvas no Backoffice.")
        return true
      } catch (error) {
        toastUserError(error)
        return false
      } finally {
        setIsSaving(false)
      }
    },
    [],
  )

  return (
    <BackofficeStudioMeetContext.Provider
      value={{ config, monitoring, isLoading, isSaving, errorMessage, reload, saveConfig }}
    >
      {children}
    </BackofficeStudioMeetContext.Provider>
  )
}

export function useBackofficeStudioMeet() {
  const ctx = useContext(BackofficeStudioMeetContext)
  if (!ctx) {
    throw new Error("useBackofficeStudioMeet deve ser usado dentro de BackofficeStudioMeetProvider.")
  }
  return ctx
}
