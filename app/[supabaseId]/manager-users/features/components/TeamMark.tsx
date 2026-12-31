import type { LucideIcon } from "lucide-react"
import { Award, Briefcase, Building2, Calendar, Target, Trophy, Users, Wallet } from "lucide-react"
import { cn } from "@/lib/utils"
import { teamColorHex, type TeamColorKey, type TeamIconKey } from "@/lib/teams/team-appearance"

export const TEAM_ICON_COMPONENTS: Readonly<Record<TeamIconKey, LucideIcon>> = {
  briefcase: Briefcase,
  building: Building2,
  target: Target,
  trophy: Trophy,
  award: Award,
  users: Users,
  wallet: Wallet,
  calendar: Calendar,
}

export function teamColorStyle(color: TeamColorKey): React.CSSProperties {
  return { "--team-color": teamColorHex(color) } as React.CSSProperties
}

/** O ícone usa a cor do time escurecida ou clareada pelo tema, para continuar legível no amarelo. */
export const TEAM_TINT =
  "bg-[color-mix(in_srgb,var(--team-color)_16%,transparent)] text-[color-mix(in_srgb,var(--team-color)_65%,var(--foreground))]"

export function TeamMark({ color, icon }: { color: TeamColorKey; icon: TeamIconKey }) {
  const Icon = TEAM_ICON_COMPONENTS[icon]
  return (
    <span aria-hidden style={teamColorStyle(color)} className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg", TEAM_TINT)}>
      <Icon className="size-5" />
    </span>
  )
}
