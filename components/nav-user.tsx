"use client"
import { useState, useTransition } from "react"
import {
  AvatarFallback,
  AvatarImage,
  Avatar,
} from "@/components/ui/avatar"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/reui/sidebar"
import { BookOpen, CircleUser, CreditCard, EllipsisVertical, LifeBuoy, LogOut } from "lucide-react"
import { signout } from "@/app/actions/auth"
import { useUser } from "@/app/context/UserContext"
import { useTeamContext } from "@/app/context/TeamContext"
import { useFeatureAccess } from "@/app/context/FeatureAccessContext"
import { SupportRequestDialog } from "@/components/support-request-dialog"
import { UserProfileMenu, type UserProfileMenuItem } from "@/components/examples/c-dropdown-menu-9"
import { buildTeamNavItems, canShowTeamNavItem } from "@/lib/navigation/team-nav-items"

export function NavUser({
  supabaseId,
}: {
  supabaseId?: string
}) {
  const { user } = useUser();
  const { isTeamMaster, activeTeam, activeRole } = useTeamContext();
  const { hasAccess } = useFeatureAccess();
  const { isMobile } = useSidebar()
  const [isPending, startTransition] = useTransition()
  const [supportOpen, setSupportOpen] = useState(false)

  const isManager = activeRole === "manager";
  // Assinatura: só o master da conta (não vale a delegação de manager).
  const canManageSubscription = isTeamMaster;
  const visibleTeamItems = buildTeamNavItems(supabaseId).filter((item) =>
    canShowTeamNavItem(item, {
      isManager,
      isTeamMaster,
      canCreateAccountUsers: activeTeam?.canCreateAccountUsers,
      canManageAccountTeams: activeTeam?.canManageAccountTeams,
      hasAccess,
    })
  );

  const getInitials = (name: string) => {
    const words = name.trim().split(' ').filter(word => word.length > 0);
    if (words.length === 0) return 'LF';
    if (words.length === 1) return words[0].charAt(0).toUpperCase();
    return (words[0].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase();
  };

  const userData = user ? {
    name: user.fullName || "Usuário",
    email: user.email,
    avatar: user.profileIconUrl ?? `https://avatar.vercel.sh/${user.email}.png`,
    initials: getInitials(user.fullName || "Corretor Studio"),
  } : {
    name: "Carregando...",
    email: "carregando@example.com",
    avatar: `https://avatar.vercel.sh/guest.png`,
    initials: "LF",
  };

  const accountSection: UserProfileMenuItem[] = [
    { kind: "link", label: "Minha Conta", icon: CircleUser, href: `/${supabaseId}/account` },
    ...(canManageSubscription
      ? [{ kind: "link" as const, label: "Assinatura", icon: CreditCard, href: `/${supabaseId}/subscription` }]
      : []),
  ]
  const teamSection: UserProfileMenuItem[] = visibleTeamItems.map((item): UserProfileMenuItem => ({
    kind: "link",
    label: item.title,
    icon: item.icon,
    href: item.url,
  }))
  const helpSection: UserProfileMenuItem[] = [
    { kind: "link", label: "Documentação", icon: BookOpen, href: `/${supabaseId}/docs` },
    { kind: "action", label: "Suporte", icon: LifeBuoy, onSelect: () => setSupportOpen(true) },
  ]
  const sessionSection: UserProfileMenuItem[] = [
    {
      kind: "action",
      label: isPending ? "Logging out..." : "Log out",
      icon: LogOut,
      destructive: true,
      disabled: isPending,
      onSelect: () => startTransition(() => { void signout() }),
    },
  ]

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <UserProfileMenu
            side={isMobile ? "bottom" : "right"}
            user={{ name: userData.name, email: userData.email, avatarUrl: userData.avatar, initials: userData.initials }}
            sections={[accountSection, teamSection, helpSection, sessionSection].filter((section) => section.length > 0)}
            trigger={
              <SidebarMenuButton
                size="lg"
                tooltip={userData.name}
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                <Avatar>
                  <AvatarImage src={userData.avatar} alt={userData.name} />
                  <AvatarFallback>{userData.initials}</AvatarFallback>
                </Avatar>
                <div className="grid min-w-0 flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:sr-only">
                  <span className="truncate font-medium">{userData.name}</span>
                  <span className="text-muted-foreground truncate text-xs">{userData.email}</span>
                </div>
                <EllipsisVertical className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
              </SidebarMenuButton>
            }
          />
        </SidebarMenuItem>
      </SidebarMenu>
      {/* Fora do menu: fechar o dropdown não desmonta o diálogo de suporte. */}
      <SupportRequestDialog open={supportOpen} onOpenChange={setSupportOpen} />
    </>
  )
}
