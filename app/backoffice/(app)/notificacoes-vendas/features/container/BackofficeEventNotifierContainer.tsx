"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { BellRing, Plus, RotateCcw, Save, Send, ShieldAlert, Trash2 } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { Separator } from "@/components/reui/separator"
import { Skeleton } from "@/components/reui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs"
import { Textarea } from "@/components/reui/textarea"
import { useBackofficeUser } from "@/app/backoffice/context/BackofficeUserContext"
import { EventNotifierDeliveriesCard } from "../components/EventNotifierDeliveriesCard"
import { useBackofficeEventNotifier } from "../context/BackofficeEventNotifierHook"
import type {
  BackofficeEventCatalogItemDto,
  BackofficeEventKey,
  BackofficeEventNotifierConfigDto,
} from "../context/BackofficeEventNotifierTypes"
import { renderTemplatePreview } from "../utils/renderTemplatePreview"

const NEW_DRAFT_ID = "__new__"

function isDiscordWebhookUrl(url: string): boolean {
  return /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\//i.test(url.trim())
}

function hasDiscordMessagePayload(formattedJson: string): boolean {
  try {
    const parsed = JSON.parse(formattedJson) as Record<string, unknown>
    const hasContent = typeof parsed.content === "string" && parsed.content.trim().length > 0
    const hasEmbeds = Array.isArray(parsed.embeds) && parsed.embeds.length > 0
    return hasContent || hasEmbeds
  } catch {
    return false
  }
}

