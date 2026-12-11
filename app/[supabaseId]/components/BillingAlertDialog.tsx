"use client"

import { useEffect, useState } from "react"
import { BillingWarningDialog } from "@/components/examples/c-alert-dialog-12"
import { getPaymentRecoveryHref, type GraceBannerState } from "./accountAccessRecovery"

type BillingAlertDialogProps = GraceBannerState & {
  supabaseId: string
}

const SAO_PAULO_DAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "America/Sao_Paulo",
})

const SESSION_KEY_PREFIX = "billing-alert:session:"
const LAST_DAY_KEY_PREFIX = "billing-alert:last-day:"

function currentSaoPauloDay(): string {
  return SAO_PAULO_DAY_FORMAT.format(new Date())
}

/**
 * Abre uma vez por login (sessionStorage) e de novo no primeiro acesso de cada dia (localStorage,
 * dia civil em São Paulo). Storage indisponível não quebra: cai em abrir uma vez por montagem.
 */
function shouldOpenBillingAlert(supabaseId: string): boolean {
  try {
    const sessionShown = window.sessionStorage.getItem(SESSION_KEY_PREFIX + supabaseId) === "1"
    const lastDay = window.localStorage.getItem(LAST_DAY_KEY_PREFIX + supabaseId)
    return !sessionShown || lastDay !== currentSaoPauloDay()
  } catch {
    return true
  }
}

function markBillingAlertShown(supabaseId: string) {
  try {
    window.sessionStorage.setItem(SESSION_KEY_PREFIX + supabaseId, "1")
    window.localStorage.setItem(LAST_DAY_KEY_PREFIX + supabaseId, currentSaoPauloDay())
  } catch {
    // Sem storage o alerta só não lembra o dia.
  }
}

/** Alerta de cobrança do master enquanto a carência ainda dá acesso completo (mesmo critério do banner). */
export function BillingAlertDialog({ supabaseId, untilLabel, isLastDay }: BillingAlertDialogProps) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!shouldOpenBillingAlert(supabaseId)) return
    markBillingAlertShown(supabaseId)
    setOpen(true)
  }, [supabaseId])

  return (
    <BillingWarningDialog
      open={open}
      onOpenChange={setOpen}
      untilLabel={untilLabel}
      isLastDay={isLastDay}
      paymentHref={getPaymentRecoveryHref(supabaseId)}
    />
  )
}
