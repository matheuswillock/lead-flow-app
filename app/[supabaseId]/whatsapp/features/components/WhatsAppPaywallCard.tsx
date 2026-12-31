"use client"

import { useEffect, useState } from "react"
import { Lock, MessageCircle } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { GlowHoverCard } from "@/components/smoothui/glow-hover-card"
import SmoothButton from "@/components/smoothui/smooth-button"
import { cn } from "@/lib/utils"
import type { SelfCheckoutCycle } from "@/lib/self-checkout/contracts"
import {
  WHATSAPP_STUDIO_MONTHLY_PRICE,
  resolveAllowedAddonCycles,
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
  onStartCheckout: (billingCycle?: "monthly" | "quarterly" | "semiannual" | "annual") => void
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
  const options =
    addonOffer?.allowedCycles && addonOffer.allowedCycles.length > 0
      ? addonOffer.allowedCycles
      : resolveAllowedAddonCycles(addonOffer?.currentSubscriptionCycle ?? "monthly")
  const [selectedCycle, setSelectedCycle] = useState<SelfCheckoutCycle>(
    options[0]?.cycle ?? "monthly",
  )

  useEffect(() => {
    if (!options.some((item) => item.cycle === selectedCycle)) {
      setSelectedCycle(options[0]?.cycle ?? "monthly")
    }
  }, [options, selectedCycle])

  const selectedOption = options.find((item) => item.cycle === selectedCycle) ?? options[0]
  const monthlyPrice = addonOffer?.monthlyPrice ?? WHATSAPP_STUDIO_MONTHLY_PRICE

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4 md:p-8">
      <GlowHoverCard className="w-full max-w-xl rounded-2xl border bg-card p-6 md:p-8">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <MessageCircle className="h-5 w-5" />
          </div>
          {isMaster ? (
            <Badge variant="secondary" className="tabular-nums">
              {formatBRL(monthlyPrice)}/mês por time
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1 text-muted-foreground">
              <Lock className="h-3 w-3" />
              Não habilitado no time
            </Badge>
          )}
        </div>

        <h1 className="font-heading text-2xl font-bold tracking-tight">
          {isMaster
            ? "Contrate o WhatsApp Studio para o seu time"
            : "WhatsApp Studio disponível na plataforma"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {isMaster
            ? "Conecte 1 número oficial do seu time via QR Code, centralize conversas 1:1 com seus leads, acompanhe o status na pipeline e distribua atendimentos entre SDR e Closer."
            : "Esta funcionalidade permite centralizar conversas do WhatsApp diretamente no CRM, mas ainda não está disponível para este time. Solicite ao Master da conta a aquisição do add-on WhatsApp Studio."}
        </p>

        <ul className="mt-5 space-y-2 text-sm text-foreground/90">
          <li>• 1 número conectado via QR Code compartilhado com todo o time</li>
          <li>• Foto de perfil do WhatsApp no card do lead e badge na pipeline</li>
          <li>• Visibilidade estrita e atribuição entre SDR e Closer</li>
        </ul>

        {isMaster ? (
          <div className="mt-6 space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Escolha o prazo da contratação (máximo: ciclo atual do seu plano)
              </p>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Prazo do add-on">
                {options.map((option) => {
                  const active = option.cycle === selectedCycle
                  return (
                    <button
                      key={option.cycle}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={isStartingCheckout}
                      onClick={() => setSelectedCycle(option.cycle)}
                      className={cn(
                        "flex flex-col items-start rounded-xl border p-3 text-left transition-colors",
                        active
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-primary/40",
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{option.shortLabel}</span>
                        {option.matchesSubscriptionCycle ? (
                          <Badge variant="secondary" className="text-[11px]">
                            Ciclo atual
                          </Badge>
                        ) : null}
                      </div>
                      <span className="mt-1 text-base font-bold tabular-nums">
                        {formatBRL(option.totalAmount)}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {option.months} {option.months === 1 ? "mês" : "meses"} · {formatBRL(option.monthlyPrice)}/mês
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <SmoothButton
                type="button"
                onClick={() => {
                  const cycle = selectedOption?.cycle
                  onStartCheckout(cycle === "quadrimester" ? "quarterly" : cycle)
                }}
                disabled={isStartingCheckout}
                className="min-h-11 w-full sm:w-auto"
              >
                {isStartingCheckout
                  ? "Abrindo checkout..."
                  : `Contratar WhatsApp Studio (${formatBRL(selectedOption?.totalAmount ?? monthlyPrice)})`}
              </SmoothButton>
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-dashed bg-muted/40 p-4 text-xs text-muted-foreground">
            Somente o usuário <strong>Master</strong> da conta pode contratar add-ons pagos. Peça ao
            Master para acessar esta tela ou a aba Assinatura e liberar o WhatsApp Studio.
          </div>
        )}
      </GlowHoverCard>
    </div>
  )
}
