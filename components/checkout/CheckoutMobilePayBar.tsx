"use client"

import { Loader2 } from "lucide-react"

import { formatBRL } from "@/app/adesao/[token]/features/utils/adhesionPayment"
import { Button } from "@/components/reui/button"

/**
 * Barra fixa do celular: total e ação sempre à vista. Com `onContinue` a ação avança de fase;
 * sem ela, envia o formulário (botão type="submit") na última fase.
 */
export function CheckoutMobilePayBar({
  total,
  caption,
  label,
  isBusy,
  disabled,
  onContinue,
  hint,
}: {
  total: number
  caption: string
  label: string
  isBusy: boolean
  disabled: boolean
  onContinue?: () => void
  /** Motivo do botão desabilitado, no lugar da legenda; tocar nele leva ao que falta fazer. */
  hint?: { label: string; onAction: () => void }
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-16px_var(--foreground)] backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col">
          <span className="font-display text-xl leading-none font-extrabold tracking-[-0.02em] text-foreground tabular-nums">
            {formatBRL(total)}
          </span>
          {hint ? (
            // O próprio aviso é o atalho: um controle só, em vez de texto mais link. Alvo de toque de 44 px
            // sem inflar a barra: a margem negativa devolve o espaço.
            <Button
              type="button"
              variant="link"
              size="sm"
              // Texto no primeiro plano e sublinhado: o laranja da marca (variante link) dá 2,89:1 em texto pequeno.
              className="-my-2.5 h-auto min-h-11 justify-start px-0 py-0 text-left text-xs leading-snug whitespace-normal text-foreground underline underline-offset-2"
              onClick={hint.onAction}
            >
              {hint.label}
            </Button>
          ) : (
            <span className="mt-1 text-xs text-muted-foreground">{caption}</span>
          )}
        </div>
        {/* Tipo fixo em "submit": trocar o tipo ao avançar de fase fazia o clique enviar o formulário. */}
        <Button
          type="submit"
          size="lg"
          className="min-h-11 shrink-0"
          disabled={disabled}
          aria-busy={isBusy}
          onClick={onContinue ? (event) => { event.preventDefault(); onContinue() } : undefined}
        >
          {isBusy ? <Loader2 className="animate-spin" data-icon="inline-start" /> : null}
          {label}
        </Button>
      </div>
    </div>
  )
}
