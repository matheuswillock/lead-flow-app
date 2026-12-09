"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { backofficeWhatsAppStudioService } from "../services/BackofficeWhatsAppStudioService"
import type { BackofficeDapiConfig } from "./BackofficeWhatsAppStudioTypes"

export function useBackofficeWhatsAppStudioHook() {
  const [config, setConfig] = useState<BackofficeDapiConfig | null>(null)
  const [apiKeyInput, setApiKeyInput] = useState("")
  const [baseUrlInput, setBaseUrlInput] = useState("https://api.d-api.cloud")
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)

  const loadConfig = useCallback(async () => {
    setIsLoading(true)
    try {
      const data = await backofficeWhatsAppStudioService.getConfig()
      setConfig(data)
      setBaseUrlInput(data.baseUrl)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao carregar configuração D-API")
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  const handleSave = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      setIsSaving(true)
      try {
        const trimmedKey = apiKeyInput.trim()
        const updated = await backofficeWhatsAppStudioService.saveConfig({
          baseUrl: baseUrlInput.trim() || "https://api.d-api.cloud",
          ...(trimmedKey ? { apiKey: trimmedKey } : {}),
        })
        setConfig(updated)
        setApiKeyInput("")
        toast.success("Credenciais da D-API salvas com sucesso")
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao salvar configuração D-API")
      } finally {
        setIsSaving(false)
      }
    },
    [apiKeyInput, baseUrlInput],
  )

  return {
    config,
    apiKeyInput,
    setApiKeyInput,
    baseUrlInput,
    setBaseUrlInput,
    isLoading,
    isSaving,
    handleSave,
  }
}
