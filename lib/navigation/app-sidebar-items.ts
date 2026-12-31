import type { ComponentType } from "react"
import {
  ArrowRightLeft,
  BarChart3,
  BookUser,
  Bot,
  Briefcase,
  Calculator,
  CalendarDays,
  Code2,
  Database,
  FileText,
  Handshake,
  LayoutDashboard,
  Mail,
  MessageCircle,
  PanelsTopLeft,
  PhoneCall,
  Radio,
  ReceiptText,
  Send,
  Settings,
  Trash2,
  Users,
  Video,
  Webhook,
  Zap,
} from "lucide-react"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"

export type SidebarItemStatus = "beta" | "comingSoon"

export type SidebarGroupId =
  | "comercial"
  | "gestao"
  | "backoffice"
  | "email"
  | "integrations"

export type SidebarItem = {
  title: string
  url: string
  icon: ComponentType<{ className?: string }>
  managerOnly?: boolean
  masterOnly?: boolean
  closerOrManager?: boolean
  sdrCloserOrManager?: boolean
  requiresTransferRoutes?: boolean
  requiresAssociadosQueue?: boolean
  featureSlug?: string
  status?: SidebarItemStatus
  forceStatusBadge?: boolean
  matchExact?: boolean
  lockFeatureSlugs?: string[]
  unreadCount?: number
  children?: Omit<SidebarItem, "children">[]
}

export type SidebarGroupDefinition = {
  id: SidebarGroupId
  label: string
  items: SidebarItem[]
}

export interface SidebarAccessSnapshot {
  supabaseId?: string
  activeRole?: string | null
  isTeamMaster: boolean
  activeFunctions: string[]
  canCreateAccountUsers?: boolean
  canManageAccountTeams?: boolean
  hasTransferRoutes?: boolean
  canTransferAccountLeads?: boolean
  isAssociateOwnAccount?: boolean
  associadosQueue: boolean
  unreadMessages: number
  hasAccess: (slug: string) => boolean
  showsBetaLabel: (slug: string) => boolean
  isWaitlist: (slug: string) => boolean
  isComingSoon: (slug: string) => boolean
}

export interface ResolvedSidebarBadge {
  label: string
  className: string
  kind: "beta" | "comingSoon" | "locked" | "unread"
}

export interface ResolvedSidebarItemState {
  item: SidebarItem
  locked: boolean
  isWaitlisted: boolean
  disabled: boolean
  tooltip: string
  badge: ResolvedSidebarBadge | null
}

function getStatusBadge(status?: SidebarItemStatus): ResolvedSidebarBadge | null {
  switch (status) {
    case "beta":
      return {
        label: "Beta",
        className: "bg-orange-500/15 text-orange-500",
        kind: "beta",
      }
    case "comingSoon":
      return {
        label: "Em breve",
        className: "bg-orange-500/10 text-orange-500",
        kind: "comingSoon",
      }
    default:
      return null
  }
}

export function canShowSidebarItem(item: SidebarItem, snapshot: SidebarAccessSnapshot): boolean {
  const isManager = snapshot.activeRole === "manager" || snapshot.activeRole === "backoffice"
  const isCloser = snapshot.activeFunctions.includes("CLOSER")
  const isSdr = snapshot.activeFunctions.includes("SDR")

  if (item.managerOnly && !isManager && !snapshot.isTeamMaster && !snapshot.canCreateAccountUsers) {
    return false
  }
  if (item.masterOnly && !snapshot.isTeamMaster && !snapshot.canManageAccountTeams) {
    return false
  }
  if (item.closerOrManager && !isManager && !snapshot.isTeamMaster && !isCloser) {
    return false
  }
  if (item.sdrCloserOrManager && !isManager && !snapshot.isTeamMaster && !isCloser && !isSdr) {
    return false
  }
  if (item.requiresTransferRoutes && !snapshot.hasTransferRoutes && !snapshot.canTransferAccountLeads) {
    return false
  }
  if (item.requiresAssociadosQueue && !snapshot.associadosQueue) {
    return false
  }
  if (item.featureSlug === FEATURE_SLUGS.WHATSAPP) {
    return (
      snapshot.hasAccess(FEATURE_SLUGS.WHATSAPP) ||
      snapshot.showsBetaLabel(FEATURE_SLUGS.WHATSAPP) ||
      snapshot.isWaitlist(FEATURE_SLUGS.WHATSAPP)
    )
  }
  if (item.featureSlug) {
    return snapshot.hasAccess(item.featureSlug) || snapshot.isWaitlist(item.featureSlug)
  }
  return true
}

