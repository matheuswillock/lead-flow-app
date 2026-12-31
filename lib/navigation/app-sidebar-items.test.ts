import { describe, expect, it } from "bun:test"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import {
  buildAppSidebarGroups,
  resolveSidebarItemState,
  type SidebarAccessSnapshot,
} from "./app-sidebar-items"

function makeSnapshot(overrides: Partial<SidebarAccessSnapshot> = {}): SidebarAccessSnapshot {
  const allowed = new Set<string>([
    FEATURE_SLUGS.CRM,
    FEATURE_SLUGS.CRM_DASHBOARD,
    FEATURE_SLUGS.CRM_SIMULATOR,
    FEATURE_SLUGS.CRM_CALENDAR,
    FEATURE_SLUGS.CRM_PERFORMANCE,
    FEATURE_SLUGS.CRM_WALLET,
    FEATURE_SLUGS.CRM_LEAD_TRANSFERS,
    FEATURE_SLUGS.WHATSAPP,
    FEATURE_SLUGS.STUDIO_MEET,
    FEATURE_SLUGS.EMAIL,
    FEATURE_SLUGS.EMAIL_TEMPLATES,
    FEATURE_SLUGS.EMAIL_CONTACTS,
    FEATURE_SLUGS.EMAIL_CAMPAIGNS,
    FEATURE_SLUGS.EMAIL_UNSUBSCRIBE,
    FEATURE_SLUGS.EMAIL_SETTINGS,
    FEATURE_SLUGS.EMAIL_LANDING_PAGES,
    FEATURE_SLUGS.RADAR,
    FEATURE_SLUGS.PUBLIC_FORMS,
    FEATURE_SLUGS.CONFIGURATION,
    FEATURE_SLUGS.API_CATALOG,
    FEATURE_SLUGS.WEBHOOKS,
    FEATURE_SLUGS.PIXEL,
    FEATURE_SLUGS.LEAD_FORM,
    FEATURE_SLUGS.STUDIO_MCP,
  ])
  const waitlist = new Set<string>([FEATURE_SLUGS.DIALER])
  const comingSoon = new Set<string>([FEATURE_SLUGS.DIALER])
  const beta = new Set<string>([FEATURE_SLUGS.WHATSAPP, FEATURE_SLUGS.RADAR])

  return {
    supabaseId: "sup-1",
    activeRole: "manager",
    isTeamMaster: true,
    activeFunctions: ["SDR", "CLOSER"],
    canCreateAccountUsers: true,
    canManageAccountTeams: true,
    hasTransferRoutes: true,
    canTransferAccountLeads: true,
    isAssociateOwnAccount: false,
    associadosQueue: true,
    unreadMessages: 0,
    hasAccess: (slug) => allowed.has(slug),
    showsBetaLabel: (slug) => beta.has(slug),
    isWaitlist: (slug) => waitlist.has(slug),
    isComingSoon: (slug) => comingSoon.has(slug),
    ...overrides,
  }
}

