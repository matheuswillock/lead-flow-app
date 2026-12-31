import { Badge, type BadgeProps } from "@/components/reui/badge"
import { cn } from "@/lib/utils"
import type { TeamLevel } from "@/lib/teams/team-access"
import { LEVEL_LABELS, MASTER_LABEL, type LevelTone } from "../utils/accessLabels"

export type BadgeTone = LevelTone | "warning" | "danger" | "neutral"

/** O texto fica na cor do tema: no claro, texto laranja ou verde sobre o próprio tom não chega a 4,5:1. */
const TONES: Record<BadgeTone, { variant: BadgeProps["variant"]; className?: string; dot: string }> = {
  brand: { variant: "primary-light", className: "border-primary/40", dot: "bg-primary" },
  info: { variant: "info-light", className: "border-semantic-info-border", dot: "bg-semantic-info" },
  new: {
    variant: "outline",
    className: "border-semantic-new-border bg-semantic-new-surface",
    dot: "bg-semantic-new",
  },
  success: { variant: "success-light", className: "border-semantic-success-border", dot: "bg-semantic-success" },
  warning: { variant: "warning-light", className: "border-semantic-warning-border", dot: "bg-semantic-warning" },
  danger: { variant: "destructive-light", className: "border-semantic-danger-border", dot: "bg-semantic-danger" },
  neutral: { variant: "secondary", dot: "bg-muted-foreground" },
}

export function ToneDot({ tone, className }: { tone: BadgeTone; className?: string }) {
  return <span aria-hidden className={cn("size-2 shrink-0 rounded-full", TONES[tone].dot, className)} />
}

type ToneBadgeProps = { tone: BadgeTone; hasDot?: boolean; className?: string; children: React.ReactNode }

export function ToneBadge({ tone, hasDot = false, className, children }: ToneBadgeProps) {
  return (
    <Badge
      variant={TONES[tone].variant}
      radius="full"
      className={cn("gap-1.5 whitespace-nowrap text-foreground dark:text-foreground", TONES[tone].className, className)}
    >
      {hasDot && <ToneDot tone={tone} />}
      {children}
    </Badge>
  )
}

export function LevelBadge({ level }: { level: TeamLevel | "master" }) {
  const { tone, label } = level === "master" ? MASTER_LABEL : LEVEL_LABELS[level]
  return (
    <ToneBadge tone={tone} hasDot>
      {label}
    </ToneBadge>
  )
}