function withVisibleChildren(item: SidebarItem, snapshot: SidebarAccessSnapshot): SidebarItem {
  if (!item.children) return item
  return { ...item, children: item.children.filter((child) => canShowSidebarItem(child, snapshot)) }
}

export function resolveSidebarItemState(
  item: SidebarItem,
  snapshot: SidebarAccessSnapshot
): ResolvedSidebarItemState {
  const isWaitlisted = Boolean(item.featureSlug && snapshot.isWaitlist(item.featureSlug))

  const locked =
    !isWaitlisted &&
    Boolean(item.lockFeatureSlugs?.length) &&
    !item.lockFeatureSlugs!.some((slug) => snapshot.hasAccess(slug))

  const hasUnread = (item.unreadCount ?? 0) > 0

  let badge: ResolvedSidebarBadge | null = null
  if (hasUnread) {
    badge = {
      label: (item.unreadCount ?? 0) > 99 ? "99+" : String(item.unreadCount ?? 0),
      className: "rounded-full bg-destructive px-1.5 text-destructive-foreground",
      kind: "unread",
    }
  } else if (locked) {
    badge = {
      label: "Bloqueado",
      className: "bg-muted text-muted-foreground",
      kind: "locked",
    }
  } else if (isWaitlisted && item.featureSlug && snapshot.isComingSoon(item.featureSlug)) {
    badge = getStatusBadge("comingSoon")
  } else if (!item.forceStatusBadge && item.featureSlug && snapshot.showsBetaLabel(item.featureSlug)) {
    badge = getStatusBadge("beta")
  } else {
    badge = getStatusBadge(item.status)
  }

  const tooltip =
    isWaitlisted && item.featureSlug && snapshot.isComingSoon(item.featureSlug)
      ? `${item.title} — Em breve`
      : badge?.kind === "beta"
        ? `${item.title} (Beta)`
        : item.title

  return {
    item,
    locked,
    isWaitlisted,
    disabled: false,
    tooltip,
    badge,
  }
}

