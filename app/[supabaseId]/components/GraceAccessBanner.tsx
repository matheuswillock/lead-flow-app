"use client"

import { useState } from "react"
import Link from "next/link"
import { ChevronDown, Clock } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert"
import { Button } from "@/components/reui/button"
import { cn } from "@/lib/utils"
import { getPaymentRecoveryHref, type GraceBannerState } from "./accountAccessRecovery"

type GraceAccessBannerProps = GraceBannerState & {
  supabaseId: string
}

const DETAILS_ID = "grace-banner-details"

/**
 * Aviso da carência para o master: a assinatura venceu, o acesso completo vale até a data limite.
 * Mesmo padrão do `ReadOnlyAccessBanner`: no celular ficam o título e o botão, e o texto abre sob
 * demanda. Não se fecha: dura poucos dias e some quando o pagamento entra.
 */
export function GraceAccessBanner({ supabaseId, untilLabel, isLastDay }: GraceAccessBannerProps) {
  const [detailsOpen, setDetailsOpen] = useState(false)

  return (
    <Alert
      data-testid="grace-banner"
      variant={isLastDay ? "destructive" : "default"}
      className="mx-4 mt-2 w-auto max-sm:py-2"
    >
      <Clock />
      <div className="flex items-center justify-between gap-2 max-sm:mb-3">
        <AlertTitle className="mb-0 sm:mb-1">
          {isLastDay ? "Último dia de acesso completo" : `Assinatura vencida: acesso completo até ${untilLabel}`}
        </AlertTitle>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-testid="grace-banner-toggle"
          className="-my-2 h-11 shrink-0 px-2 text-xs sm:hidden"
          aria-expanded={detailsOpen}
          aria-controls={DETAILS_ID}
          onClick={() => setDetailsOpen((open) => !open)}
        >
          {detailsOpen ? "Ocultar detalhes" : "Ver detalhes"}
          <ChevronDown className={cn("size-3.5 transition-transform", detailsOpen && "rotate-180")} />
        </Button>
      </div>
      <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <p data-testid="grace-banner-details" id={DETAILS_ID} className={cn(!detailsOpen && "max-sm:hidden")}>
          {isLastDay
            ? "Depois de hoje a conta passa para somente leitura."
            : "Renove para não entrar em modo somente leitura."}
        </p>
        <Button asChild className="h-11 w-full shrink-0 sm:w-fit">
          <Link href={getPaymentRecoveryHref(supabaseId)}>Regularizar assinatura</Link>
        </Button>
      </AlertDescription>
    </Alert>
  )
}
