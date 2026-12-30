"use client"

import { useEffect, useState } from "react"
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Mic,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Input } from "@/components/reui/input"
import { Label } from "@/components/reui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select"
import { Switch } from "@/components/reui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs"
import { toast } from "sonner"
import {
  WHISPER_EFFORT_OPTIONS,
  WHISPER_MODEL_OPTIONS,
  type WhisperEffortLevel,
} from "@/lib/whatsapp-studio/whisper-effort"
import { useBackofficeWhatsAppStudioContext } from "../context/BackofficeWhatsAppStudioContext"
import type { BackofficeConfigSource } from "../context/BackofficeWhatsAppStudioTypes"

function describeSource(source: BackofficeConfigSource | undefined): string {
  if (source === "database") return "Salvo no Backoffice"
  if (source === "env") return "Fallback via variável de ambiente"
  return "Não configurado"
}

interface SelectableEntity {
  id: string
  label: string
  removeAriaLabel: string
}

interface EntityChipSelectorProps<T extends { id: string }> {
  title: string
  description?: string
  emptyText: string
  inputId: string
  inputLabel: string
  placeholder: string
  selected: T[]
  toEntity: (item: T) => SelectableEntity
  onRemove: (id: string) => void
  onSelect: (item: T) => void
  searchQuery: (query: string) => Promise<T[]>
  searchErrorMessage: string
  searchingText: string
  noResultsText: string
  disabled?: boolean
}

