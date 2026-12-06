"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { BellRing, RotateCcw, Save, Send, ShieldAlert } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useBackofficeUser } from "@/app/backoffice/context/BackofficeUserContext"
import { EventNotifierDeliveriesCard } from "../components/EventNotifierDeliveriesCard"
import { useBackofficeEventNotifier } from "../context/BackofficeEventNotifierHook"
import { renderTemplatePreview } from "../utils/renderTemplatePreview"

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
    isTesting,
    retryingId,
    overview,
    variables,
    deliveries,
    refresh,
    saveConfig,
    sendTest,
    retryDelivery,
  } = useBackofficeEventNotifier()

  const canEdit = user?.fullAccess ?? false

  const [isEnabled, setIsEnabled] = useState(false)
  const [webhookUrl, setWebhookUrl] = useState("")
  const [bodyTemplate, setBodyTemplate] = useState("")
  const [signingSecret, setSigningSecret] = useState("")
  const [clearSigningSecret, setClearSigningSecret] = useState(false)
  const syncedUpdatedAtRef = useRef<string | null | undefined>(undefined)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (!overview) return
    const versionKey = `${overview.config.updatedAt ?? "initial"}:${overview.config.webhookUrl}`
    if (syncedUpdatedAtRef.current === versionKey) return
    syncedUpdatedAtRef.current = versionKey
    setIsEnabled(overview.config.isEnabled)
    setWebhookUrl(overview.config.webhookUrl)
    setBodyTemplate(overview.config.bodyTemplate)
    setSigningSecret("")
    setClearSigningSecret(false)
  }, [overview])

  const preview = useMemo(
    () => renderTemplatePreview(bodyTemplate, variables),
    [bodyTemplate, variables]
  )

  const showDiscordPayloadWarning = useMemo(() => {
    if (!isDiscordWebhookUrl(webhookUrl) || !preview.ok) return false
    return !hasDiscordMessagePayload(preview.formatted)
  }, [webhookUrl, preview])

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
    const ok = await saveConfig({
      isEnabled,
      webhookUrl: webhookUrl.trim() || null,
      bodyTemplate,
      ...(signingSecret.trim() ? { signingSecret: signingSecret.trim() } : {}),
      ...(clearSigningSecret ? { clearSigningSecret: true } : {}),
    })
    if (ok) {
      setSigningSecret("")
      setClearSigningSecret(false)
    }
  }

  async function handleTest() {
    if (!canEdit) return
    await sendTest({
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
          <AlertTitle>Erro ao carregar notificador</AlertTitle>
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
            <h1 className="text-2xl font-semibold tracking-tight">
              Notificador de compras confirmadas
            </h1>
            <Badge variant={isEnabled ? "default" : "secondary"}>
              {isEnabled ? "Ativo" : "Pausado"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Exclusivo para vendas do Corretor Studio (novas vendas, renovações e adesões).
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
            Apenas administradores com acesso completo podem alterar a URL, o corpo da mensagem ou disparar testes.
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Destino do webhook</CardTitle>
          <CardDescription>
            Configure a URL que receberá um POST JSON sempre que uma venda do Corretor Studio for confirmada.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field orientation="horizontal" className="items-center justify-between gap-4 rounded-lg border p-3">
              <div className="space-y-0.5">
                <FieldLabel htmlFor="notifier-enabled">Ativar disparo para compra confirmada</FieldLabel>
                <FieldDescription>
                  Quando ativo, novas vendas, renovações de assinatura e adesões pagas disparam o webhook.
                </FieldDescription>
              </div>
              <Button
                id="notifier-enabled"
                type="button"
                role="switch"
                aria-checked={isEnabled}
                aria-label="Ativar disparo para compra confirmada"
                variant={isEnabled ? "default" : "outline"}
                className="min-h-11 min-w-24 shrink-0 sm:min-h-9"
                disabled={!canEdit}
                onClick={() => setIsEnabled((prev) => !prev)}
              >
                {isEnabled ? "Ativado" : "Desativado"}
              </Button>
            </Field>

            <Field>
              <FieldLabel htmlFor="notifier-webhook-url">URL do webhook</FieldLabel>
              <Input
                id="notifier-webhook-url"
                type="url"
                placeholder="https://seu-servidor.com/webhook/compra-confirmada"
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
                    overview?.config.hasSigningSecret && !clearSigningSecret
                      ? `Configurado (${overview.config.signingSecretPreview ?? "****"}) — preencha para substituir`
                      : "Opcional: usado no cabeçalho X-Corretor-Studio-Signature"
                  }
                  value={signingSecret}
                  disabled={!canEdit}
                  onChange={(e) => {
                    setSigningSecret(e.target.value)
                    if (e.target.value) setClearSigningSecret(false)
                  }}
                />
                {overview?.config.hasSigningSecret && !clearSigningSecret && canEdit ? (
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <CardTitle>Corpo da mensagem (JSON)</CardTitle>
            <CardDescription>
              Edite o JSON enviado no webhook e clique nas variáveis para inseri-las no texto.
            </CardDescription>
          </div>
          {canEdit && (overview?.discordBodyTemplate || overview?.defaultBodyTemplate) ? (
            <div className="flex flex-wrap items-center gap-2">
              {overview?.discordBodyTemplate ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 sm:min-h-8"
                  onClick={() => setBodyTemplate(overview.discordBodyTemplate)}
                >
                  Modelo Discord
                </Button>
              ) : null}
              {overview?.defaultBodyTemplate ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 sm:min-h-8"
                  onClick={() => setBodyTemplate(overview.defaultBodyTemplate)}
                >
                  <RotateCcw data-icon="inline-start" />
                  Restaurar padrão
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {showDiscordPayloadWarning ? (
            <Alert variant="destructive">
              <ShieldAlert className="size-4" />
              <AlertTitle>Payload incompatível com Discord (HTTP 400)</AlertTitle>
              <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Webhooks do Discord exigem os campos <code className="font-mono">content</code> ou{" "}
                  <code className="font-mono">embeds</code> no JSON. O modelo genérico padrão é rejeitado com HTTP 400.
                </span>
                {overview?.discordBodyTemplate && canEdit ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 shrink-0 sm:min-h-8"
                    onClick={() => setBodyTemplate(overview.discordBodyTemplate)}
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
              {variables.map((variable) => (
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

          <Separator />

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
                  rows={14}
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
                <pre className="max-h-96 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">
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
        </CardContent>
      </Card>

      <EventNotifierDeliveriesCard
        deliveries={deliveries}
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
