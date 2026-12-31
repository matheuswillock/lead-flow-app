"use client"

import { Check, Lock, MessageCircle } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  WHATSAPP_STUDIO_MONTHLY_PRICE,
  type AddonCycleOption,
} from "@/lib/whatsapp-studio/addon-cycles"

interface WhatsAppPaywallCardProps {
  isMaster: boolean
  isStartingCheckout: boolean
  addonOffer?: {
    monthlyPrice: number
    currentSubscriptionCycle: string | null
    allowedCycles: AddonCycleOption[]
  }
  onStartCheckout: () => void
}

function formatBRL(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

export function WhatsAppPaywallCard({
  isMaster,
  isStartingCheckout,
  addonOffer,
  onStartCheckout,
}: WhatsAppPaywallCardProps) {
  const monthlyPrice = addonOffer?.monthlyPrice ?? WHATSAPP_STUDIO_MONTHLY_PRICE

  return (
    <div className="mx-auto flex min-h-[65vh] w-full max-w-2xl flex-col justify-center px-6 py-10">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <MessageCircle className="size-5" aria-hidden />
        </div>
        {isMaster ? (
          <Badge variant="secondary" className="tabular-nums">
            {formatBRL(monthlyPrice)}/mês por time
          </Badge>
        ) : (
          <Badge variant="outline" className="gap-1.5 text-muted-foreground">
            <Lock className="size-3.5" aria-hidden />
            Não habilitado no time
          </Badge>
        )}
      </div>

      <h1 className="mt-5 font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        {isMaster
          ? "Contrate o WhatsApp Studio para o seu time"
          : "WhatsApp Studio disponível na plataforma"}
      </h1>

      <p className="mt-3 text-base text-muted-foreground">
        {isMaster
          ? `Adicione o módulo WhatsApp Studio por ${formatBRL(monthlyPrice)}/mês por time. No checkout você escolhe por quantos meses deseja contratar (pré-selecionado para cobrir o restante do seu ciclo atual).`
          : "Esta funcionalidade centraliza conversas do WhatsApp diretamente no CRM, mas ainda não está contratada para este time."}
      </p>

      <ul className="mt-6 space-y-2.5 text-sm text-foreground">
        <li className="flex items-center gap-2.5">
          <Check className="size-4 shrink-0 text-primary" aria-hidden />
          <span>1 número oficial conectado via QR Code compartilhado com o time</span>
        </li>
        <li className="flex items-center gap-2.5">
          <Check className="size-4 shrink-0 text-primary" aria-hidden />
          <span>Foto de perfil do WhatsApp no card do lead e badge na pipeline</span>
        </li>
        <li className="flex items-center gap-2.5">
          <Check className="size-4 shrink-0 text-primary" aria-hidden />
          <span>Visibilidade estrita e atribuição entre SDR e Closer</span>
        </li>
      </ul>

      {isMaster ? (
        <div className="mt-8 flex flex-col items-start gap-2">
          <Button
            type="button"
            size="lg"
            onClick={() => onStartCheckout()}
            disabled={isStartingCheckout}
            className="min-h-11"
          >
            {isStartingCheckout
              ? "Abrindo checkout..."
              : `Contratar WhatsApp Studio (${formatBRL(monthlyPrice)}/mês)`}
          </Button>
          <p className="text-xs text-muted-foreground">
            Você poderá revisar ou ajustar a duração antes de confirmar o pagamento.
          </p>
        </div>
      ) : (
        <p className="mt-8 text-sm text-muted-foreground">
          Somente o usuário <strong className="text-foreground">Master</strong> da conta pode
          contratar add-ons pagos. Solicite ao Master para acessar esta tela e liberar o WhatsApp
          Studio.
        </p>
      )}
    </div>
  )
}
