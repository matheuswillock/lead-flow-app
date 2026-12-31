import { Badge } from "@/components/reui/badge"
import { cn } from "@/lib/utils"
import type { TeamLevel } from "@/lib/teams/team-access"
import { LEVEL_LABELS } from "../utils/accessLabels"

export type BadgeTone = "brand" | "info" | "new" | "success" | "warning" | "danger" | "neutral"

/** Texto na cor do tema sobre o fundo colorido: legível no claro e no escuro. */
const TONE_CLASS: Record<BadgeTone, string> = {
  brand: "border-primary/40 bg-primary/10",
  info: "border-semantic-info-border bg-semantic-info-surface",
  new: "border-semantic-new-border bg-semantic-new-surface",
  success: "border-semantic-success-border bg-semantic-success-surface",
  warning: "border-semantic-warning-border bg-semantic-warning-surface",
  danger: "border-semantic-danger-border bg-semantic-danger-surface",
  neutral: "border-border bg-muted",
}

export function ToneBadge({ tone, className, children }: { tone: BadgeTone; className?: string; children: React.ReactNode }) {
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap text-foreground", TONE_CLASS[tone], className)}>
      {children}
    </Badge>
  )
}

export function LevelBadge({ level }: { level: TeamLevel }) {
  return <ToneBadge tone={LEVEL_LABELS[level].tone}>{LEVEL_LABELS[level].label}</ToneBadge>
}