export function buildAppSidebarGroups(snapshot: SidebarAccessSnapshot): SidebarGroupDefinition[] {
  const basePath = `/${snapshot.supabaseId ?? ""}`
  const isManager = snapshot.activeRole === "manager" || snapshot.activeRole === "backoffice"
  const isCloser = snapshot.activeFunctions.includes("CLOSER")

  const comercialCandidates: SidebarItem[] = [
    {
      title: "CRM",
      url: `${basePath}/crm`,
      icon: Users,
      featureSlug: FEATURE_SLUGS.CRM,
      children: [{ title: "Lixeira", url: `${basePath}/leads-excluidos`, icon: Trash2, managerOnly: true }],
    },
    {
      title: "Discador",
      url: `${basePath}/discador`,
      icon: PhoneCall,
      featureSlug: FEATURE_SLUGS.DIALER,
      children: [
        { title: "Operador", url: `${basePath}/discador/operador`, icon: PhoneCall },
        { title: "Painel ao vivo", url: `${basePath}/discador/ao-vivo`, icon: Radio, managerOnly: true },
        { title: "Desempenho", url: `${basePath}/discador/desempenho`, icon: BarChart3, managerOnly: true },
        { title: "Operação e Base", url: `${basePath}/discador/operacao`, icon: Database, managerOnly: true },
      ],
    },
    {
      title: "WhatsApp",
      url: `${basePath}/whatsapp`,
      icon: MessageCircle,
      featureSlug: FEATURE_SLUGS.WHATSAPP,
      status: "beta",
      forceStatusBadge: true,
      unreadCount: snapshot.unreadMessages,
    },
    {
      title: "Studio Meet",
      url: `${basePath}/studio-meet`,
      icon: Video,
      featureSlug: FEATURE_SLUGS.STUDIO_MEET,
      status: "beta",
      forceStatusBadge: true,
    },
    {
      title: "Simulador de Planos",
      url: `${basePath}/pme-simulador`,
      icon: Calculator,
      sdrCloserOrManager: true,
      featureSlug: FEATURE_SLUGS.CRM_SIMULATOR,
    },
    { title: "Calendário", url: `${basePath}/calendar`, icon: CalendarDays, featureSlug: FEATURE_SLUGS.CRM_CALENDAR },
    {
      title: "Transferências",
      url: `${basePath}/lead-transfers`,
      icon: ArrowRightLeft,
      managerOnly: true,
      featureSlug: FEATURE_SLUGS.CRM_LEAD_TRANSFERS,
      requiresTransferRoutes: true,
    },
    {
      title: "Automações",
      url: `${basePath}/automations`,
      icon: Zap,
      managerOnly: true,
      featureSlug: FEATURE_SLUGS.CRM_AUTOMATIONS,
    },
  ]

  const gestaoCandidates: SidebarItem[] = [
    {
      title: "Dashboard",
      url: `${basePath}/dashboard`,
      icon: LayoutDashboard,
      featureSlug: FEATURE_SLUGS.CRM_DASHBOARD,
    },
    {
      title: "Performance",
      url: `${basePath}/performance`,
      icon: BarChart3,
      sdrCloserOrManager: true,
      featureSlug: FEATURE_SLUGS.CRM_PERFORMANCE,
    },
    {
      title: "Carteira",
      url: `${basePath}/carteira`,
      icon: Briefcase,
      managerOnly: true,
      featureSlug: FEATURE_SLUGS.CRM_WALLET,
    },
    {
      title: "Comissões",
      url: `${basePath}/comissoes`,
      icon: ReceiptText,
      managerOnly: true,
      featureSlug: FEATURE_SLUGS.CRM_WALLET,
    },
  ]

  const backofficeCandidates: SidebarItem[] = [
    {
      title: "Associados",
      url: `${basePath}/associados`,
      icon: Handshake,
      requiresAssociadosQueue: true,
    },
  ]

  const emailCandidates: SidebarItem[] = [
    { title: "Templates", url: `${basePath}/email/templates`, icon: FileText, managerOnly: true, featureSlug: FEATURE_SLUGS.EMAIL_TEMPLATES },
    { title: "Contatos", url: `${basePath}/email/contatos`, icon: BookUser, managerOnly: true, featureSlug: FEATURE_SLUGS.EMAIL_CONTACTS },
    { title: "Campanhas", url: `${basePath}/email/campanhas`, icon: Send, managerOnly: true, featureSlug: FEATURE_SLUGS.EMAIL_CAMPAIGNS },
    { title: "Descadastro", url: `${basePath}/email/descadastro`, icon: Mail, managerOnly: true, featureSlug: FEATURE_SLUGS.EMAIL_UNSUBSCRIBE },
    { title: "Configurações", url: `${basePath}/email/configuracoes`, icon: Settings, managerOnly: true, featureSlug: FEATURE_SLUGS.EMAIL_SETTINGS },
    { title: "Landing pages", url: `${basePath}/landing-pages`, icon: PanelsTopLeft, managerOnly: true, featureSlug: FEATURE_SLUGS.EMAIL_LANDING_PAGES },
    { title: "Radar", url: `${basePath}/radar`, icon: Database, managerOnly: true, featureSlug: FEATURE_SLUGS.RADAR },
  ]

  const canAccessIntegrationsHub =
    (isManager || snapshot.isTeamMaster) &&
    (snapshot.hasAccess(FEATURE_SLUGS.CONFIGURATION) ||
      snapshot.hasAccess(FEATURE_SLUGS.RADAR) ||
      snapshot.hasAccess(FEATURE_SLUGS.LEAD_FORM) ||
      snapshot.hasAccess(FEATURE_SLUGS.STUDIO_MCP))

  const integrationsHubCandidates: SidebarItem[] = [
    {
      title: "Catálogo de API",
      url: `${basePath}/integrations/api-catalog`,
      icon: Code2,
      lockFeatureSlugs: [FEATURE_SLUGS.API_CATALOG],
    },
    {
      title: "Webhooks",
      url: `${basePath}/integrations/webhooks`,
      icon: Webhook,
      lockFeatureSlugs: [FEATURE_SLUGS.WEBHOOKS, FEATURE_SLUGS.RADAR],
      children: [
        { title: "Entrada", url: `${basePath}/integrations/webhooks/inbound`, icon: Webhook },
        { title: "Saída", url: `${basePath}/integrations/webhooks/outbound`, icon: Webhook },
        { title: "Genérico", url: `${basePath}/integrations/webhooks/generic`, icon: Webhook },
      ],
    },
    {
      title: "Pixel",
      url: `${basePath}/integrations/pixel`,
      icon: Radio,
      lockFeatureSlugs: [FEATURE_SLUGS.PIXEL],
    },
    {
      title: "Formulário de Captação",
      url: `${basePath}/integrations/lead-form`,
      icon: FileText,
      lockFeatureSlugs: [FEATURE_SLUGS.LEAD_FORM],
    },
    {
      title: "Formulários",
      url: `${basePath}/forms`,
      icon: FileText,
      featureSlug: FEATURE_SLUGS.PUBLIC_FORMS,
    },
    {
      title: "Corretor Studio MCP",
      url: `${basePath}/integrations/mcp`,
      icon: Bot,
      featureSlug: FEATURE_SLUGS.STUDIO_MCP,
    },
  ]

  const visibleComercial = comercialCandidates
    .filter((item) => canShowSidebarItem(item, snapshot))
    .map((item) => withVisibleChildren(item, snapshot))
  const visibleGestao = gestaoCandidates.filter((item) => canShowSidebarItem(item, snapshot))
  const visibleBackoffice = snapshot.isAssociateOwnAccount
    ? []
    : backofficeCandidates.filter((item) => canShowSidebarItem(item, snapshot))

  const hasEmailAccess =
    (isManager || snapshot.isTeamMaster || isCloser) &&
    (snapshot.hasAccess(FEATURE_SLUGS.EMAIL) ||
      snapshot.hasAccess(FEATURE_SLUGS.EMAIL_LANDING_PAGES) ||
      snapshot.hasAccess(FEATURE_SLUGS.RADAR) ||
      snapshot.isWaitlist(FEATURE_SLUGS.EMAIL) ||
      snapshot.isWaitlist(FEATURE_SLUGS.EMAIL_LANDING_PAGES) ||
      snapshot.isWaitlist(FEATURE_SLUGS.RADAR))
  const visibleEmail = hasEmailAccess
    ? emailCandidates.filter((item) => canShowSidebarItem(item, snapshot))
    : []

  const visibleIntegrations = integrationsHubCandidates.filter((item) => {
    if (item.featureSlug === FEATURE_SLUGS.PUBLIC_FORMS) {
      return canShowSidebarItem(item, snapshot)
    }
    return canAccessIntegrationsHub && canShowSidebarItem(item, snapshot)
  })

  const groups: SidebarGroupDefinition[] = [
    { id: "comercial", label: "Comercial", items: visibleComercial },
    { id: "gestao", label: "Gestão", items: visibleGestao },
    { id: "backoffice", label: "Backoffice", items: visibleBackoffice },
    { id: "email", label: "Email", items: visibleEmail },
    { id: "integrations", label: "Integrações", items: visibleIntegrations },
  ]

  return groups.filter((group) => group.items.length > 0)
}
