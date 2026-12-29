"use client"

import { useEffect, useState } from "react"
import { KeyRound, ShieldCheck, AlertTriangle, CheckCircle2, Search, X } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Input } from "@/components/reui/input"
import { Switch } from "@/components/reui/switch"
import { toast } from "sonner"
import { GlowHoverCard } from "@/components/smoothui/glow-hover-card"
import FloatInput from "@/components/smoothui/float-input"
import SmoothButton from "@/components/smoothui/smooth-button"
import { useBackofficeWhatsAppStudioContext } from "../context/BackofficeWhatsAppStudioContext"
import type { BackofficeConfigSource } from "../context/BackofficeWhatsAppStudioTypes"

function describeSource(source: BackofficeConfigSource | undefined): string {
  if (source === "database") return "Salvo no Backoffice"
  if (source === "env") return "Fallback via variável de ambiente"
  return "Não configurado"
}

export function BackofficeWhatsAppStudioContainer() {
  const {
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
  } = useBackofficeWhatsAppStudioContext()

  const sourceLabel = describeSource(config?.source)
  const webhookSourceLabel = describeSource(config?.webhookSecretSource)
  const hasPkLiveApiKey = apiKeyInput.trim().startsWith("pk_live_")
  const hasPkLiveWebhookSecret = webhookSecretInput.trim().startsWith("pk_live_")
  const [teamSearch, setTeamSearch] = useState("")
  const [teamOptions, setTeamOptions] = useState<Array<{ id: string; name: string }>>([])
  const [isSearchingTeams, setIsSearchingTeams] = useState(false)
  const [transcriptionTeamSearch, setTranscriptionTeamSearch] = useState("")
  const [transcriptionTeamOptions, setTranscriptionTeamOptions] = useState<
    Array<{ id: string; name: string }>
  >([])
  const [isSearchingTranscriptionTeams, setIsSearchingTranscriptionTeams] = useState(false)
  const [transcriptionUserSearch, setTranscriptionUserSearch] = useState("")
  const [transcriptionUserOptions, setTranscriptionUserOptions] = useState<
    Array<{ id: string; fullName: string | null; email: string }>
  >([])
  const [isSearchingTranscriptionUsers, setIsSearchingTranscriptionUsers] = useState(false)

  const availableTeams = teamOptions.filter(
    (team) => !audioRecordingTeams.some((selected) => selected.id === team.id),
  )
  const availableTranscriptionTeams = transcriptionTeamOptions.filter(
    (team) => !audioTranscriptionTeams.some((selected) => selected.id === team.id),
  )
  const availableTranscriptionUsers = transcriptionUserOptions.filter(
    (user) => !audioTranscriptionUsers.some((selected) => selected.id === user.id),
  )

  useEffect(() => {
    const query = teamSearch.trim()
    setTeamOptions([])
    if (query.length < 2) {
      setIsSearchingTeams(false)
      return
    }

    let active = true
    setIsSearchingTeams(true)
    const timeoutId = window.setTimeout(() => {
      void searchTeams(query)
        .then((teams) => {
          if (active) setTeamOptions(teams)
        })
        .catch(() => {
          if (active) {
            setTeamOptions([])
            toast.error("Não foi possível buscar os times")
          }
        })
        .finally(() => {
          if (active) setIsSearchingTeams(false)
        })
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timeoutId)
    }
  }, [searchTeams, teamSearch])

  useEffect(() => {
    const query = transcriptionTeamSearch.trim()
    setTranscriptionTeamOptions([])
    if (query.length < 2) {
      setIsSearchingTranscriptionTeams(false)
      return
    }
    let active = true
    setIsSearchingTranscriptionTeams(true)
    const timeoutId = window.setTimeout(() => {
      void searchTeams(query)
        .then((teams) => {
          if (active) setTranscriptionTeamOptions(teams)
        })
        .catch(() => {
          if (active) {
            setTranscriptionTeamOptions([])
            toast.error("Não foi possível buscar os times")
          }
        })
        .finally(() => {
          if (active) setIsSearchingTranscriptionTeams(false)
        })
    }, 250)
    return () => {
      active = false
      window.clearTimeout(timeoutId)
    }
  }, [searchTeams, transcriptionTeamSearch])

  useEffect(() => {
    const query = transcriptionUserSearch.trim()
    setTranscriptionUserOptions([])
    if (query.length < 2) {
      setIsSearchingTranscriptionUsers(false)
      return
    }
    let active = true
    setIsSearchingTranscriptionUsers(true)
    const timeoutId = window.setTimeout(() => {
      void searchUsers(query)
        .then((users) => {
          if (active) setTranscriptionUserOptions(users)
        })
        .catch(() => {
          if (active) {
            setTranscriptionUserOptions([])
            toast.error("Não foi possível buscar os usuários")
          }
        })
        .finally(() => {
          if (active) setIsSearchingTranscriptionUsers(false)
        })
    }, 250)
    return () => {
      active = false
      window.clearTimeout(timeoutId)
    }
  }, [searchUsers, transcriptionUserSearch])

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">WhatsApp Studio (D-API)</h1>
          <Badge variant="secondary">Beta</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Configure o token da API da D-API diretamente pelo Backoffice, sem depender de variáveis
          de ambiente.
        </p>
      </div>

      <GlowHoverCard className="rounded-xl border bg-card p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div className="flex items-center gap-2.5">
            {config?.hasApiKey ? (
              <ShieldCheck className="h-5 w-5 text-semantic-success" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-semantic-warning" />
            )}
            <div>
              <p className="text-sm font-medium">
                {isLoading
                  ? "Carregando estado..."
                  : config?.hasApiKey
                    ? "Token D-API configurado"
                    : "Token D-API pendente"}
              </p>
              <p className="text-xs text-muted-foreground">
                Origem: {sourceLabel}
                {config?.maskedApiKey ? ` • Chave atual: ${config.maskedApiKey}` : ""}
              </p>
            </div>
          </div>
          <Badge variant={config?.hasApiKey ? "default" : "outline"}>
            {config?.hasApiKey ? "Ativo" : "Pendente"}
          </Badge>
        </div>

        <form onSubmit={handleSave} className="flex flex-col gap-5 pt-2">
          <div className="flex flex-col gap-2">
            <FloatInput
              label="Token da D-API (Chave da conta — Authorization)"
              value={apiKeyInput}
              onChange={setApiKeyInput}
              placeholder={
                config?.hasApiKey
                  ? "Deixe em branco para manter o token atual"
                  : "Cole aqui a Chave da conta da D-API"
              }
            />
            <p className="text-xs text-muted-foreground">
              No painel D-API, acesse{" "}
              <strong className="text-foreground">
                Integrações → Chaves de API → Chave da conta
              </strong>{" "}
              (ou <strong className="text-foreground">Minha Conta → Perfil → Chave de API</strong>).
              Não use chaves <code className="rounded bg-muted px-1 py-0.5">pk_live_...</code>{" "}
              (Publishable Keys servem apenas para o onboarding da API Oficial no frontend).
            </p>
            {hasPkLiveApiKey ? (
              <div
                role="alert"
                className="flex gap-3 rounded-md border border-semantic-danger-border bg-semantic-danger-surface p-4 text-sm"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-semantic-danger" />
                <div className="flex flex-col gap-1">
                  <p className="font-medium">Chave inválida para este campo</p>
                  Chaves <code className="font-mono">pk_live_...</code> não autenticam a API REST da
                  D-API. Copie a <strong>Chave da conta</strong> na seção superior da tela{" "}
                  <strong>Chaves de API</strong>.
                </div>
              </div>
            ) : null}
          </div>

          <div className="pt-2">
            <FloatInput
              label="URL base da D-API"
              value={baseUrlInput}
              onChange={setBaseUrlInput}
              placeholder="https://api.d-api.cloud"
            />
          </div>

          <div className="flex flex-col gap-4 border-t pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">Assinatura dos webhooks (HMAC)</p>
                <p className="text-xs text-muted-foreground">
                  {config?.hasWebhookSecret
                    ? `Validação ligada • Origem: ${webhookSourceLabel} • Segredo atual: ${config.maskedWebhookSecret}`
                    : "Validação desligada: sem segredo, os webhooks são aceitos sem assinatura."}
                </p>
              </div>
              <Badge variant={config?.hasWebhookSecret ? "default" : "outline"}>
                {config?.hasWebhookSecret ? "Ligada" : "Desligada"}
              </Badge>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <FloatInput
                label="Segredo do webhook (whsec_...)"
                value={webhookSecretInput}
                onChange={setWebhookSecretInput}
                placeholder={
                  config?.hasWebhookSecret
                    ? "Deixe em branco para manter o segredo atual"
                    : "Cole o segredo whsec_... exibido ao ativar a assinatura na D-API"
                }
              />
              <p className="text-xs text-muted-foreground">
                No painel D-API, acesse{" "}
                <strong className="text-foreground">
                  Integrações → Webhooks → Segurança dos webhooks das conexões
                </strong>{" "}
                e ative <strong className="text-foreground">Assinar os webhooks (HMAC)</strong>. O
                segredo completo começa com{" "}
                <code className="rounded bg-muted px-1 py-0.5">whsec_</code>. Salve aqui antes de
                ativar na D-API; ao trocar por um novo, o anterior continua aceito até você encerrar
                a rotação.
              </p>
              {hasPkLiveWebhookSecret ? (
                <div
                  role="alert"
                  className="flex gap-3 rounded-md border border-semantic-danger-border bg-semantic-danger-surface p-4 text-sm"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-semantic-danger" />
                  <div className="flex flex-col gap-1">
                    <p className="font-medium">Segredo inválido para este campo</p>
                    Chaves <code className="font-mono">pk_live_...</code> não são segredos HMAC de
                    webhook. Use o segredo <code className="font-mono">whsec_...</code> exibido em{" "}
                    <strong>Integrações → Webhooks</strong>.
                  </div>
                </div>
              ) : null}
            </div>

            {config?.hasPreviousWebhookSecret ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-semantic-warning-border bg-semantic-warning-surface p-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-foreground">
                    Rotação de segredo em andamento
                  </p>
                  <p className="text-xs text-muted-foreground">
                    O segredo anterior ainda é aceito para não perder webhooks em voo. Clique ao
                    lado assim que confirmar que os novos eventos estão chegando com o segredo
                    atual.
                  </p>
                </div>
                <SmoothButton
                  type="button"
                  disabled={isSaving || isLoading || isEndingRotation}
                  onClick={() => void handleEndSecretRotation()}
                  className="min-h-11"
                >
                  {isEndingRotation ? "Encerrando..." : "Encerrar rotação"}
                </SmoothButton>
              </div>
            ) : rotationEndedAt ? (
              <div
                role="status"
                className="flex gap-3 rounded-md border border-semantic-success-border bg-semantic-success-surface p-4 text-sm"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-semantic-success" />
                <div className="flex flex-col gap-1">
                  <p className="font-medium">Rotação encerrada ({rotationEndedAt})</p>O segredo
                  anterior foi removido. Apenas o segredo atual (
                  <code className="font-mono">{config?.maskedWebhookSecret ?? "configurado"}</code>)
                  é aceito nos webhooks da D-API.
                </div>
              </div>
            ) : null}
          </div>

          <section
            className="flex flex-col gap-4 border-t pt-5"
            aria-labelledby="audio-recording-title"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h2 id="audio-recording-title" className="text-base font-semibold">
                  Gravação de áudio
                </h2>
                <p className="text-sm text-muted-foreground">
                  Controle global e exceções por time.
                </p>
              </div>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <span className="text-sm font-medium">Ativar globalmente</span>
                <Switch
                  checked={audioRecordingEnabled}
                  onCheckedChange={setAudioRecordingEnabled}
                  disabled={isLoading || isSaving}
                  aria-label="Ativar gravação de áudio globalmente"
                />
              </label>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-sm font-medium">Exceções por time</p>
              {audioRecordingTeams.length ? (
                <ul className="flex flex-wrap gap-2">
                  {audioRecordingTeams.map((team) => (
                    <li key={team.id}>
                      <button
                        type="button"
                        className="flex min-h-11 items-center gap-2 rounded-full border bg-muted px-3 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Remover exceção de ${team.name}`}
                        disabled={isLoading || isSaving}
                        onClick={() =>
                          setAudioRecordingTeams((teams) =>
                            teams.filter((item) => item.id !== team.id),
                          )
                        }
                      >
                        {team.name}
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhuma exceção adicionada.</p>
              )}

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="audio-recording-team-search"
                  className="text-sm text-muted-foreground"
                >
                  Buscar time para adicionar
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="audio-recording-team-search"
                    value={teamSearch}
                    onChange={(event) => setTeamSearch(event.target.value)}
                    placeholder="Digite o nome do time"
                    className="min-h-11 pl-9"
                    disabled={isLoading || isSaving}
                    autoComplete="off"
                  />
                </div>
                {teamSearch.trim().length >= 2 ? (
                  <div className="flex flex-col gap-1" aria-live="polite">
                    {isSearchingTeams ? (
                      <p className="py-2 text-sm text-muted-foreground">Buscando times...</p>
                    ) : availableTeams.length ? (
                      availableTeams.map((team) => (
                        <button
                          key={team.id}
                          type="button"
                          className="min-h-11 rounded-md px-3 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={() => {
                            setAudioRecordingTeams((teams) => [...teams, team])
                            setTeamSearch("")
                            setTeamOptions([])
                          }}
                        >
                          {team.name}
                        </button>
                      ))
                    ) : (
                      <p className="py-2 text-sm text-muted-foreground">Nenhum time encontrado.</p>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          <section
            className="flex flex-col gap-4 border-t pt-5"
            aria-labelledby="audio-transcription-title"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h2 id="audio-transcription-title" className="text-base font-semibold">
                  Transcrição de áudio (Beta)
                </h2>
                <p className="text-sm text-muted-foreground">
                  Liberação do Master para todo o time e controle de usuários autorizados a gerar.
                </p>
              </div>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <span className="text-sm font-medium">Ativar globalmente</span>
                <Switch
                  checked={audioTranscriptionEnabled}
                  onCheckedChange={setAudioTranscriptionEnabled}
                  disabled={isLoading || isSaving}
                  aria-label="Ativar transcrição de áudio globalmente"
                />
              </label>
            </div>

            <div className="flex flex-col gap-4 rounded-lg border bg-muted/30 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">Servidor Whisper (VPS)</p>
                  <p className="text-xs text-muted-foreground">
                    Configure aqui a URL e o token do Whisper, sem variáveis de ambiente na Vercel.
                  </p>
                </div>
                <Badge variant={config?.hasWhisperApiKey ? "default" : "secondary"}>
                  {config?.hasWhisperApiKey ? "Token configurado" : "Token pendente"}
                </Badge>
              </div>

              <div className="mt-2 grid gap-4 md:grid-cols-2">
                <FloatInput
                  label="URL do servidor Whisper"
                  value={whisperBaseUrlInput}
                  onChange={setWhisperBaseUrlInput}
                  placeholder="https://whisper.corretorstudio.com"
                  disabled={isLoading || isSaving}
                />
                <FloatInput
                  label={
                    config?.maskedWhisperApiKey
                      ? `Token Bearer (atual: ${config.maskedWhisperApiKey})`
                      : "Token Bearer do Whisper"
                  }
                  value={whisperApiKeyInput}
                  onChange={setWhisperApiKeyInput}
                  placeholder={
                    config?.hasWhisperApiKey
                      ? "Preencha apenas para substituir o token"
                      : "Cole o WHISPER__API_KEY da VPS"
                  }
                  disabled={isLoading || isSaving}
                />
                <FloatInput
                  label="Modelo Whisper"
                  value={whisperModelInput}
                  onChange={setWhisperModelInput}
                  placeholder="Systran/faster-whisper-small"
                  disabled={isLoading || isSaving}
                />
                <FloatInput
                  label="Timeout (ms)"
                  value={whisperTimeoutMsInput}
                  onChange={setWhisperTimeoutMsInput}
                  placeholder="45000"
                  disabled={isLoading || isSaving}
                />
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-sm font-medium">Grupo Beta (Master / Times)</p>
              {audioTranscriptionTeams.length ? (
                <ul className="flex flex-wrap gap-2">
                  {audioTranscriptionTeams.map((team) => (
                    <li key={team.id}>
                      <button
                        type="button"
                        className="flex min-h-11 items-center gap-2 rounded-full border bg-muted px-3 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Remover time ${team.name} da transcrição`}
                        disabled={isLoading || isSaving}
                        onClick={() =>
                          setAudioTranscriptionTeams((teams) =>
                            teams.filter((item) => item.id !== team.id),
                          )
                        }
                      >
                        {team.name}
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhum time no grupo Beta.</p>
              )}

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="audio-transcription-team-search"
                  className="text-sm text-muted-foreground"
                >
                  Buscar time para o grupo Beta
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="audio-transcription-team-search"
                    value={transcriptionTeamSearch}
                    onChange={(event) => setTranscriptionTeamSearch(event.target.value)}
                    placeholder="Digite o nome do time"
                    className="min-h-11 pl-9"
                    disabled={isLoading || isSaving}
                    autoComplete="off"
                  />
                </div>
                {transcriptionTeamSearch.trim().length >= 2 ? (
                  <div className="flex flex-col gap-1" aria-live="polite">
                    {isSearchingTranscriptionTeams ? (
                      <p className="py-2 text-sm text-muted-foreground">Buscando times...</p>
                    ) : availableTranscriptionTeams.length ? (
                      availableTranscriptionTeams.map((team) => (
                        <button
                          key={team.id}
                          type="button"
                          className="min-h-11 rounded-md px-3 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={() => {
                            setAudioTranscriptionTeams((teams) => [...teams, team])
                            setTranscriptionTeamSearch("")
                            setTranscriptionTeamOptions([])
                          }}
                        >
                          {team.name}
                        </button>
                      ))
                    ) : (
                      <p className="py-2 text-sm text-muted-foreground">Nenhum time encontrado.</p>
                    )}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-sm font-medium">Usuários autorizados a gerar transcrição</p>
              {audioTranscriptionUsers.length ? (
                <ul className="flex flex-wrap gap-2">
                  {audioTranscriptionUsers.map((user) => (
                    <li key={user.id}>
                      <button
                        type="button"
                        className="flex min-h-11 items-center gap-2 rounded-full border bg-muted px-3 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Remover usuário ${user.fullName || user.email}`}
                        disabled={isLoading || isSaving}
                        onClick={() =>
                          setAudioTranscriptionUsers((users) =>
                            users.filter((item) => item.id !== user.id),
                          )
                        }
                      >
                        {user.fullName ? `${user.fullName} (${user.email})` : user.email}
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nenhum usuário autorizado a gerar transcrições.
                </p>
              )}

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="audio-transcription-user-search"
                  className="text-sm text-muted-foreground"
                >
                  Buscar usuário por nome ou e-mail
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="audio-transcription-user-search"
                    value={transcriptionUserSearch}
                    onChange={(event) => setTranscriptionUserSearch(event.target.value)}
                    placeholder="Digite o nome ou e-mail do usuário"
                    className="min-h-11 pl-9"
                    disabled={isLoading || isSaving}
                    autoComplete="off"
                  />
                </div>
                {transcriptionUserSearch.trim().length >= 2 ? (
                  <div className="flex flex-col gap-1" aria-live="polite">
                    {isSearchingTranscriptionUsers ? (
                      <p className="py-2 text-sm text-muted-foreground">Buscando usuários...</p>
                    ) : availableTranscriptionUsers.length ? (
                      availableTranscriptionUsers.map((user) => (
                        <button
                          key={user.id}
                          type="button"
                          className="min-h-11 rounded-md px-3 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={() => {
                            setAudioTranscriptionUsers((users) => [...users, user])
                            setTranscriptionUserSearch("")
                            setTranscriptionUserOptions([])
                          }}
                        >
                          {user.fullName ? `${user.fullName} (${user.email})` : user.email}
                        </button>
                      ))
                    ) : (
                      <p className="py-2 text-sm text-muted-foreground">
                        Nenhum usuário encontrado.
                      </p>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <KeyRound className="h-3.5 w-3.5" />O token nunca é reexibido em texto puro após
              salvo.
            </span>

            <SmoothButton
              type="submit"
              disabled={isSaving || isLoading || hasPkLiveApiKey || hasPkLiveWebhookSecret}
              className="min-h-11"
            >
              {isSaving ? "Salvando..." : "Salvar configuração"}
            </SmoothButton>
          </div>
        </form>
      </GlowHoverCard>
    </div>
  )
}
