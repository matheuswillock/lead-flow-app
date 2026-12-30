export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const PUBLIC_PAGE_ROUTES = [
  "/",
  "/operator-confirmed",
  "/pix-confirmed",
  "/set-password",
  "/forgot-password",
  "/adesao/expirado",
  "/auth/callback",
  "/terms",
  "/privacy-policy",
  "/cookies",
  "/recursos",
  "/checkout-return",
  "/lead-form",
  "/backoffice-lead-form",
  "/agendamento",
  "/backoffice-agendamento",
  "/checkout",
  "/sentry-example-page",
  "/documentos",
  "/llm",
] as const

/** Prefixos públicos (match por startsWith). */
const PUBLIC_PAGE_ROUTE_PREFIXES = [
  "/recursos/",
  "/lead-form/",
  "/forms/",
  "/conversao/",
  "/conversation/",
  "/agendamento/",
  "/backoffice-agendamento/",
  "/proposta/",
  "/adesao/",
  "/cotacao/",
  "/cadastro/",
  "/documentos/",
] as const

export const TENANT_ROUTE_PREFIXES = [
  "/dashboard",
  "/crm",
  "/discador",
  "/lead-transfers",
  "/leads-excluidos",
  "/associados",
  "/calendar",
  "/performance",
  "/pme-simulador",
  "/carteira",
  "/comissoes",
  "/teams",
  "/manager-users",
  "/integrations/webhooks",
  "/integrations/api-catalog",
  "/integrations/mcp",
  "/integrations/pixel",
  "/integrations/lead-form",
  "/integrations",
  "/forms",
  "/landing-pages",
  "/whatsapp/configuracoes",
  "/whatsapp",
  "/radar",
  "/email/templates",
  "/email/contatos",
  "/email/campanhas",
  "/email/historico",
  "/email/configuracoes",
  "/email/descadastro",
  "/email",
  "/account",
  "/board",
  "/pipeline",
  "/notifications",
  "/docs",
  "/subscription",
] as const

/**
 * `/manager-users` não entra aqui: o nível agora é por time e este filtro só conhece o papel do
 * cadastro. Quem barra é a API da tela, pelo vínculo de cada time.
 */
export const MANAGER_ONLY_ROUTE_PREFIXES = ["/integrations", "/comissoes", "/leads-excluidos"] as const

export const AUTH_REDIRECT_ROUTES = ["/sign-in"] as const

export type TenantPath = {
  tenantId: string
  routePath: string
}

export function parseTenantPath(pathname: string): TenantPath | null {
  const segments = pathname.split("/").filter(Boolean)
  if (segments.length < 2) return null

  const tenantId = segments[0]
  if (!UUID_RE.test(tenantId)) return null

  const routePath = `/${segments.slice(1).join("/")}`
  return { tenantId, routePath }
}

export function isAuthRedirectRoute(pathname: string): boolean {
  return (AUTH_REDIRECT_ROUTES as readonly string[]).includes(pathname)
}

export function isPublicPageRoute(pathname: string): boolean {
  if ((PUBLIC_PAGE_ROUTES as readonly string[]).includes(pathname)) {
    return true
  }

  return PUBLIC_PAGE_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix))
}

/** Páginas fora do app tenant que só abrem com sessão; sem ela vão ao login e voltam. */
const SESSION_REQUIRED_PAGE_ROUTES = ["/adquirir/creditos", "/oauth/mcp/consent"] as const

/** Checkouts fora do shell da conta: o usuário precisa estar logado para pagar e voltar ao app. */
const SESSION_REQUIRED_PAGE_PREFIXES = ["/pagamento/", "/addon-checkout/"] as const

export function requiresSessionPage(pathname: string): boolean {
  if ((SESSION_REQUIRED_PAGE_ROUTES as readonly string[]).includes(pathname)) return true
  return SESSION_REQUIRED_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix))
}

/**
 * Rota antiga da regularização, dentro do shell da conta. Redireciona para `/pagamento/{id}`,
 * a página própria do checkout. Retorna null quando o caminho não é a rota antiga.
 */
export function resolveLegacyBillingGracePaymentPath(pathname: string): string | null {
  const match = /^\/([^/]+)\/billing-grace-payment\/?$/.exec(pathname)
  if (!match || !UUID_RE.test(match[1])) return null
  return `/pagamento/${match[1]}`
}

export function isLegacyTenantRoute(pathname: string): boolean {
  return TENANT_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
}

export function isTenantAppRoute(pathname: string): boolean {
  return parseTenantPath(pathname) !== null
}

export function requiresAuth(pathname: string): boolean {
  return isLegacyTenantRoute(pathname) || isTenantAppRoute(pathname)
}

/**
 * Match exato de segmento para `/backoffice` — evita que rotas irmãs como
 * `/backoffice-email-unsubscribe` ou `/backoffice-lead-form` sejam tratadas
 * como parte do app autenticado do backoffice por um `startsWith` ingênuo.
 */
export function isBackofficeAppRoute(pathname: string): boolean {
  return pathname === "/backoffice" || pathname.startsWith("/backoffice/")
}

function resolveAppRoutePath(pathname: string): string {
  const tenant = parseTenantPath(pathname)
  if (tenant) return tenant.routePath
  return pathname
}

export function requiresManagerRole(pathname: string): boolean {
  const routePath = resolveAppRoutePath(pathname)
  return MANAGER_ONLY_ROUTE_PREFIXES.some(
    (prefix) => routePath === prefix || routePath.startsWith(`${prefix}/`)
  )
}

export function isSensitiveRoute(pathname: string): boolean {
  return requiresAuth(pathname) || requiresSessionPage(pathname) || isBackofficeAppRoute(pathname)
}
