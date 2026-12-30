import type { ComponentType } from "react"
import { UserGroupIcon } from "@/components/icons/user-group-icon"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"

type NavIcon = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>

type TeamDelegation = "canCreateAccountUsers" | "canManageAccountTeams"

export type TeamNavItem = {
  title: string
  url: string
  icon: NavIcon
  /** Basta uma destas combinações de delegação e funcionalidade para o manager ver o item. */
  grants: ReadonlyArray<{ delegation: TeamDelegation; featureSlug: string }>
}

export type TeamNavPermissions = {
  /** Papel `manager` no time ativo (não inclui backoffice nem operator). */
  isManager: boolean
  isTeamMaster: boolean
  canCreateAccountUsers?: boolean
  canManageAccountTeams?: boolean
  hasAccess: (slug: string) => boolean
}

/** Gestão do time em uma tela só. Fica no menu do usuário, não mais no sidebar. */
export function buildTeamNavItems(supabaseId?: string): TeamNavItem[] {
  return [
    {
      title: "Usuários e times",
      url: `/${supabaseId}/manager-users`,
      icon: UserGroupIcon,
      grants: [
        { delegation: "canCreateAccountUsers", featureSlug: FEATURE_SLUGS.CRM_TIME_MANAGE_USERS },
        { delegation: "canManageAccountTeams", featureSlug: FEATURE_SLUGS.CRM_TIME_MANAGE_TEAMS },
      ],
    },
  ]
}

/** Só o master e o manager com alguma das delegações; operator nunca vê. */
export function canShowTeamNavItem(item: TeamNavItem, permissions: TeamNavPermissions): boolean {
  const { isManager, isTeamMaster, hasAccess } = permissions
  return item.grants.some(({ delegation, featureSlug }) => {
    const isDelegated = isTeamMaster || (isManager && permissions[delegation] === true)
    return isDelegated && hasAccess(featureSlug)
  })
}
