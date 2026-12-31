"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, LoaderCircle, QrCode, RefreshCw, ShieldAlert, Unplug } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/reui/alert-dialog"
import ButtonCopy from "@/components/smoothui/button-copy"
import ContentSkeleton from "@/components/smoothui/content-skeleton"
import MorphToggle from "@/components/smoothui/morph-toggle"
import SmoothButton from "@/components/smoothui/smooth-button"
import AnimatedStepper from "@/components/ui/smoothui/animated-stepper"
import { useWhatsAppStudioContext } from "../../../features/context/WhatsAppStudioContext"
import { WhatsAppPaywallCard } from "../../../features/components/WhatsAppPaywallCard"
import { ConnectionStatusIcon } from "../../../features/components/ConnectionStatusIcon"

const QR_STEPS = [
  { label: "Abra o WhatsApp", description: "No celular do número que atenderá o time" },
  { label: "Aparelhos conectados", description: "Toque em Conectar um aparelho" },
  { label: "Escaneie o QR Code", description: "Aponte a câmera para o código ao lado" },
]

export function WhatsAppSettingsContainer() {
  const [isDisconnectDialogOpen, setIsDisconnectDialogOpen] = useState(false)
  const {
    supabaseId,
    currentUser,
    connectionState,
    isLoadingConnection,
    isMutatingConnection,
    pendingConnectionAction,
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
      <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4 md:p-6">
        <Button type="button" variant="outline" asChild className="min-h-11 self-start">
          <Link href={`/${supabaseId}/whatsapp`}><ArrowLeft className="size-4" />Ir para conversas</Link>
        </Button>
        <WhatsAppPaywallCard
          isMaster={Boolean(currentUser?.isMaster)}
          isStartingCheckout={isStartingCheckout}
          addonOffer={connectionState?.addonOffer}
          onStartCheckout={handleStartAddonCheckout}
        />
      </div>
    )
  }

  if (!connectionState.canManage) {
    return (
      <div className="mx-auto max-w-xl p-4 md:p-8">
        <div className="rounded-2xl border bg-card p-6 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-amber-500" />
          <h1 className="mt-3 font-heading text-lg font-semibold">Acesso restrito</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Apenas o Master da conta ou um Manager com delegação pode configurar o WhatsApp Studio
            do time.
          </p>
          <Button type="button" variant="outline" asChild className="mt-4 min-h-11">
            <Link href={`/${supabaseId}/whatsapp`}>Voltar para conversas</Link>
          </Button>
        </div>
      </div>
    )
  }

  const connection = connectionState.connection
  const status = connection?.status ?? "disconnected"

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-start gap-4">
        <Button type="button" variant="outline" asChild className="min-h-11 gap-1.5">
          <Link href={`/${supabaseId}/whatsapp`}>
            <ArrowLeft className="h-4 w-4" />
            Ir para conversas
          </Link>
        </Button>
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

      </div>

      <div className="space-y-8">
        {status === "connected" ? (
          <div className="space-y-8">
            <section className="flex flex-wrap items-center justify-between gap-4">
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
            </section>
            <section className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <ConnectionStatusIcon isConnected phoneNumber={connection?.phoneNumber ?? null} />
                <div>
                  <p className="font-semibold">
                    {connection?.displayName || "WhatsApp conectado"}
                  </p>
                  <div className="flex items-center gap-1 text-sm text-muted-foreground">
                    <span className="tabular-nums">
                      {connection?.phoneNumber ? `+${connection.phoneNumber}` : "Número ativo"}
                    </span>
                    {connection?.phoneNumber ? (
                      <ButtonCopy
                        size="compact"
                        label="Copiar telefone"
                        onCopy={() => navigator.clipboard.writeText(`+${connection.phoneNumber}`)}
                      />
                    ) : null}
                  </div>
                </div>
              </div>
            </section>

            <div className="flex justify-end">
              <Button
                type="button"
                variant="destructive"
                disabled={isMutatingConnection}
                onClick={() => setIsDisconnectDialogOpen(true)}
                className="min-h-11 gap-1.5"
              >
                {pendingConnectionAction === "disconnect" ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" /> : <Unplug className="size-4" />}
                Desconectar número
              </Button>
            </div>
          </div>
        ) : status === "connecting" ? (
          <div className="grid gap-6 md:grid-cols-[260px_1fr]">
            <div className="flex flex-col items-center justify-center p-2">
              <div className="whatsapp-qr-neon">
                {connection?.qrCodeImage ? (
                  <img
                    src={connection.qrCodeImage}
                    alt="QR Code para conectar WhatsApp"
                    className="h-52 w-52 rounded-xl bg-white object-contain p-2"
                  />
                ) : (
                  <ContentSkeleton loading className="h-52 w-52 rounded-xl" />
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isMutatingConnection}
                onClick={() => void handleConnect()}
                className="mt-3 min-h-11 gap-1.5"
              >
                {pendingConnectionAction === "connect" ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" /> : <RefreshCw className="size-4" />}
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
              {pendingConnectionAction === "connect" ? <><LoaderCircle className="mr-2 size-4 animate-spin motion-reduce:animate-none" /> Conectando...</> : status === "qrcode_timeout" ? "Gerar novo QR Code" : "Conectar via QR Code"}
            </SmoothButton>
          </div>
        )}
        <AlertDialog
          open={isDisconnectDialogOpen}
          onOpenChange={(open) => {
            if (!isMutatingConnection) setIsDisconnectDialogOpen(open)
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Desconectar número?</AlertDialogTitle>
              <AlertDialogDescription>
                O número será desconectado do atendimento compartilhado. Para retomar o atendimento,
                será necessário conectá-lo novamente.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isMutatingConnection}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                disabled={isMutatingConnection}
                onClick={(event) => {
                  event.preventDefault()
                  setIsDisconnectDialogOpen(false)
                  void handleDisconnect()
                }}
              >
                Desconectar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  )
}
