"use client"

import { KeyRound, ShieldCheck, AlertTriangle, CheckCircle2 } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert"
import { Badge } from "@/components/reui/badge"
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
              <ShieldCheck className="h-5 w-5 text-emerald-500" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-amber-500" />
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
              <strong className="text-foreground">Integrações → Chaves de API → Chave da conta</strong>{" "}
              (ou <strong className="text-foreground">Minha Conta → Perfil → Chave de API</strong>).
              Não use chaves <code className="rounded bg-muted px-1 py-0.5">pk_live_...</code>{" "}
              (Publishable Keys servem apenas para o onboarding da API Oficial no frontend).
            </p>
            {hasPkLiveApiKey ? (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Chave inválida para este campo</AlertTitle>
                <AlertDescription>
                  Chaves <code className="font-mono">pk_live_...</code> não autenticam a API REST
                  da D-API. Copie a <strong>Chave da conta</strong> na seção superior da tela{" "}
                  <strong>Chaves de API</strong>.
                </AlertDescription>
              </Alert>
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
                segredo completo começa com <code className="rounded bg-muted px-1 py-0.5">whsec_</code>.
                Salve aqui antes de ativar na D-API; ao trocar por um novo, o anterior continua aceito
                até você encerrar a rotação.
              </p>
              {hasPkLiveWebhookSecret ? (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Segredo inválido para este campo</AlertTitle>
                  <AlertDescription>
                    Chaves <code className="font-mono">pk_live_...</code> não são segredos HMAC de
                    webhook. Use o segredo <code className="font-mono">whsec_...</code> exibido em{" "}
                    <strong>Integrações → Webhooks</strong>.
                  </AlertDescription>
                </Alert>
              ) : null}
            </div>

            {config?.hasPreviousWebhookSecret ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-foreground">
                    Rotação de segredo em andamento
                  </p>
                  <p className="text-xs text-muted-foreground">
                    O segredo anterior ainda é aceito para não perder webhooks em voo. Clique ao lado
                    assim que confirmar que os novos eventos estão chegando com o segredo atual.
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
              <Alert>
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <AlertTitle>Rotação encerrada ({rotationEndedAt})</AlertTitle>
                <AlertDescription>
                  O segredo anterior foi removido. Apenas o segredo atual (
                  <code className="font-mono">{config?.maskedWebhookSecret ?? "configurado"}</code>) é
                  aceito nos webhooks da D-API.
                </AlertDescription>
              </Alert>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <KeyRound className="h-3.5 w-3.5" />O token nunca é reexibido em texto puro após salvo.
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
