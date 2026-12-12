import type { ComponentType } from "react"
import { Users } from "lucide-react"
import { UserGroupIcon } from "@/components/icons/user-group-icon"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"

type NavIcon = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>

export type TeamNavItem = {
  title: string
  url: string
  icon: NavIcon
  /** Delegação que libera o item para o manager (o master sempre vê). */
  delegation: "users" | "teams"
  featureSlug?: string
}

export type TeamNavPermissions = {
  /** Papel `manager` no time ativo (não inclui backoffice nem operator). */
  isManager: boolean
  isTeamMaster: boolean
  canCreateAccountUsers?: boolean
  canManageAccountTeams?: boolean
  hasAccess: (slug: string) => boolean
}

/** Itens de gestão do time (usuários e times). Ficam no menu do usuário, não mais no sidebar. */
export function buildTeamNavItems(supabaseId?: string): TeamNavItem[] {
  return [
    {
      title: "Usuários",
      url: `/${supabaseId}/manager-users`,
      icon: UserGroupIcon,
      delegation: "users",
      featureSlug: FEATURE_SLUGS.CRM_TIME_MANAGE_USERS,
    },
    {
      title: "Times",
      url: `/${supabaseId}/teams`,
      icon: Users,
      delegation: "teams",
      featureSlug: FEATURE_SLUGS.CRM_TIME_MANAGE_TEAMS,
    },
  ]
}

/** Só o master e o manager com a delegação correspondente; operator nunca vê. */
export function canShowTeamNavItem(item: TeamNavItem, permissions: TeamNavPermissions): boolean {
  const { isManager, isTeamMaster, canCreateAccountUsers, canManageAccountTeams, hasAccess } = permissions
  const delegated = item.delegation === "users" ? canCreateAccountUsers : canManageAccountTeams
  if (!isTeamMaster && !(isManager && delegated)) return false
  if (item.featureSlug && !hasAccess(item.featureSlug)) return false
  return true
}
