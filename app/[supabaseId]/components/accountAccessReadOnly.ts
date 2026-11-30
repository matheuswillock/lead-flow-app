/**
 * Somente leitura (carência de cobrança expirada): continua tudo que a conta já tinha
 * contratado antes, só em modo leitura. A rota é liberada quando ela não exige nenhum
 * slug de feature, ou quando a conta tem acesso a pelo menos um dos slugs que ela exige
 * (mesma regra que `LayoutContent` já usa pra decidir `shouldBlockByFeature`, pra não
 * duplicar essa lógica uma terceira vez). A página de pagamento fica liberada só pro
 * master (quem resolve a cobrança).
 */
import { getFeatureSlugsForAppPath } from "@/lib/features/feature-route-access"

const PAYMENT_PATH_PATTERN = /^\/pagamento\/[^/]+\/?$/

export function isReadOnlyAllowedPath(
  pathname: string | null | undefined,
  isBillingOwner: boolean,
  hasAccess: (slug: string) => boolean
): boolean {
  if (!pathname) return false
  if (PAYMENT_PATH_PATTERN.test(pathname)) return isBillingOwner
  const requiredSlugs = getFeatureSlugsForAppPath(pathname)
  if (requiredSlugs.length === 0) return true
  return requiredSlugs.some(hasAccess)
}

type SearchParamsLike = { get(name: string): string | null }

type WriteEntryRule = {
  pattern: RegExp
  listPath: string
  /** Query que transforma a mesma rota numa visualização (sem editar). */
  viewOnlyQuery?: [name: string, value: string]
}

// Telas de criar/editar/wizard/editor abertas por URL: o botão que leva até elas já fica
// desabilitado em leitura, e aqui fecha-se quem digita o endereço. Telas de detalhe e
// consulta (ex.: detalhe de webhook, analytics) não entram. A ordem importa: vence a primeira.
const WRITE_ENTRY_RULES: WriteEntryRule[] = [
  { pattern: /^\/forms\/new\/?$/, listPath: "/forms" },
  // /forms/<id> é o wizard de edição; com ?preview=1 só renderiza o formulário.
  { pattern: /^\/forms\/[^/]+\/?$/, listPath: "/forms", viewOnlyQuery: ["preview", "1"] },
  // Cobre também o modo de edição (/landing-pages/new?edit=<id>).
  { pattern: /^\/landing-pages\/new\/?$/, listPath: "/landing-pages" },
  // /email/templates/new e /email/templates/<id> abrem o mesmo editor.
  { pattern: /^\/email\/templates\/[^/]+\/?$/, listPath: "/email/templates" },
  { pattern: /^\/integrations\/webhooks\/inbound\/new\/?$/, listPath: "/integrations/webhooks/inbound" },
  { pattern: /^\/integrations\/webhooks\/outbound\/new\/?$/, listPath: "/integrations/webhooks/outbound" },
]

/** Lista para onde mandar quem, em leitura, abriu uma entrada de escrita; `null` se a rota não é uma. */
export function getReadOnlyWriteEntryRedirectHref(
  pathname: string | null | undefined,
  search?: SearchParamsLike | null
): string | null {
  const [supabaseId, ...rest] = (pathname ?? "").split("/").filter(Boolean)
  if (!supabaseId || rest.length === 0) return null
  const route = `/${rest.join("/")}`
  const rule = WRITE_ENTRY_RULES.find((item) => item.pattern.test(route))
  if (!rule) return null
  if (rule.viewOnlyQuery && search?.get(rule.viewOnlyQuery[0]) === rule.viewOnlyQuery[1]) return null
  return `/${supabaseId}${rule.listPath}`
}

export function getReadOnlyHomeHref(supabaseId: string): string {
  return `/${supabaseId}/crm`
}
