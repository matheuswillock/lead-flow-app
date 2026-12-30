"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import {
  DEFAULT_WHISPER_EFFORT,
  resolveWhisperEffortLevel,
  type WhisperEffortLevel,
} from "@/lib/whatsapp-studio/whisper-effort"
import { backofficeWhatsAppStudioService } from "../services/BackofficeWhatsAppStudioService"
import type {
  BackofficeDapiConfig,
  SaveBackofficeDapiConfigInput,
} from "./BackofficeWhatsAppStudioTypes"

const DEFAULT_BASE_URL = "https://api.d-api.cloud"
const DEFAULT_WHISPER_BASE_URL = "https://whisper.corretorstudio.com"
const DEFAULT_WHISPER_MODEL = "Systran/faster-whisper-small"
const DEFAULT_WHISPER_TIMEOUT_MS = 45000

export function useBackofficeWhatsAppStudioHook() {
  const [config, setConfig] = useState<BackofficeDapiConfig | null>(null)
  const [apiKeyInput, setApiKeyInput] = useState("")
  const [webhookSecretInput, setWebhookSecretInput] = useState("")
  const [baseUrlInput, setBaseUrlInput] = useState(DEFAULT_BASE_URL)
  const [audioRecordingEnabled, setAudioRecordingEnabled] = useState(false)
  const [audioRecordingTeams, setAudioRecordingTeams] = useState<
    BackofficeDapiConfig["audioRecordingTeams"]
  >([])
  const [audioTranscriptionEnabled, setAudioTranscriptionEnabled] = useState(false)
  const [audioTranscriptionTeams, setAudioTranscriptionTeams] = useState<
    BackofficeDapiConfig["audioTranscriptionTeams"]
  >([])
  const [audioTranscriptionUsers, setAudioTranscriptionUsers] = useState<
    BackofficeDapiConfig["audioTranscriptionUsers"]
  >([])
  const [whisperBaseUrlInput, setWhisperBaseUrlInput] = useState(DEFAULT_WHISPER_BASE_URL)
  const [whisperApiKeyInput, setWhisperApiKeyInput] = useState("")
  const [whisperModelInput, setWhisperModelInput] = useState(DEFAULT_WHISPER_MODEL)
  const [whisperEffortInput, setWhisperEffortInput] = useState<WhisperEffortLevel>(
    DEFAULT_WHISPER_EFFORT,
  )
  const [whisperTimeoutMsInput, setWhisperTimeoutMsInput] = useState(
    String(DEFAULT_WHISPER_TIMEOUT_MS),
  )
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isEndingRotation, setIsEndingRotation] = useState(false)
  const [rotationEndedAt, setRotationEndedAt] = useState<string | null>(null)

  const loadConfig = useCallback(async () => {
    setIsLoading(true)
    try {
      const data = await backofficeWhatsAppStudioService.getConfig()
      setConfig(data)
      setBaseUrlInput(data.baseUrl)
      setAudioRecordingEnabled(data.audioRecordingEnabled ?? false)
      setAudioRecordingTeams(data.audioRecordingTeams ?? [])
      setAudioTranscriptionEnabled(data.audioTranscriptionEnabled ?? false)
      setAudioTranscriptionTeams(data.audioTranscriptionTeams ?? [])
      setAudioTranscriptionUsers(data.audioTranscriptionUsers ?? [])
      setWhisperBaseUrlInput(data.whisperBaseUrl || DEFAULT_WHISPER_BASE_URL)
      setWhisperModelInput(data.whisperModel || DEFAULT_WHISPER_MODEL)
      setWhisperEffortInput(resolveWhisperEffortLevel(data.whisperEffort))
      setWhisperTimeoutMsInput(String(data.whisperTimeoutMs || DEFAULT_WHISPER_TIMEOUT_MS))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao carregar configuração D-API")
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  const save = useCallback(async (input: SaveBackofficeDapiConfigInput, successMessage: string) => {
    setIsSaving(true)
    try {
      const updated = await backofficeWhatsAppStudioService.saveConfig(input)
      setConfig(updated)
      setApiKeyInput("")
      setWebhookSecretInput("")
      setWhisperApiKeyInput("")
      toast.success(successMessage)
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao salvar configuração D-API")
      return false
    } finally {
      setIsSaving(false)
    }
  }, [])

  const handleSave = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      const trimmedKey = apiKeyInput.trim()
      const trimmedSecret = webhookSecretInput.trim()

      if (trimmedKey.startsWith("pk_live_")) {
        toast.error(
          "A chave pk_live_... é uma Publishable Key da API Oficial SaaS. Use a Chave da conta em Integrações → Chaves de API na D-API.",
        )
        return
      }

      if (trimmedSecret.startsWith("pk_live_")) {
        toast.error(
          "O segredo do webhook não pode ser uma Publishable Key (pk_live_...). Copie o segredo whsec_... em Integrações → Webhooks na D-API.",
        )
        return
      }

      const trimmedWhisperKey = whisperApiKeyInput.trim()
      const parsedWhisperTimeout = Number(whisperTimeoutMsInput)
      const whisperTimeoutMs =
        Number.isFinite(parsedWhisperTimeout) &&
        parsedWhisperTimeout >= 5000 &&
        parsedWhisperTimeout <= 180000
          ? Math.round(parsedWhisperTimeout)
          : DEFAULT_WHISPER_TIMEOUT_MS

      setRotationEndedAt(null)
      await save(
        {
          baseUrl: baseUrlInput.trim() || DEFAULT_BASE_URL,
          ...(trimmedKey ? { apiKey: trimmedKey } : {}),
          ...(trimmedSecret ? { webhookSecret: trimmedSecret } : {}),
          audioRecordingEnabled,
          audioRecordingTeamIds: audioRecordingTeams.map((team) => team.id),
          audioTranscriptionEnabled,
          audioTranscriptionTeamIds: audioTranscriptionTeams.map((team) => team.id),
          audioTranscriptionUserIds: audioTranscriptionUsers.map((user) => user.id),
          whisperBaseUrl: whisperBaseUrlInput.trim() || DEFAULT_WHISPER_BASE_URL,
          ...(trimmedWhisperKey ? { whisperApiKey: trimmedWhisperKey } : {}),
          whisperModel: whisperModelInput.trim() || DEFAULT_WHISPER_MODEL,
          whisperEffort: whisperEffortInput,
          whisperTimeoutMs,
        },
        "Credenciais da D-API salvas com sucesso",
      )
    },
    [
      apiKeyInput,
      audioRecordingEnabled,
      audioRecordingTeams,
      audioTranscriptionEnabled,
      audioTranscriptionTeams,
      audioTranscriptionUsers,
      baseUrlInput,
      save,
      webhookSecretInput,
      whisperApiKeyInput,
      whisperBaseUrlInput,
      whisperEffortInput,
      whisperModelInput,
      whisperTimeoutMsInput,
    ],
  )

  const handleEndSecretRotation = useCallback(async () => {
    setIsEndingRotation(true)
    try {
      const ok = await save(
        { baseUrl: baseUrlInput.trim() || DEFAULT_BASE_URL, clearPreviousWebhookSecret: true },
        "Rotação encerrada: apenas o segredo atual é aceito",
      )
      if (ok) {
        setRotationEndedAt(
          new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
        )
      }
    } finally {
      setIsEndingRotation(false)
    }
  }, [baseUrlInput, save])

  const searchTeams = useCallback(
    (query: string) => backofficeWhatsAppStudioService.searchTeams(query),
    [],
  )

  const searchUsers = useCallback(
    (query: string) => backofficeWhatsAppStudioService.searchUsers(query),
    [],
  )

  return {
    config,
    apiKeyInput,
    setApiKeyInput,
    webhookSecretInput,
    setWebhookSecretInput,
    baseUrlInput,
    setBaseUrlInput,
    audioRecordingEnabled,
    setAudioRecordingEnabled,
    audioRecordingTeams,
    setAudioRecordingTeams,
    audioTranscriptionEnabled,
    setAudioTranscriptionEnabled,
    audioTranscriptionTeams,
    setAudioTranscriptionTeams,
    audioTranscriptionUsers,
    setAudioTranscriptionUsers,
    whisperBaseUrlInput,
    setWhisperBaseUrlInput,
    whisperApiKeyInput,
    setWhisperApiKeyInput,
    whisperModelInput,
    setWhisperModelInput,
    whisperEffortInput,
    setWhisperEffortInput,
    whisperTimeoutMsInput,
    setWhisperTimeoutMsInput,
    searchTeams,
    searchUsers,
    isLoading,
    isSaving,
    isEndingRotation,
    rotationEndedAt,
    handleSave,
    handleEndSecretRotation,
  }
}
