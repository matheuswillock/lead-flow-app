"use client"

import Link from "next/link"
import { ArrowLeft, QrCode, RefreshCw, ShieldAlert, Unplug, Wifi } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import ButtonCopy from "@/components/smoothui/button-copy"
import ContentSkeleton from "@/components/smoothui/content-skeleton"
import { GlowHoverCard } from "@/components/smoothui/glow-hover-card"
import MorphToggle from "@/components/smoothui/morph-toggle"
import SmoothButton from "@/components/smoothui/smooth-button"
import AnimatedStepper from "@/components/ui/smoothui/animated-stepper"
import { useWhatsAppStudioContext } from "../../../features/context/WhatsAppStudioContext"
import { WhatsAppPaywallCard } from "../../../features/components/WhatsAppPaywallCard"

const QR_STEPS = [
  { label: "Abra o WhatsApp", description: "No celular do número que atenderá o time" },
  { label: "Aparelhos conectados", description: "Toque em Conectar um aparelho" },
  { label: "Escaneie o QR Code", description: "Aponte a câmera para o código ao lado" },
]

export function WhatsAppSettingsContainer() {
  const {
    supabaseId,
    currentUser,
    connectionState,
    isLoadingConnection,
    isMutatingConnection,
    isStartingCheckout,
    handleStartAddonCheckout,
    handleConnect,
    handleDisconnect,
    handleToggleEnabled,
  } = useWhatsAppStudioContext()

  if (isLoadingConnection) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
        <ContentSkeleton loading className="h-12 w-64 rounded-xl" />
        <ContentSkeleton loading className="h-72 w-full rounded-2xl" />
      </div>
    )
  }

  if (!connectionState?.hasAddonAccess) {
    return (
      <WhatsAppPaywallCard
        isMaster={Boolean(currentUser?.isMaster)}
        isStartingCheckout={isStartingCheckout}
        onStartCheckout={handleStartAddonCheckout}
      />
    )
  }

  if (!connectionState.canManage) {
    return (
      <div className="mx-auto max-w-xl p-4 md:p-8">
        <GlowHoverCard className="rounded-2xl border bg-card p-6 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-amber-500" />
          <h1 className="mt-3 font-heading text-lg font-semibold">Acesso restrito</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Apenas o Master da conta ou um Manager com delegação pode configurar o WhatsApp Studio
            do time.
          </p>
          <Button type="button" variant="outline" asChild className="mt-4 min-h-11">
            <Link href={`/${supabaseId}/whatsapp`}>Voltar para conversas</Link>
          </Button>
        </GlowHoverCard>
      </div>
    )
  }

  const connection = connectionState.connection
  const status = connection?.status ?? "disconnected"

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading text-2xl font-bold tracking-tight">
              Configurações do WhatsApp Studio
            </h1>
            <Badge variant="secondary">Beta</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Conecte 1 número via QR Code para compartilhar o atendimento com todo o time.
          </p>
        </div>

        <Button type="button" variant="outline" asChild className="min-h-11 gap-1.5">
          <Link href={`/${supabaseId}/whatsapp`}>
            <ArrowLeft className="h-4 w-4" />
            Ir para conversas
          </Link>
        </Button>
      </div>

      <GlowHoverCard className="rounded-2xl border bg-card p-6">
        {status === "connected" ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                  <Wifi className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold">
                    {connection?.displayName || "WhatsApp conectado"}
                  </p>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span className="tabular-nums">
                      {connection?.phoneNumber ? `+${connection.phoneNumber}` : "Número ativo"}
                    </span>
                    {connection?.phoneNumber ? (
                      <ButtonCopy
                        onCopy={() => {
                          void navigator.clipboard.writeText(`+${connection.phoneNumber}`)
                        }}
                      />
                    ) : null}
                  </div>
                </div>
              </div>

              <Badge className="bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400">
                Conectado
              </Badge>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">WhatsApp ativo para o time</p>
                <p className="text-xs text-muted-foreground">
                  Desative temporariamente para pausar envios sem perder o pareamento.
                </p>
              </div>
              <MorphToggle
                checked={Boolean(connection?.isEnabled)}
                disabled={isMutatingConnection}
                label="WhatsApp ativo para o time"
                onChange={(checked) => void handleToggleEnabled(checked)}
              />
            </div>

            <div className="flex justify-end border-t pt-4">
              <Button
                type="button"
                variant="destructive"
                disabled={isMutatingConnection}
                onClick={() => void handleDisconnect()}
                className="min-h-11 gap-1.5"
              >
                <Unplug className="h-4 w-4" />
                Desconectar número
              </Button>
            </div>
          </div>
        ) : status === "connecting" ? (
          <div className="grid gap-6 md:grid-cols-[260px_1fr]">
            <div className="flex flex-col items-center justify-center rounded-xl border bg-background p-4">
              {connection?.qrCodeImage ? (
                <img
                  src={connection.qrCodeImage}
                  alt="QR Code para conectar WhatsApp"
                  className="h-52 w-52 rounded-lg object-contain"
                />
              ) : (
                <ContentSkeleton loading className="h-52 w-52 rounded-lg" />
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isMutatingConnection}
                onClick={() => void handleConnect()}
                className="mt-3 min-h-11 gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Atualizar QR Code
              </Button>
            </div>

            <div className="flex flex-col justify-between gap-4">
              <AnimatedStepper steps={QR_STEPS} currentStep={2} variant="vertical" />
              <p className="text-xs text-muted-foreground">
                Aguardando leitura do QR Code. Esta tela atualiza automaticamente assim que o
                aparelho conectar.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <QrCode className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold">
                  {status === "qrcode_timeout"
                    ? "QR Code expirado"
                    : "Nenhum número conectado no momento"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {status === "qrcode_timeout"
                    ? "O tempo do QR Code expirou. Gere um novo código para parear o aparelho."
                    : "Clique ao lado para gerar o QR Code e conectar o WhatsApp do time."}
                </p>
              </div>
            </div>

            <SmoothButton
              type="button"
              disabled={isMutatingConnection}
              onClick={() => void handleConnect()}
              className="min-h-11 w-full shrink-0 sm:w-auto"
            >
              {status === "qrcode_timeout" ? "Gerar novo QR Code" : "Conectar via QR Code"}
            </SmoothButton>
          </div>
        )}
      </GlowHoverCard>
    </div>
  )
}
