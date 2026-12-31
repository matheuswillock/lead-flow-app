"use client"

import { useEffect, useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronDown, ChevronRight, FileText, Settings } from "lucide-react"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from "@/components/reui/sidebar"
import { SidebarCommandSearch, type SidebarSearchEntry } from "@/components/sidebar-command-search"
import { TeamSwitcher } from "@/components/team-switcher"
import { NavUser } from "./nav-user"
import { useFeatureAccess } from "@/app/context/FeatureAccessContext"
import { useOperationalAccess } from "@/app/context/OperationalAccessContext"
import { useTeamContext } from "@/app/context/TeamContext"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { useWhatsAppUnreadCount } from "@/hooks/useWhatsAppUnreadCount"
import {
  buildAppSidebarGroups,
  canShowSidebarItem,
  resolveSidebarItemState,
  type SidebarAccessSnapshot,
  type SidebarGroupId,
} from "@/lib/navigation/app-sidebar-items"
import { buildTeamNavItems, canShowTeamNavItem } from "@/lib/navigation/team-nav-items"
import { cn } from "@/lib/utils"

type CollapsedGroupState = Record<SidebarGroupId, boolean>

const STORAGE_SEGMENT_BY_GROUP: Record<SidebarGroupId, string> = {
  comercial: "commercial",
  gestao: "management",
  backoffice: "backoffice",
  email: "mailer",
  integrations: "integrations",
}

const DEFAULT_COLLAPSED_GROUPS: CollapsedGroupState = {
  comercial: false,
  gestao: false,
  backoffice: false,
  email: false,
  integrations: false,
}