function EntityChipSelector<T extends { id: string }>({
  title,
  description,
  emptyText,
  inputId,
  inputLabel,
  placeholder,
  selected,
  toEntity,
  onRemove,
  onSelect,
  searchQuery,
  searchErrorMessage,
  searchingText,
  noResultsText,
  disabled = false,
}: EntityChipSelectorProps<T>) {
  const [query, setQuery] = useState("")
  const [options, setOptions] = useState<T[]>([])
  const [isSearching, setIsSearching] = useState(false)

  useEffect(() => {
    const trimmed = query.trim()
    setOptions([])
    if (trimmed.length < 2) {
      setIsSearching(false)
      return
    }

    let active = true
    setIsSearching(true)
    const timeoutId = window.setTimeout(() => {
      void searchQuery(trimmed)
        .then((items) => {
          if (active) setOptions(items)
        })
        .catch(() => {
          if (active) {
            setOptions([])
            toast.error(searchErrorMessage)
          }
        })
        .finally(() => {
          if (active) setIsSearching(false)
        })
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timeoutId)
    }
  }, [query, searchErrorMessage, searchQuery])

  const available = options.filter((item) => !selected.some((s) => s.id === item.id))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium text-foreground">{title}</p>
        {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
      </div>

      {selected.length ? (
        <ul className="flex flex-wrap gap-2">
          {selected.map((item) => {
            const entity = toEntity(item)
            return (
              <li key={entity.id}>
                <button
                  type="button"
                  className="inline-flex min-h-9 items-center gap-2 rounded-full border bg-muted/70 px-3 py-1 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={entity.removeAriaLabel}
                  disabled={disabled}
                  onClick={() => onRemove(entity.id)}
                >
                  <span>{entity.label}</span>
                  <X className="size-3.5 text-muted-foreground" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={inputId} className="text-xs font-medium text-muted-foreground">
          {inputLabel}
        </Label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id={inputId}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={placeholder}
            className="min-h-11 pl-9"
            disabled={disabled}
            autoComplete="off"
          />
        </div>
        {query.trim().length >= 2 ? (
          <div className="flex flex-col gap-1 rounded-lg border bg-popover p-1.5" aria-live="polite">
            {isSearching ? (
              <p className="px-2.5 py-2 text-sm text-muted-foreground">{searchingText}</p>
            ) : available.length ? (
              available.map((item) => {
                const entity = toEntity(item)
                return (
                  <button
                    key={entity.id}
                    type="button"
                    className="min-h-10 rounded-md px-2.5 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => {
                      onSelect(item)
                      setQuery("")
                      setOptions([])
                    }}
                  >
                    {entity.label}
                  </button>
                )
              })
            ) : (
              <p className="px-2.5 py-2 text-sm text-muted-foreground">{noResultsText}</p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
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
  } = useBackofficeWhatsAppStudioContext()

  const sourceLabel = describeSource(config?.source)
  const webhookSourceLabel = describeSource(config?.webhookSecretSource)
  const hasPkLiveApiKey = apiKeyInput.trim().startsWith("pk_live_")
  const hasPkLiveWebhookSecret = webhookSecretInput.trim().startsWith("pk_live_")
  const [activeTab, setActiveTab] = useState("dapi")

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
              WhatsApp Studio (D-API)
            </h1>
            <Badge variant="secondary">Beta</Badge>
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Gerencie credenciais da D-API, validação HMAC de webhooks, gravação de áudio e
            transcrição via Whisper sem depender de variáveis de ambiente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={config?.hasApiKey ? "default" : "outline"} className="gap-1.5 py-1">
            {config?.hasApiKey ? (
              <ShieldCheck className="size-3.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="size-3.5" aria-hidden="true" />
            )}
            {isLoading ? "Carregando..." : config?.hasApiKey ? "D-API ativa" : "D-API pendente"}
          </Badge>
          <Badge variant={config?.hasWebhookSecret ? "default" : "outline"} className="py-1">
            {config?.hasWebhookSecret ? "HMAC ligado" : "HMAC desligado"}
          </Badge>
          <Badge variant={config?.hasWhisperApiKey ? "default" : "outline"} className="py-1">
            {config?.hasWhisperApiKey ? "Whisper configurado" : "Whisper pendente"}
          </Badge>
        </div>
      </header>

      <form onSubmit={handleSave} className="flex flex-col gap-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col gap-5">
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-xl border bg-muted/40 p-1 sm:w-fit">
            <TabsTrigger value="dapi" className="min-h-11 gap-2 px-4">
              <Server className="size-4" aria-hidden="true" />
              D-API & Webhooks
            </TabsTrigger>
            <TabsTrigger value="recording" className="min-h-11 gap-2 px-4">
              <Mic className="size-4" aria-hidden="true" />
              Gravação de áudio
            </TabsTrigger>
            <TabsTrigger value="transcription" className="min-h-11 gap-2 px-4">
              <Sparkles className="size-4" aria-hidden="true" />
              Transcrição Whisper
            </TabsTrigger>
          </TabsList>

          <TabsContent value="dapi" className="mt-0 rounded-xl border bg-card p-6">
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
                <div className="flex flex-col gap-1">
                  <h2 className="text-base font-semibold text-foreground">
                    Credenciais e endpoint da D-API
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Origem: {sourceLabel}
                    {config?.maskedApiKey ? ` • Chave atual: ${config.maskedApiKey}` : ""}
                  </p>
                </div>
                <Badge variant={config?.hasApiKey ? "default" : "outline"}>
                  {config?.hasApiKey ? "Token configurado" : "Token pendente"}
                </Badge>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="dapi-api-key">Token da D-API (Chave da conta — Authorization)</Label>
                  <Input
                    id="dapi-api-key"
                    type="password"
                    value={apiKeyInput}
                    onChange={(event) => setApiKeyInput(event.target.value)}
                    placeholder={
                      config?.hasApiKey
                        ? "Deixe em branco para manter o token atual"
                        : "Cole aqui a Chave da conta da D-API"
                    }
                    className="min-h-11"
                    disabled={isLoading || isSaving}
                    autoComplete="off"
                  />
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Em <strong className="text-foreground">Integrações → Chaves de API → Chave da conta</strong>.
                    Não use <code className="rounded bg-muted px-1 py-0.5">pk_live_...</code>.
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="dapi-base-url">URL base da D-API</Label>
                  <Input
                    id="dapi-base-url"
                    type="url"
                    value={baseUrlInput}
                    onChange={(event) => setBaseUrlInput(event.target.value)}
                    placeholder="https://api.d-api.cloud"
                    className="min-h-11"
                    disabled={isLoading || isSaving}
                  />
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Endpoint REST utilizado para sessões, mensagens e webhooks.
                  </p>
                </div>
              </div>

              {hasPkLiveApiKey ? (
                <div
                  role="alert"
                  className="flex gap-3 rounded-lg border border-semantic-danger-border bg-semantic-danger-surface p-4 text-sm"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-semantic-danger" />
                  <div className="flex flex-col gap-1">
                    <p className="font-medium">Chave inválida para este campo</p>
                    <p>
                      Chaves <code className="font-mono">pk_live_...</code> não autenticam a API REST
                      da D-API. Copie a <strong>Chave da conta</strong> em{" "}
                      <strong>Chaves de API</strong>.
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col gap-4 border-t pt-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <h3 className="text-base font-semibold text-foreground">
                      Assinatura dos webhooks (HMAC)
                    </h3>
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

                <div className="flex flex-col gap-2">
                  <Label htmlFor="dapi-webhook-secret">Segredo do webhook (whsec_...)</Label>
                  <Input
                    id="dapi-webhook-secret"
                    type="password"
                    value={webhookSecretInput}
                    onChange={(event) => setWebhookSecretInput(event.target.value)}
                    placeholder={
                      config?.hasWebhookSecret
                        ? "Deixe em branco para manter o segredo atual"
                        : "Cole o segredo whsec_... exibido ao ativar a assinatura na D-API"
                    }
                    className="min-h-11"
                    disabled={isLoading || isSaving}
                    autoComplete="off"
                  />
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Em <strong className="text-foreground">Integrações → Webhooks → Segurança dos webhooks das conexões</strong>,
                    ative <strong className="text-foreground">Assinar os webhooks (HMAC)</strong>. Salve
                    aqui antes de ativar na D-API; durante a troca, o segredo anterior permanece
                    aceito até encerrar a rotação.
                  </p>
                </div>

                {hasPkLiveWebhookSecret ? (
                  <div
                    role="alert"
                    className="flex gap-3 rounded-lg border border-semantic-danger-border bg-semantic-danger-surface p-4 text-sm"
                  >
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-semantic-danger" />
                    <div className="flex flex-col gap-1">
                      <p className="font-medium">Segredo inválido para este campo</p>
                      <p>
                        Chaves <code className="font-mono">pk_live_...</code> não são segredos HMAC.
                        Use o segredo <code className="font-mono">whsec_...</code> exibido em{" "}
                        <strong>Integrações → Webhooks</strong>.
                      </p>
                    </div>
                  </div>
                ) : null}

                {config?.hasPreviousWebhookSecret ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-semantic-warning-border bg-semantic-warning-surface p-4">
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-foreground">
                        Rotação de segredo em andamento
                      </p>
                      <p className="text-xs text-muted-foreground">
                        O segredo anterior ainda é aceito para não perder webhooks em voo. Encerre
                        assim que confirmar novos eventos com o segredo atual.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSaving || isLoading || isEndingRotation}
                      onClick={() => void handleEndSecretRotation()}
                      className="min-h-11"
                    >
                      {isEndingRotation ? "Encerrando..." : "Encerrar rotação"}
                    </Button>
                  </div>
                ) : rotationEndedAt ? (
                  <div
                    role="status"
                    className="flex gap-3 rounded-lg border border-semantic-success-border bg-semantic-success-surface p-4 text-sm"
                  >
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-semantic-success" />
                    <div className="flex flex-col gap-1">
                      <p className="font-medium">Rotação encerrada ({rotationEndedAt})</p>
                      <p>
                        Apenas o segredo atual (
                        <code className="font-mono">{config?.maskedWebhookSecret ?? "configurado"}</code>
                        ) é aceito nos webhooks da D-API.
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="recording" className="mt-0 rounded-xl border bg-card p-6">
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
                <div className="flex flex-col gap-1">
                  <h2 className="text-base font-semibold text-foreground">
                    Gravação de áudio no composer
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Controle global, exceções por time e liberação automática para times no grupo
                    Beta do WhatsApp Studio.
                  </p>
                </div>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3.5">
                  <span className="text-sm font-medium">Ativar globalmente</span>
                  <Switch
                    checked={audioRecordingEnabled}
                    onCheckedChange={setAudioRecordingEnabled}
                    disabled={isLoading || isSaving}
                    aria-label="Ativar gravação de áudio globalmente"
                  />
                </label>
              </div>

              <EntityChipSelector
                title="Exceções por time"
                description="Times autorizados a gravar áudio mesmo quando a opção global estiver desativada."
                emptyText="Nenhuma exceção adicionada."
                inputId="audio-recording-team-search"
                inputLabel="Buscar time para adicionar"
                placeholder="Digite o nome do time"
                selected={audioRecordingTeams}
                toEntity={(team) => ({
                  id: team.id,
                  label: team.name,
                  removeAriaLabel: `Remover exceção de ${team.name}`,
                })}
                onRemove={(id) =>
                  setAudioRecordingTeams((teams) => teams.filter((item) => item.id !== id))
                }
                onSelect={(team) => setAudioRecordingTeams((teams) => [...teams, team])}
                searchQuery={searchTeams}
                searchErrorMessage="Não foi possível buscar os times"
                searchingText="Buscando times..."
                noResultsText="Nenhum time encontrado."
                disabled={isLoading || isSaving}
              />
            </div>
          </TabsContent>

          <TabsContent value="transcription" className="mt-0 rounded-xl border bg-card p-6">
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
                <div className="flex flex-col gap-1">
                  <h2 className="text-base font-semibold text-foreground">
                    Transcrição de áudio (Beta)
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Liberação do Master para todo o time e controle de usuários autorizados a gerar.
                  </p>
                </div>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3.5">
                  <span className="text-sm font-medium">Ativar globalmente</span>
                  <Switch
                    checked={audioTranscriptionEnabled}
                    onCheckedChange={setAudioTranscriptionEnabled}
                    disabled={isLoading || isSaving}
                    aria-label="Ativar transcrição de áudio globalmente"
                  />
                </label>
              </div>

              <div className="flex flex-col gap-4 border-b pb-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Servidor Whisper (VPS)</h3>
                    <p className="text-xs text-muted-foreground">
                      Configure a URL e o token Bearer do servidor Whisper, sem variáveis de ambiente na Vercel.
                    </p>
                  </div>
                  <Badge variant={config?.hasWhisperApiKey ? "default" : "outline"}>
                    {config?.hasWhisperApiKey ? "Token configurado" : "Token pendente"}
                  </Badge>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="whisper-base-url">URL do servidor Whisper</Label>
                    <Input
                      id="whisper-base-url"
                      type="url"
                      value={whisperBaseUrlInput}
                      onChange={(event) => setWhisperBaseUrlInput(event.target.value)}
                      placeholder="https://whisper.corretorstudio.com"
                      className="min-h-11"
                      disabled={isLoading || isSaving}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="whisper-api-key">
                      {config?.maskedWhisperApiKey
                        ? `Token Bearer (atual: ${config.maskedWhisperApiKey})`
                        : "Token Bearer do Whisper"}
                    </Label>
                    <Input
                      id="whisper-api-key"
                      type="password"
                      value={whisperApiKeyInput}
                      onChange={(event) => setWhisperApiKeyInput(event.target.value)}
                      placeholder={
                        config?.hasWhisperApiKey
                          ? "Preencha apenas para rotacionar o token"
                          : "Cole o WHISPER__API_KEY da VPS"
                      }
                      className="min-h-11"
                      disabled={isLoading || isSaving}
                      autoComplete="off"
                    />
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Ao informar um novo token, a rotação é aplicada no Backoffice (Vercel) e no
                      container Whisper da VPS via agente ops.
                    </p>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="whisper-model">Modelo Whisper</Label>
                    <Select
                      value={whisperModelInput}
                      onValueChange={setWhisperModelInput}
                      disabled={isLoading || isSaving}
                    >
                      <SelectTrigger id="whisper-model" className="min-h-11 w-full">
                        <SelectValue placeholder="Selecione o modelo Whisper" />
                      </SelectTrigger>
                      <SelectContent>
                        {WHISPER_MODEL_OPTIONS.some((item) => item.value === whisperModelInput) ? null : (
                          <SelectItem value={whisperModelInput}>{whisperModelInput}</SelectItem>
                        )}
                        {WHISPER_MODEL_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="whisper-effort">Esforço do modelo</Label>
                    <Select
                      value={whisperEffortInput}
                      onValueChange={(value) => setWhisperEffortInput(value as WhisperEffortLevel)}
                      disabled={isLoading || isSaving}
                    >
                      <SelectTrigger id="whisper-effort" className="min-h-11 w-full">
                        <SelectValue placeholder="Selecione o esforço" />
                      </SelectTrigger>
                      <SelectContent>
                        {WHISPER_EFFORT_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label} — {option.description}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="whisper-timeout-ms">Timeout (ms)</Label>
                    <Input
                      id="whisper-timeout-ms"
                      type="number"
                      min={5000}
                      max={180000}
                      value={whisperTimeoutMsInput}
                      onChange={(event) => setWhisperTimeoutMsInput(event.target.value)}
                      placeholder="45000"
                      className="min-h-11 tabular-nums"
                      disabled={isLoading || isSaving}
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Alterações de modelo e esforço passam a valer imediatamente nas próximas transcrições.
                </p>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <EntityChipSelector
                  title="Grupo Beta (Master / Times)"
                  description="Times que podem visualizar e utilizar a transcrição no WhatsApp Studio."
                  emptyText="Nenhum time no grupo Beta."
                  inputId="audio-transcription-team-search"
                  inputLabel="Buscar time para o grupo Beta"
                  placeholder="Digite o nome do time"
                  selected={audioTranscriptionTeams}
                  toEntity={(team) => ({
                    id: team.id,
                    label: team.name,
                    removeAriaLabel: `Remover time ${team.name} da transcrição`,
                  })}
                  onRemove={(id) =>
                    setAudioTranscriptionTeams((teams) => teams.filter((item) => item.id !== id))
                  }
                  onSelect={(team) => setAudioTranscriptionTeams((teams) => [...teams, team])}
                  searchQuery={searchTeams}
                  searchErrorMessage="Não foi possível buscar os times"
                  searchingText="Buscando times..."
                  noResultsText="Nenhum time encontrado."
                  disabled={isLoading || isSaving}
                />

                <EntityChipSelector
                  title="Usuários autorizados a gerar transcrição"
                  description="Usuários que podem disparar novas transcrições na fila da VPS."
                  emptyText="Nenhum usuário autorizado a gerar transcrições."
                  inputId="audio-transcription-user-search"
                  inputLabel="Buscar usuário por nome ou e-mail"
                  placeholder="Digite o nome ou e-mail do usuário"
                  selected={audioTranscriptionUsers}
                  toEntity={(user) => ({
                    id: user.id,
                    label: user.fullName ? `${user.fullName} (${user.email})` : user.email,
                    removeAriaLabel: `Remover usuário ${user.fullName || user.email}`,
                  })}
                  onRemove={(id) =>
                    setAudioTranscriptionUsers((users) => users.filter((item) => item.id !== id))
                  }
                  onSelect={(user) => setAudioTranscriptionUsers((users) => [...users, user])}
                  searchQuery={searchUsers}
                  searchErrorMessage="Não foi possível buscar os usuários"
                  searchingText="Buscando usuários..."
                  noResultsText="Nenhum usuário encontrado."
                  disabled={isLoading || isSaving}
                />
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-6 py-4">
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <KeyRound className="size-3.5 shrink-0" aria-hidden="true" />O token nunca é reexibido em
            texto puro após salvo.
          </span>

          <Button
            type="submit"
            disabled={isSaving || isLoading || hasPkLiveApiKey || hasPkLiveWebhookSecret}
            className="min-h-11 px-5"
          >
            {isSaving ? "Salvando..." : "Salvar configuração"}
          </Button>
        </div>
      </form>
    </div>
  )
}
