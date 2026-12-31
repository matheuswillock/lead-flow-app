"use client"

import { AlarmClock } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { countdownLabel, countdownPhrase, countdownTone } from "./deletedLeadRules"

type DeletedLeadCountdownProps = {
  days: number | null
  /** Com verbo ("Expira em 30 dias"): a lista do celular, onde não há rótulo ao lado. */
  verbose?: boolean
}

/** Prazo para a purga. A partir de 7 dias ganha destaque de aviso; no último dia, "Expira hoje". */
export function DeletedLeadCountdown({ days, verbose = false }: DeletedLeadCountdownProps) {
  const tone = countdownTone(days)
  const label = verbose ? countdownPhrase(days) : countdownLabel(days)

  if (tone === "normal" || tone === "none") {
    return <span className="text-sm text-muted-foreground">{label}</span>
  }

  return (
    <Badge
      variant="outline"
      className="gap-1 whitespace-nowrap border-semantic-warning-border bg-semantic-warning-surface font-semibold text-semantic-warning"
    >
      <AlarmClock aria-hidden="true" className="size-3 shrink-0" />
      {label}
    </Badge>
  )
}