export function BackofficeEventNotifierContainer() {
  const { user } = useBackofficeUser()
  const {
    isLoading,
    isRefreshing,
    error,
    isSaving,
    isDeleting,
    isTesting,
    retryingId,
    overview,
    events,
    configs,
    deliveries,
    refresh,
    createConfig,
    saveConfig,
    deleteConfig,
    sendTest,
    retryDelivery,
  } = useBackofficeEventNotifier()

  const canEdit = user?.fullAccess ?? false

  const [selectedEventKey, setSelectedEventKey] = useState<BackofficeEventKey>("purchase_confirmed")
  const [selectedConfigId, setSelectedConfigId] = useState<string | null>(null)
  const [configName, setConfigName] = useState("Webhook principal")
  const [isEnabled, setIsEnabled] = useState(false)
  const [webhookUrl, setWebhookUrl] = useState("")
  const [bodyTemplate, setBodyTemplate] = useState("")
  const [signingSecret, setSigningSecret] = useState("")
  const [clearSigningSecret, setClearSigningSecret] = useState(false)

  const syncedKeyRef = useRef<string>("")
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const selectedEvent: BackofficeEventCatalogItemDto | null = useMemo(() => {
    if (events.length === 0) return null
    return events.find((item) => item.eventKey === selectedEventKey) ?? events[0] ?? null
  }, [events, selectedEventKey])

  const eventConfigs = useMemo(
    () => configs.filter((item) => item.eventKey === selectedEventKey),
    [configs, selectedEventKey]
  )

  const activeConfig: BackofficeEventNotifierConfigDto | null = useMemo(() => {
    if (selectedConfigId === NEW_DRAFT_ID) return null
    if (selectedConfigId) {
      const found = eventConfigs.find((item) => item.id === selectedConfigId)
      if (found) return found
    }
    return eventConfigs[0] ?? null
  }, [eventConfigs, selectedConfigId])

  useEffect(() => {
    if (!overview || !selectedEvent) return

    if (selectedConfigId === NEW_DRAFT_ID) {
      const draftVersion = `new:${selectedEvent.eventKey}`
      if (syncedKeyRef.current === draftVersion) return
      syncedKeyRef.current = draftVersion
      setConfigName(`Webhook ${eventConfigs.length + 1}`)
      setIsEnabled(true)
      setWebhookUrl("")
      setBodyTemplate(selectedEvent.defaultBodyTemplate)
      setSigningSecret("")
      setClearSigningSecret(false)
      return
    }

    if (activeConfig) {
      const versionKey = `${activeConfig.id ?? "legacy"}:${activeConfig.updatedAt ?? "initial"}:${activeConfig.webhookUrl}`
      if (syncedKeyRef.current === versionKey) return
      syncedKeyRef.current = versionKey
      setSelectedConfigId(activeConfig.id)
      setConfigName(activeConfig.name || "Webhook principal")
      setIsEnabled(activeConfig.isEnabled)
      setWebhookUrl(activeConfig.webhookUrl)
      setBodyTemplate(activeConfig.bodyTemplate)
      setSigningSecret("")
      setClearSigningSecret(false)
      return
    }

    const emptyVersion = `empty:${selectedEvent.eventKey}`
    if (syncedKeyRef.current === emptyVersion) return
    syncedKeyRef.current = emptyVersion
    setSelectedConfigId(null)
    setConfigName("Webhook principal")
    setIsEnabled(true)
    setWebhookUrl("")
    setBodyTemplate(selectedEvent.defaultBodyTemplate)
    setSigningSecret("")
    setClearSigningSecret(false)
  }, [overview, selectedEvent, activeConfig, selectedConfigId, eventConfigs.length])

  const activeVariables = selectedEvent?.variables ?? overview?.variables ?? []

  const preview = useMemo(
    () => renderTemplatePreview(bodyTemplate, activeVariables),
    [bodyTemplate, activeVariables]
  )

  const showDiscordPayloadWarning = useMemo(() => {
    if (!isDiscordWebhookUrl(webhookUrl) || !preview.ok) return false
    return !hasDiscordMessagePayload(preview.formatted)
  }, [webhookUrl, preview])

  function handleSelectEvent(eventKey: BackofficeEventKey) {
    setSelectedEventKey(eventKey)
    setSelectedConfigId(null)
    syncedKeyRef.current = ""
  }

  function handleSelectConfig(configId: string | null) {
    setSelectedConfigId(configId)
    syncedKeyRef.current = ""
  }

  function handleInsertVariable(key: string) {
    const token = `{{${key}}}`
    const el = textareaRef.current
    if (!el) {
      setBodyTemplate((prev) => `${prev}${token}`)
      return
    }
    const start = el.selectionStart ?? bodyTemplate.length
    const end = el.selectionEnd ?? bodyTemplate.length
    const next = `${bodyTemplate.slice(0, start)}${token}${bodyTemplate.slice(end)}`
    setBodyTemplate(next)
    requestAnimationFrame(() => {
      el.focus()
      const cursor = start + token.length
      el.setSelectionRange(cursor, cursor)
    })
  }

  async function handleSave() {
    if (!canEdit) return
    const trimmedUrl = webhookUrl.trim() || null
    const trimmedSecret = signingSecret.trim() || undefined

    const saved =
      selectedConfigId === NEW_DRAFT_ID
        ? await createConfig({
            eventKey: selectedEventKey,
            name: configName.trim() || "Webhook principal",
            isEnabled,
            webhookUrl: trimmedUrl,
            bodyTemplate,
            ...(trimmedSecret ? { signingSecret: trimmedSecret } : {}),
          })
        : await saveConfig({
            ...(activeConfig?.id ? { id: activeConfig.id } : {}),
            eventKey: selectedEventKey,
            name: configName.trim() || "Webhook principal",
            isEnabled,
            webhookUrl: trimmedUrl,
            bodyTemplate,
            ...(trimmedSecret ? { signingSecret: trimmedSecret } : {}),
            ...(clearSigningSecret ? { clearSigningSecret: true } : {}),
          })

    if (saved) {
      syncedKeyRef.current = ""
      setSelectedConfigId(saved.id)
      setSigningSecret("")
      setClearSigningSecret(false)
    }
  }

  async function handleDelete() {
    if (!canEdit || !activeConfig?.id) return
    const ok = await deleteConfig(activeConfig.id)
    if (ok) {
      syncedKeyRef.current = ""
      setSelectedConfigId(null)
    }
  }

  async function handleTest() {
    if (!canEdit) return
    await sendTest({
      ...(activeConfig?.id ? { configId: activeConfig.id } : {}),
      eventKey: selectedEventKey,
      configName: configName.trim() || undefined,
      webhookUrl: webhookUrl.trim() || undefined,
      bodyTemplate,
      ...(signingSecret.trim() ? { signingSecret: signingSecret.trim() } : {}),
    })
  }

  if (isLoading && !overview) {
    return (
      <div className="flex w-full flex-col gap-4 p-4">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    )
  }

  if (error && !overview) {
    return (
      <div className="p-4">
        <Alert variant="destructive">
          <ShieldAlert className="size-4" />
          <AlertTitle>Erro ao carregar central de notificações</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col gap-6 p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <BellRing className="size-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight">Central de notificações</h1>
            <Badge variant={isEnabled ? "default" : "secondary"}>
              {isEnabled ? "Ativo" : "Pausado"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Gerencie webhooks de saída para múltiplos eventos do Backoffice (vendas, oportunidades, cadastros e erros).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 sm:min-h-9"
            disabled={!canEdit || isTesting || !webhookUrl.trim() || !preview.ok}
            onClick={handleTest}
          >
            <Send data-icon="inline-start" />
            {isTesting ? "Enviando teste..." : "Enviar teste"}
          </Button>
          <Button
            type="button"
            className="min-h-11 sm:min-h-9"
            disabled={!canEdit || isSaving || !preview.ok}
            onClick={handleSave}
          >
            <Save data-icon="inline-start" />
            {isSaving ? "Salvando..." : "Salvar configuração"}
          </Button>
        </div>
      </div>

      {!canEdit ? (
        <Alert>
          <ShieldAlert className="size-4" />
          <AlertTitle>Modo somente leitura</AlertTitle>
          <AlertDescription>
            Apenas administradores com acesso completo podem alterar webhooks, templates ou disparar testes.
          </AlertDescription>
        </Alert>
      ) : null}

      {events.length > 0 ? (
        <section className="space-y-4">
          <Separator />
          <div className="space-y-1">
            <h2 className="text-base font-semibold tracking-tight">Eventos do Backoffice</h2>
            <p className="text-sm text-muted-foreground">
              Selecione o evento para configurar um ou mais webhooks de destino.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {events.map((ev) => {
              const count = configs.filter((c) => c.eventKey === ev.eventKey && c.isEnabled).length
              const isSelected = ev.eventKey === selectedEventKey
              return (
                <Button
                  key={ev.eventKey}
                  type="button"
                  variant={isSelected ? "default" : "outline"}
                  size="sm"
                  className="min-h-11 sm:min-h-8"
                  onClick={() => handleSelectEvent(ev.eventKey)}
                >
                  {ev.label}
                  <Badge
                    variant={isSelected ? "secondary" : "outline"}
                    className="ml-2 px-1.5 py-0 text-xs"
                  >
                    {count}
                  </Badge>
                </Button>
              )
            })}
          </div>

          {selectedEvent ? (
            <p className="text-xs text-muted-foreground">{selectedEvent.description}</p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {eventConfigs.map((cfg) => {
                const isCurrent = selectedConfigId !== NEW_DRAFT_ID && activeConfig?.id === cfg.id
                return (
                  <Button
                    key={cfg.id ?? cfg.name}
                    type="button"
                    variant={isCurrent ? "secondary" : "outline"}
                    size="sm"
                    className="min-h-11 sm:min-h-8"
                    onClick={() => handleSelectConfig(cfg.id)}
                  >
                    <span
                      className={`mr-2 inline-block size-2 rounded-full ${
                        cfg.isEnabled ? "bg-emerald-500" : "bg-muted-foreground/40"
                      }`}
                    />
                    {cfg.name}
                  </Button>
                )
              })}
              {canEdit ? (
                <Button
                  type="button"
                  variant={selectedConfigId === NEW_DRAFT_ID ? "secondary" : "outline"}
                  size="sm"
                  className="min-h-11 sm:min-h-8"
                  onClick={() => handleSelectConfig(NEW_DRAFT_ID)}
                >
                  <Plus data-icon="inline-start" />
                  Adicionar webhook
                </Button>
              ) : null}
            </div>

            {canEdit && activeConfig?.id && selectedConfigId !== NEW_DRAFT_ID ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 text-destructive hover:text-destructive sm:min-h-8"
                disabled={isDeleting}
                onClick={handleDelete}
              >
                <Trash2 data-icon="inline-start" />
                {isDeleting ? "Removendo..." : "Remover webhook"}
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      <Separator />

      <section className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="min-w-0 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold tracking-tight">Destino do webhook</h2>
            <p className="text-sm text-muted-foreground">
              Configure a URL que receberá um POST JSON sempre que este evento ocorrer.
            </p>
          </div>
          <FieldGroup>
            <Field orientation="horizontal" className="items-center justify-between gap-4 rounded-lg border p-3">
              <div className="space-y-0.5">
                <FieldLabel htmlFor="notifier-enabled">
                  Ativar disparo para {selectedEvent?.label.toLowerCase() ?? "este evento"}
                </FieldLabel>
                <FieldDescription>
                  Um mesmo evento pode disparar simultaneamente para todos os webhooks ativos.
                </FieldDescription>
              </div>
              <Button
                id="notifier-enabled"
                type="button"
                role="switch"
                aria-checked={isEnabled}
                aria-label="Ativar disparo do webhook"
                variant={isEnabled ? "default" : "outline"}
                className="min-h-11 min-w-24 shrink-0 sm:min-h-9"
                disabled={!canEdit}
                onClick={() => setIsEnabled((prev) => !prev)}
              >
                {isEnabled ? "Ativado" : "Desativado"}
              </Button>
            </Field>

            {webhookUrl.trim() && !isEnabled ? (
              <Alert>
                <ShieldAlert className="size-4" />
                <AlertTitle>Webhook pausado para eventos reais</AlertTitle>
                <AlertDescription>
                  O botão &quot;Enviar teste&quot; continua funcionando mesmo pausado, mas compras e
                  eventos reais só serão disparados quando a chave acima estiver em{" "}
                  <strong>Ativado</strong> e salva.
                </AlertDescription>
              </Alert>
            ) : null}

            <Field>
              <FieldLabel htmlFor="notifier-webhook-name">Nome identificador</FieldLabel>
              <Input
                id="notifier-webhook-name"
                type="text"
                placeholder="Ex.: Discord Vendas, Slack #oportunidades"
                value={configName}
                disabled={!canEdit}
                onChange={(e) => setConfigName(e.target.value)}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="notifier-webhook-url">URL do webhook</FieldLabel>
              <Input
                id="notifier-webhook-url"
                type="url"
                placeholder="https://seu-servidor.com/webhook"
                value={webhookUrl}
                disabled={!canEdit}
                onChange={(e) => setWebhookUrl(e.target.value)}
              />
              <FieldDescription>
                Aceita qualquer URL pública HTTPS configurada aqui (bloqueia apenas endereços de rede privada).
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="notifier-signing-secret">Segredo de assinatura HMAC (opcional)</FieldLabel>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  id="notifier-signing-secret"
                  type="password"
                  placeholder={
                    activeConfig?.hasSigningSecret && !clearSigningSecret
                      ? `Configurado (${activeConfig.signingSecretPreview ?? "****"}) — preencha para substituir`
                      : "Opcional: usado no cabeçalho X-Corretor-Studio-Signature"
                  }
                  value={signingSecret}
                  disabled={!canEdit}
                  onChange={(e) => {
                    setSigningSecret(e.target.value)
                    if (e.target.value) setClearSigningSecret(false)
                  }}
                />
                {activeConfig?.hasSigningSecret && !clearSigningSecret && canEdit ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 sm:min-h-9"
                    onClick={() => {
                      setSigningSecret("")
                      setClearSigningSecret(true)
                    }}
                  >
                    Remover segredo
                  </Button>
                ) : null}
              </div>
              {clearSigningSecret ? (
                <FieldDescription>O segredo será removido ao salvar.</FieldDescription>
              ) : null}
            </Field>
          </FieldGroup>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-base font-semibold tracking-tight">Corpo da mensagem (JSON)</h2>
              <p className="text-sm text-muted-foreground">
                Edite o JSON enviado no webhook e clique nas variáveis para inseri-las no texto.
              </p>
            </div>
            {canEdit && selectedEvent ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 sm:min-h-8"
                  onClick={() => setBodyTemplate(selectedEvent.discordBodyTemplate)}
                >
                  Modelo Discord
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 sm:min-h-8"
                  onClick={() => setBodyTemplate(selectedEvent.slackBodyTemplate)}
                >
                  Modelo Slack
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 sm:min-h-8"
                  onClick={() => setBodyTemplate(selectedEvent.defaultBodyTemplate)}
                >
                  <RotateCcw data-icon="inline-start" />
                  Restaurar padrão
                </Button>
              </div>
            ) : null}
          </div>

          {showDiscordPayloadWarning ? (
            <Alert variant="destructive">
              <ShieldAlert className="size-4" />
              <AlertTitle>Payload incompatível com Discord (HTTP 400)</AlertTitle>
              <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Webhooks do Discord exigem os campos <code className="font-mono">content</code> ou{" "}
                  <code className="font-mono">embeds</code> no JSON. O modelo genérico padrão é rejeitado com HTTP 400.
                </span>
                {selectedEvent?.discordBodyTemplate && canEdit ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 shrink-0 sm:min-h-8"
                    onClick={() => setBodyTemplate(selectedEvent.discordBodyTemplate)}
                  >
                    Aplicar modelo Discord
                  </Button>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Variáveis disponíveis</p>
            <div className="flex flex-wrap gap-1.5">
              {activeVariables.map((variable) => (
                <Button
                  key={variable.key}
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-auto min-h-11 font-mono text-xs sm:h-7 sm:min-h-7"
                  disabled={!canEdit}
                  title={`${variable.label} — Ex.: ${variable.example}`}
                  onClick={() => handleInsertVariable(variable.key)}
                >
                  {`{{${variable.key}}}`}
                </Button>
              ))}
            </div>
          </div>

          <Tabs defaultValue="editor" className="w-full">
            <TabsList className="h-auto">
              <TabsTrigger value="editor" className="min-h-11 sm:min-h-7">Editor do corpo</TabsTrigger>
              <TabsTrigger value="preview" className="min-h-11 sm:min-h-7">Preview renderizado</TabsTrigger>
            </TabsList>
            <TabsContent value="editor" className="mt-3 space-y-2">
              <Field>
                <FieldLabel htmlFor="notifier-body-template">Template JSON</FieldLabel>
                <Textarea
                  ref={textareaRef}
                  id="notifier-body-template"
                  rows={12}
                  className="font-mono text-xs"
                  value={bodyTemplate}
                  disabled={!canEdit}
                  onChange={(e) => setBodyTemplate(e.target.value)}
                />
                {!preview.ok ? (
                  <p className="text-xs font-medium text-destructive">{preview.error}</p>
                ) : (
                  <FieldDescription>JSON válido pronto para envio.</FieldDescription>
                )}
              </Field>
            </TabsContent>
            <TabsContent value="preview" className="mt-3">
              {preview.ok ? (
                <pre className="max-h-80 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">
                  {preview.formatted}
                </pre>
              ) : (
                <Alert variant="destructive">
                  <AlertTitle>Template inválido</AlertTitle>
                  <AlertDescription>{preview.error}</AlertDescription>
                </Alert>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </section>

      <Separator />

      <EventNotifierDeliveriesCard
        deliveries={deliveries}
        events={events}
        canEdit={canEdit}
        retryingId={retryingId}
        isRefreshing={isRefreshing}
        onRetry={retryDelivery}
        onRefresh={() => {
          void refresh()
        }}
      />
    </div>
  )
}
