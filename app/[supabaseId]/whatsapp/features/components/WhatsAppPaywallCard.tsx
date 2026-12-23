"use client"

import { MessageCircle, Sparkles } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { GlowHoverCard } from "@/components/smoothui/glow-hover-card"
import SmoothButton from "@/components/smoothui/smooth-button"

interface WhatsAppPaywallCardProps {
  isMaster: boolean
  isStartingCheckout: boolean
  onStartCheckout: () => void
}

export function WhatsAppPaywallCard({
  isMaster,
  isStartingCheckout,
  onStartCheckout,
}: WhatsAppPaywallCardProps) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4 md:p-8">
      <GlowHoverCard className="w-full max-w-xl rounded-2xl border bg-card p-6 md:p-8">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <MessageCircle className="h-5 w-5" />
          </div>
          <Badge variant="secondary" className="gap-1">
            <Sparkles className="h-3 w-3" />
            Beta
          </Badge>
        </div>

        <h1 className="font-heading text-2xl font-bold tracking-tight">
          Ative o WhatsApp Studio para o seu time
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Conecte 1 número oficial do seu time via QR Code, centralize conversas simples 1:1 com
          seus leads, visualize o status na pipeline e distribua atendimentos entre SDR e Closer.
        </p>

        <ul className="mt-5 space-y-2 text-sm text-foreground/90">
          <li>• 1 número conectado via QR Code compartilhado com todo o time</li>
          <li>• Foto de perfil do WhatsApp no card do lead e badge da pipeline</li>
          <li>• Visibilidade estrita e atribuição entre SDR e Closer</li>
        </ul>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {isMaster ? (
            <SmoothButton
              type="button"
              onClick={onStartCheckout}
              disabled={isStartingCheckout}
              className="min-h-11 w-full sm:w-auto"
            >
              {isStartingCheckout ? "Abrindo checkout..." : "Contratar WhatsApp Studio"}
            </SmoothButton>
          ) : (
            <p className="text-xs text-muted-foreground">
              Solicite ao Master da conta a contratação do add-on WhatsApp Studio para liberar o
              acesso do time.
            </p>
          )}
        </div>
      </GlowHoverCard>
    </div>
  )
}
