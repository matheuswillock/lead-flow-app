"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { backofficeWhatsAppStudioService } from "../services/BackofficeWhatsAppStudioService"
import type {
  BackofficeDapiConfig,
  SaveBackofficeDapiConfigInput,
} from "./BackofficeWhatsAppStudioTypes"

const DEFAULT_BASE_URL = "https://api.d-api.cloud"

export function useBackofficeWhatsAppStudioHook() {
  const [config, setConfig] = useState<BackofficeDapiConfig | null>(null)
  const [apiKeyInput, setApiKeyInput] = useState("")
  const [webhookSecretInput, setWebhookSecretInput] = useState("")
  const [baseUrlInput, setBaseUrlInput] = useState(DEFAULT_BASE_URL)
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

  const save = useCallback(
    async (input: SaveBackofficeDapiConfigInput, successMessage: string) => {
      setIsSaving(true)
      try {
        const updated = await backofficeWhatsAppStudioService.saveConfig(input)
        setConfig(updated)
        setApiKeyInput("")
        setWebhookSecretInput("")
        toast.success(successMessage)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao salvar configuração D-API")
      } finally {
        setIsSaving(false)
      }
    },
    [],
  )

  const handleSave = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      const trimmedKey = apiKeyInput.trim()
      const trimmedSecret = webhookSecretInput.trim()
      await save(
        {
          baseUrl: baseUrlInput.trim() || DEFAULT_BASE_URL,
          ...(trimmedKey ? { apiKey: trimmedKey } : {}),
          ...(trimmedSecret ? { webhookSecret: trimmedSecret } : {}),
        },
        "Credenciais da D-API salvas com sucesso",
      )
    },
    [apiKeyInput, baseUrlInput, save, webhookSecretInput],
  )

  const handleEndSecretRotation = useCallback(
    () =>
      save(
        { baseUrl: baseUrlInput.trim() || DEFAULT_BASE_URL, clearPreviousWebhookSecret: true },
        "Rotação encerrada: só o segredo atual é aceito",
      ),
    [baseUrlInput, save],
  )

  return {
    config,
    apiKeyInput,
    setApiKeyInput,
    webhookSecretInput,
    setWebhookSecretInput,
    baseUrlInput,
    setBaseUrlInput,
    isLoading,
    isSaving,
    handleSave,
    handleEndSecretRotation,
  }
}
