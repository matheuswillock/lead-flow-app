"use client"

import { AlarmClock } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { countdownLabel, countdownTone } from "./deletedLeadRules"

type DeletedLeadCountdownProps = {
  days: number | null
}

/** Prazo para a purga. A partir de 7 dias ganha destaque de aviso; no último dia, "Expira hoje". */
export function DeletedLeadCountdown({ days }: DeletedLeadCountdownProps) {
  const tone = countdownTone(days)
  const label = countdownLabel(days)

  if (tone === "normal" || tone === "none") {
    return <span className="text-sm text-muted-foreground">{label}</span>
  }

  return (
    <Badge
      variant="outline"
      className="gap-1 border-semantic-warning-border bg-semantic-warning-surface font-semibold text-semantic-warning"
    >
      <AlarmClock aria-hidden="true" />
      {label}
    </Badge>
  )
}