describe("app-sidebar-items", () => {
  it("Lixeira fica aninhada ao CRM e só aparece para gestor e master", () => {
    const crmChildren = (overrides: Partial<SidebarAccessSnapshot> = {}) =>
      buildAppSidebarGroups(makeSnapshot(overrides))
        .flatMap((group) => group.items)
        .find((item) => item.title === "CRM")
        ?.children?.map((child) => [child.title, child.url])
    const notManager = { isTeamMaster: false, canCreateAccountUsers: false, canManageAccountTeams: false }

    expect(crmChildren()).toEqual([["Lixeira", "/sup-1/leads-excluidos"]])
    expect(crmChildren({ ...notManager, activeRole: "manager" })).toEqual([["Lixeira", "/sup-1/leads-excluidos"]])
    expect(crmChildren({ ...notManager, activeRole: "operator" })).toEqual([])
  })

  it("organiza o menu nos 5 novos grupos e oculta Automações inativa e o bloco de Time", () => {
    const snapshot = makeSnapshot()
    const groups = buildAppSidebarGroups(snapshot)

    expect(groups.map((group) => group.label)).toEqual([
      "Comercial",
      "Gestão",
      "Backoffice",
      "Email",
      "Integrações",
    ])

    const comercialTitles = groups[0]?.items.map((item) => item.title) ?? []
    expect(comercialTitles).toEqual([
      "CRM",
      "Discador",
      "WhatsApp",
      "Studio Meet",
      "Simulador de Planos",
      "Calendário",
      "Transferências",
    ])
    expect(comercialTitles).not.toContain("Automações")

    const gestaoTitles = groups[1]?.items.map((item) => item.title) ?? []
    expect(gestaoTitles).toEqual(["Dashboard", "Performance", "Carteira", "Comissões"])

    const emailTitles = groups[3]?.items.map((item) => item.title) ?? []
    expect(emailTitles).toEqual([
      "Templates",
      "Contatos",
      "Campanhas",
      "Descadastro",
      "Configurações",
      "Landing pages",
      "Radar",
    ])

    const integrationsTitles = groups[4]?.items.map((item) => item.title) ?? []
    expect(integrationsTitles).toEqual([
      "Catálogo de API",
      "Webhooks",
      "Pixel",
      "Formulário de Captação",
      "Formulários",
      "Corretor Studio MCP",
    ])
  })

  it("mostra Discador navegável para Operator e Master quando há lista de espera", () => {
    const masterSnapshot = makeSnapshot({ isTeamMaster: true, activeRole: "manager" })
    const managerSnapshot = makeSnapshot({ isTeamMaster: false, activeRole: "manager" })
    const operatorSnapshot = makeSnapshot({
      isTeamMaster: false,
      activeRole: "operator",
      canCreateAccountUsers: false,
      canManageAccountTeams: false,
    })

    const masterDialer = buildAppSidebarGroups(masterSnapshot)[0]?.items.find(
      (item) => item.featureSlug === FEATURE_SLUGS.DIALER
    )
    const managerDialer = buildAppSidebarGroups(managerSnapshot)[0]?.items.find(
      (item) => item.featureSlug === FEATURE_SLUGS.DIALER
    )
    const operatorDialer = buildAppSidebarGroups(operatorSnapshot)[0]?.items.find(
      (item) => item.featureSlug === FEATURE_SLUGS.DIALER
    )

    expect(masterDialer).toBeDefined()
    expect(managerDialer).toBeDefined()
    expect(operatorDialer).toBeDefined()

    const masterState = resolveSidebarItemState(masterDialer!, masterSnapshot)
    const managerState = resolveSidebarItemState(managerDialer!, managerSnapshot)
    const operatorState = resolveSidebarItemState(operatorDialer!, operatorSnapshot)

    expect(masterState.badge?.label).toBe("Em breve")
    expect(masterState.disabled).toBe(false)

    expect(managerState.badge?.label).toBe("Em breve")
    expect(managerState.disabled).toBe(false)

    expect(operatorState.badge?.label).toBe("Em breve")
    expect(operatorState.disabled).toBe(false)
  })

  it("permite lista de espera sem badge Em breve", () => {
    const snapshot = makeSnapshot({
      isComingSoon: () => false,
    })
    const dialer = buildAppSidebarGroups(snapshot)[0]?.items.find(
      (item) => item.featureSlug === FEATURE_SLUGS.DIALER
    )

    expect(dialer).toBeDefined()
    expect(resolveSidebarItemState(dialer!, snapshot).badge).toBeNull()
  })

  it("exibe submenu de 4 rotas e badge Beta no Discador quando liberado", () => {
    const snapshot = makeSnapshot({
      hasAccess: () => true,
      isWaitlist: () => false,
      showsBetaLabel: (slug) => slug === FEATURE_SLUGS.DIALER,
    })
    const dialer = buildAppSidebarGroups(snapshot)[0]?.items.find(
      (item) => item.featureSlug === FEATURE_SLUGS.DIALER
    )

    expect(dialer).toBeDefined()
    expect(dialer?.children?.map((c) => c.title)).toEqual([
      "Operador",
      "Painel ao vivo",
      "Desempenho",
      "Operação e Base",
    ])
    expect(resolveSidebarItemState(dialer!, snapshot).badge?.label).toBe("Beta")
  })
})