export function AppSidebar({
  supabaseId,
  ...sidebarProps
}: React.ComponentProps<typeof Sidebar> & { supabaseId?: string }) {
  const pathname = usePathname()
  const { state: sidebarState } = useSidebar()
  const {
    teams,
    activeTeamId,
    activeTeam,
    setActiveTeamId,
    isTeamMaster,
    activeRole,
    activeFunctions,
    canSupportSearch,
    enterSupportTeam,
  } = useTeamContext()
  const { hasAccess, showsBetaLabel, isWaitlist, isComingSoon } = useFeatureAccess()
  const { access: operationalAccess } = useOperationalAccess()
  const { unreadMessages } = useWhatsAppUnreadCount({ enabled: hasAccess(FEATURE_SLUGS.WHATSAPP) })

  const groupStoragePrefix = useMemo(
    () => `sidebar-group-collapsed:${supabaseId ?? "anonymous"}:${activeTeamId ?? "no-team"}`,
    [supabaseId, activeTeamId]
  )

  const [collapsedGroups, setCollapsedGroups] = useState<CollapsedGroupState>(DEFAULT_COLLAPSED_GROUPS)

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }
    setCollapsedGroups({
      comercial:
        window.localStorage.getItem(`${groupStoragePrefix}:${STORAGE_SEGMENT_BY_GROUP.comercial}`) ===
        "true",
      gestao:
        window.localStorage.getItem(`${groupStoragePrefix}:${STORAGE_SEGMENT_BY_GROUP.gestao}`) ===
        "true",
      backoffice:
        window.localStorage.getItem(`${groupStoragePrefix}:${STORAGE_SEGMENT_BY_GROUP.backoffice}`) ===
        "true",
      email:
        window.localStorage.getItem(`${groupStoragePrefix}:${STORAGE_SEGMENT_BY_GROUP.email}`) ===
        "true",
      integrations:
        window.localStorage.getItem(
          `${groupStoragePrefix}:${STORAGE_SEGMENT_BY_GROUP.integrations}`
        ) === "true",
    })
  }, [groupStoragePrefix])

  const toggleGroupVisibility = (groupId: SidebarGroupId) => {
    setCollapsedGroups((previous) => {
      const nextValue = !previous[groupId]
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          `${groupStoragePrefix}:${STORAGE_SEGMENT_BY_GROUP[groupId]}`,
          String(nextValue)
        )
      }
      return {
        ...previous,
        [groupId]: nextValue,
      }
    })
  }

  const accessSnapshot: SidebarAccessSnapshot = useMemo(
    () => ({
      supabaseId,
      activeRole,
      isTeamMaster,
      activeFunctions,
      canCreateAccountUsers: activeTeam?.canCreateAccountUsers,
      canManageAccountTeams: activeTeam?.canManageAccountTeams,
      hasTransferRoutes: activeTeam?.hasTransferRoutes,
      canTransferAccountLeads: activeTeam?.canTransferAccountLeads,
      isAssociateOwnAccount: Boolean(activeTeam?.isAssociateAccount && activeTeam?.isOwnAccount),
      associadosQueue: operationalAccess.associadosQueue,
      unreadMessages,
      hasAccess,
      showsBetaLabel,
      isWaitlist,
      isComingSoon,
    }),
    [
      activeFunctions,
      activeRole,
      activeTeam?.canCreateAccountUsers,
      activeTeam?.canManageAccountTeams,
      activeTeam?.canTransferAccountLeads,
      activeTeam?.hasTransferRoutes,
      activeTeam?.isAssociateAccount,
      activeTeam?.isOwnAccount,
      hasAccess,
      isTeamMaster,
      isWaitlist,
      isComingSoon,
      operationalAccess.associadosQueue,
      showsBetaLabel,
      supabaseId,
      unreadMessages,
    ]
  )

  const groups = useMemo(() => buildAppSidebarGroups(accessSnapshot), [accessSnapshot])

  const isItemActive = (url: string, matchExact?: boolean) =>
    matchExact ? pathname === url : pathname === url || pathname.startsWith(`${url}/`)

  const visibleTeamItems = useMemo(
    () =>
      buildTeamNavItems(supabaseId).filter((item) =>
        canShowTeamNavItem(item, {
          isManager: activeRole === "manager",
          isTeamMaster,
          canCreateAccountUsers: activeTeam?.canCreateAccountUsers,
          canManageAccountTeams: activeTeam?.canManageAccountTeams,
          hasAccess,
        })
      ),
    [
      activeRole,
      activeTeam?.canCreateAccountUsers,
      activeTeam?.canManageAccountTeams,
      hasAccess,
      isTeamMaster,
      supabaseId,
    ]
  )

  const searchableEntries: SidebarSearchEntry[] = useMemo(() => {
    const entries: SidebarSearchEntry[] = []

    for (const group of groups) {
      for (const item of group.items) {
        const resolved = resolveSidebarItemState(item, accessSnapshot)
        if (resolved.disabled) {
          continue
        }

        entries.push({
          id: `${group.id}-${item.url}`,
          group: group.label,
          title: item.title,
          url: item.url,
          icon: item.icon,
          badgeLabel:
            resolved.badge && resolved.badge.kind !== "unread" ? resolved.badge.label : undefined,
        })

        if (!resolved.locked && item.children?.length) {
          for (const child of item.children) {
            entries.push({
              id: `${group.id}-child-${child.url}`,
              group: group.label,
              title: `${item.title} — ${child.title}`,
              url: child.url,
              icon: child.icon,
            })
          }
        }
      }
    }

    const whatsAppSettingsItem = {
      title: "Configurações do WhatsApp",
      url: `/${supabaseId}/whatsapp/configuracoes`,
      icon: Settings,
      managerOnly: true,
      featureSlug: FEATURE_SLUGS.WHATSAPP_SETTINGS,
    }
    if (canShowSidebarItem(whatsAppSettingsItem, accessSnapshot)) {
      entries.push({
        id: `comercial-${whatsAppSettingsItem.url}`,
        group: "Comercial",
        title: whatsAppSettingsItem.title,
        url: whatsAppSettingsItem.url,
        icon: whatsAppSettingsItem.icon,
      })
    }

    for (const teamItem of visibleTeamItems) {
      entries.push({
        id: `team-${teamItem.url}`,
        group: "Time",
        title: teamItem.title,
        url: teamItem.url,
        icon: teamItem.icon,
      })
    }

    entries.push({
      id: "help-docs",
      group: "Ajuda & Suporte",
      title: "Documentação",
      url: `/${supabaseId}/docs`,
      icon: FileText,
    })

    return entries
  }, [accessSnapshot, groups, supabaseId, visibleTeamItems])

  return (
    <Sidebar collapsible="icon" {...sidebarProps}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg" tooltip="Corretor Studio">
              <Link href={`/${supabaseId}/crm`}>
                <Image
                  src="/corretor-studio-icon.svg"
                  alt="Corretor Studio"
                  width={32}
                  height={32}
                  className="size-8 shrink-0 rounded-lg"
                  priority
                />
                <span className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:sr-only">
                  <span className="truncate text-base font-semibold">Corretor Studio</span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>

        {teams.length > 0 || canSupportSearch ? (
          <TeamSwitcher
            teams={teams.map((team) => ({
              id: team.id,
              name: team.name,
              accountName: team.accountName,
              isOwnAccount: team.isOwnAccount,
              isAccessible: team.isAccessible,
              isAssociateAccount: team.isAssociateAccount,
              isPending: team.isPending,
              isSupportAccess: team.isSupportAccess,
            }))}
            activeTeamId={activeTeamId}
            onChange={setActiveTeamId}
            supportSearch={
              canSupportSearch && supabaseId
                ? { supabaseId, onEnterTeam: enterSupportTeam }
                : undefined
            }
            variant="compact"
          />
        ) : null}

        <SidebarCommandSearch entries={searchableEntries} />
      </SidebarHeader>

      <SidebarContent role="navigation" aria-label="Menu principal">
        {groups.map((group) => {
          const isGroupCollapsed = collapsedGroups[group.id]
          const shouldShowContent = sidebarState === "collapsed" || !isGroupCollapsed

          return (
            <SidebarGroup key={group.id}>
              <SidebarGroupLabel asChild>
                <button
                  type="button"
                  onClick={() => toggleGroupVisibility(group.id)}
                  className="flex w-full cursor-pointer items-center justify-between text-left transition-colors hover:text-sidebar-foreground"
                >
                  <span>{group.label}</span>
                  {isGroupCollapsed ? (
                    <ChevronRight className="size-3.5" aria-hidden />
                  ) : (
                    <ChevronDown className="size-3.5" aria-hidden />
                  )}
                </button>
              </SidebarGroupLabel>

              {shouldShowContent ? (
                <SidebarGroupContent>
                  <SidebarMenu>
                    {group.items.map((item) => {
                      const resolved = resolveSidebarItemState(item, accessSnapshot)
                      const active = isItemActive(item.url, item.matchExact)
                      const Icon = item.icon

                      const badgeReserveClass = resolved.badge
                        ? resolved.badge.kind === "beta" || resolved.badge.kind === "unread"
                          ? "pr-12"
                          : "pr-20"
                        : undefined

                      return (
                        <SidebarMenuItem key={item.title}>
                          {resolved.disabled ? (
                            <SidebarMenuButton
                              type="button"
                              disabled
                              aria-disabled="true"
                              tooltip={resolved.tooltip}
                              className={cn("cursor-not-allowed text-muted-foreground", badgeReserveClass)}
                            >
                              <Icon aria-hidden="true" />
                              <span>{item.title}</span>
                            </SidebarMenuButton>
                          ) : (
                            <SidebarMenuButton
                              asChild
                              isActive={active}
                              tooltip={resolved.tooltip}
                              className={cn(
                                resolved.locked && "text-muted-foreground",
                                badgeReserveClass
                              )}
                            >
                              <Link href={item.url}>
                                <Icon aria-hidden="true" />
                                <span>{item.title}</span>
                              </Link>
                            </SidebarMenuButton>
                          )}

                          {resolved.badge ? (
                            <SidebarMenuBadge className={resolved.badge.className}>
                              {resolved.badge.label}
                            </SidebarMenuBadge>
                          ) : null}

                          {!resolved.locked && !resolved.disabled && item.children?.length ? (
                            <SidebarMenuSub>
                              {item.children.map((child) => (
                                <SidebarMenuSubItem key={child.title}>
                                  <SidebarMenuSubButton asChild isActive={isItemActive(child.url)}>
                                    <Link href={child.url}>
                                      {child.icon ? <child.icon className="size-4 shrink-0" /> : null}
                                      <span>{child.title}</span>
                                    </Link>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              ))}
                            </SidebarMenuSub>
                          ) : null}
                        </SidebarMenuItem>
                      )
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              ) : null}
            </SidebarGroup>
          )
        })}
      </SidebarContent>

      <SidebarFooter>
        <NavUser supabaseId={supabaseId} />
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
