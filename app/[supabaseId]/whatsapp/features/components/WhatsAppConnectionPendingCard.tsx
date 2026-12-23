"use client"

import Link from "next/link"
import { QrCode, WifiOff } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { GlowHoverCard } from "@/components/smoothui/glow-hover-card"
import { resolveWhatsAppDisconnectReason } from "@/lib/whatsapp-studio/disconnect-reason"
import type { WhatsAppConnectionStatus } from "../context/WhatsAppStudioTypes"

interface WhatsAppConnectionPendingCardProps {
  supabaseId: string
  isMaster: boolean
  status: WhatsAppConnectionStatus | null
  isEnabled: boolean
  disconnectedReason?: string | null
}

function resolvePendingCopy(
  status: WhatsAppConnectionStatus | null,
  isEnabled: boolean,
): { badge: string; title: string; description: string } {
  if (status === "connected" && !isEnabled) {
    return {
      badge: "Pausado",
      title: "WhatsApp Studio pausado no time",
      description:
        "O atendimento pelo WhatsApp está temporariamente desativado nas configurações do time.",
    }
  }
  if (status === "connecting") {
    return {
      badge: "Aguardando QR Code",
      title: "Conexão do WhatsApp pendente",
      description:
        "A leitura do QR Code ainda não foi concluída. O atendimento será liberado assim que o aparelho conectar.",
    }
  }
  if (status === "logged_out" || status === "disconnected" || status === "qrcode_timeout") {
    return {
      badge: "Desconectado",
      title: "WhatsApp desconectado — conexão pendente",
      description:
        "A sessão do WhatsApp foi encerrada. É necessário reconectar o número via QR Code para retomar o atendimento do time.",
    }
  }
  return {
    badge: "Conexão pendente",
    title: "Conecte o WhatsApp do time para começar",
    description:
      "Ainda não há um número conectado ao WhatsApp Studio. Conclua o pareamento via QR Code para liberar as conversas.",
  }
}

export function WhatsAppConnectionPendingCard({
  supabaseId,
  isMaster,
  status,
  isEnabled,
  disconnectedReason,
}: WhatsAppConnectionPendingCardProps) {
  const copy = resolvePendingCopy(status, isEnabled)
  const reasonCopy = resolveWhatsAppDisconnectReason(disconnectedReason, status)
  const reconnectHref = `/${supabaseId}/whatsapp/configuracoes`

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-4 md:p-8">
      <GlowHoverCard className="w-full max-w-xl rounded-2xl border bg-card p-6 md:p-8">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-warning/10 text-warning">
            <WifiOff aria-hidden="true" className="h-5 w-5" />
          </div>
          <Badge variant="secondary">{copy.badge}</Badge>
        </div>

        <h2 className="font-heading text-xl font-bold tracking-tight md:text-2xl">
          {copy.title}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">{copy.description}</p>

        {reasonCopy ? (
          <p className="mt-3 rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            Motivo: {reasonCopy}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {isMaster ? (
            <Button type="button" asChild className="min-h-11 w-full gap-2 sm:w-auto">
              <Link href={reconnectHref}>
                <QrCode aria-hidden="true" className="h-4 w-4" />
                Reconectar WhatsApp
              </Link>
            </Button>
          ) : (
            <p className="text-sm font-medium text-muted-foreground">
              Solicite ao Master da conta que reconecte o WhatsApp nas configurações para liberar
              o acesso.
            </p>
          )}
        </div>
      </GlowHoverCard>
    </div>
  )
}
