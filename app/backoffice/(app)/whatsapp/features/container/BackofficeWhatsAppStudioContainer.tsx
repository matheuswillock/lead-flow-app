"use client"

import { KeyRound, ShieldCheck, AlertTriangle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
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
    handleSave,
    handleEndSecretRotation,
  } = useBackofficeWhatsAppStudioContext()

  const sourceLabel = describeSource(config?.source)
  const webhookSourceLabel = describeSource(config?.webhookSecretSource)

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

        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <FloatInput
            label="Token da D-API (Authorization)"
            value={apiKeyInput}
            onChange={setApiKeyInput}
            placeholder={
              config?.hasApiKey
                ? "Deixe em branco para manter o token atual"
                : "Cole aqui sua API Key da D-API"
            }
          />

          <FloatInput
            label="URL base da D-API"
            value={baseUrlInput}
            onChange={setBaseUrlInput}
            placeholder="https://api.d-api.cloud"
          />

          <div className="flex flex-col gap-3 border-t pt-4">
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

            <FloatInput
              label="Segredo do webhook (whsec_...)"
              value={webhookSecretInput}
              onChange={setWebhookSecretInput}
              placeholder={
                config?.hasWebhookSecret
                  ? "Deixe em branco para manter o segredo atual"
                  : "Cole o segredo exibido ao ativar a assinatura na D-API"
              }
            />

            <p className="text-xs text-muted-foreground">
              Salve o segredo aqui antes de ativar a assinatura no painel da D-API. Ao trocar por um
              novo, o anterior continua aceito até você encerrar a rotação.
            </p>

            {config?.hasPreviousWebhookSecret ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  Rotação em andamento: o segredo anterior ainda é aceito.
                </span>
                <SmoothButton
                  type="button"
                  disabled={isSaving || isLoading}
                  onClick={() => void handleEndSecretRotation()}
                  className="min-h-11"
                >
                  Encerrar rotação
                </SmoothButton>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <KeyRound className="h-3.5 w-3.5" />O token nunca é reexibido em texto puro após salvo.
            </span>

            <SmoothButton type="submit" disabled={isSaving || isLoading} className="min-h-11">
              {isSaving ? "Salvando..." : "Salvar configuração"}
            </SmoothButton>
          </div>
        </form>
      </GlowHoverCard>
    </div>
  )
}
