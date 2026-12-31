import { describe, expect, it } from "bun:test"
import {
  isAuthRedirectRoute,
  isBackofficeAppRoute,
  isLegacyTenantRoute,
  isPublicPageRoute,
  isSensitiveRoute,
  isTenantAppRoute,
  parseTenantPath,
  requiresAuth,
  requiresManagerRole,
  requiresSessionPage,
  resolveLegacyBillingGracePaymentPath,
} from "@/lib/proxy/route-access"

const USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
const USER_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"

describe("requiresSessionPage", () => {
  it("exige sessão em /adquirir/creditos e /oauth/mcp/consent e as tira das páginas públicas", () => {
    expect(requiresSessionPage("/adquirir/creditos")).toBe(true)
    expect(isPublicPageRoute("/adquirir/creditos")).toBe(false)
    expect(requiresSessionPage("/oauth/mcp/consent")).toBe(true)
    expect(isPublicPageRoute("/oauth/mcp/consent")).toBe(false)
  })

  it("exige sessão no checkout de regularização e no checkout de add-on", () => {
    expect(requiresSessionPage(`/pagamento/${USER_A}`)).toBe(true)
    expect(requiresSessionPage("/addon-checkout/pending-1")).toBe(true)
    expect(isPublicPageRoute("/addon-checkout/pending-1")).toBe(false)
  })

  it("não afeta rotas públicas nem o app autenticado", () => {
    expect(requiresSessionPage("/recursos")).toBe(false)
    expect(requiresSessionPage("/adquirir/creditos/outra")).toBe(false)
    expect(requiresSessionPage(`/${USER_A}/crm`)).toBe(false)
    expect(requiresSessionPage("/pagamentos")).toBe(false)
  })
})

describe("resolveLegacyBillingGracePaymentPath", () => {
  it("manda a rota antiga da regularização para a página própria do checkout", () => {
    expect(resolveLegacyBillingGracePaymentPath(`/${USER_A}/billing-grace-payment`)).toBe(`/pagamento/${USER_A}`)
    expect(resolveLegacyBillingGracePaymentPath(`/${USER_A}/billing-grace-payment/`)).toBe(`/pagamento/${USER_A}`)
  })

  it("ignora outros caminhos e segmentos que não são UUID", () => {
    expect(resolveLegacyBillingGracePaymentPath(`/${USER_A}/radar`)).toBeNull()
    expect(resolveLegacyBillingGracePaymentPath("/nao-uuid/billing-grace-payment")).toBeNull()
    expect(resolveLegacyBillingGracePaymentPath(`/pagamento/${USER_A}`)).toBeNull()
  })
})

describe("parseTenantPath", () => {
  it("parses tenant routes with UUID prefix", () => {
    const parsed = parseTenantPath(`/${USER_A}/whatsapp`)
    expect(parsed).toEqual({
      tenantId: USER_A,
      routePath: "/whatsapp",
    })
  })

  it("returns null for non-UUID first segment", () => {
    expect(parseTenantPath("/not-a-uuid/crm")).toBeNull()
  })

  it("returns null when only UUID segment is present", () => {
    expect(parseTenantPath(`/${USER_A}`)).toBeNull()
  })
})

describe("requiresAuth", () => {
  it("requires auth for tenant whatsapp route", () => {
    expect(requiresAuth(`/${USER_A}/whatsapp`)).toBe(true)
    expect(isTenantAppRoute(`/${USER_A}/whatsapp`)).toBe(true)
  })

  it("requires auth for legacy crm route", () => {
    expect(requiresAuth("/crm")).toBe(true)
    expect(isLegacyTenantRoute("/crm")).toBe(true)
  })

  it("detects tenant mismatch candidates", () => {
    const parsed = parseTenantPath(`/${USER_B}/crm`)
    expect(parsed?.tenantId).toBe(USER_B)
    expect(parsed?.tenantId).not.toBe(USER_A)
  })
})

describe("isPublicPageRoute", () => {
  it("allows lead-form paths", () => {
    expect(isPublicPageRoute("/lead-form/some-id")).toBe(true)
  })

  it("allows backoffice public lead form path", () => {
    expect(isPublicPageRoute("/backoffice-lead-form")).toBe(true)
    expect(isPublicPageRoute("/backoffice-agendamento")).toBe(true)
    expect(isPublicPageRoute("/backoffice-agendamento/token")).toBe(true)
  })


  it("permite o renderer público, mas não confunde a rota autenticada do time", () => {
    expect(isPublicPageRoute("/forms/formulario-publico")).toBe(true)
    expect(isPublicPageRoute(`/${USER_A}/forms`)).toBe(false)
    expect(requiresAuth(`/${USER_A}/forms`)).toBe(true)
  })

  it("does not treat sign-in as a generic public page", () => {
    expect(isPublicPageRoute("/sign-in")).toBe(false)
  })

  it("allows public offer share paths", () => {
    expect(isPublicPageRoute("/proposta/expirada")).toBe(true)
  })

  it("allows private commercial proposal links without a session", () => {
    expect(isPublicPageRoute("/proposta/some-token")).toBe(true)
    expect(requiresAuth("/proposta/some-token")).toBe(false)
    expect(isPublicPageRoute("/proposta")).toBe(false)
  })

  it("allows public document request paths", () => {
    expect(isPublicPageRoute("/documentos")).toBe(true)
    expect(isPublicPageRoute("/documentos/some-token")).toBe(true)
  })

  it("abre o autocadastro do funcionário sem login, mas não a raiz", () => {
    expect(isPublicPageRoute("/cadastro/some-token")).toBe(true)
    expect(requiresAuth("/cadastro/some-token")).toBe(false)
    expect(isPublicPageRoute("/cadastro")).toBe(false)
  })

  it("allows public adhesion share paths", () => {
    expect(isPublicPageRoute("/adesao/some-token")).toBe(true)
  })

  it("allows the exact public self-checkout page, not the tokenized checkout paths", () => {
    expect(isPublicPageRoute("/checkout")).toBe(true)
    expect(requiresAuth("/checkout")).toBe(false)
    expect(isPublicPageRoute("/checkout/some-token")).toBe(false)
    expect(isPublicPageRoute("/checkoutx")).toBe(false)
  })
})

describe("isAuthRedirectRoute", () => {
  it("marks sign-in as auth redirect route", () => {
    expect(isAuthRedirectRoute("/sign-in")).toBe(true)
  })
})

describe("requiresManagerRole", () => {
  it("usuários e times exige login, e o nível de cada time é conferido pela API", () => {
    expect(requiresManagerRole(`/${USER_A}/manager-users`)).toBe(false)
    expect(requiresAuth(`/${USER_A}/manager-users`)).toBe(true)
  })

  it("requires manager for legacy integrations route", () => {
    expect(requiresManagerRole("/integrations")).toBe(true)
  })

  it("comissões são só do gestor", () => {
    expect(requiresManagerRole(`/${USER_A}/comissoes`)).toBe(true)
  })


  it("delega formulários às permissões dinâmicas de edição e aprovação", () => {
    expect(requiresManagerRole(`/${USER_A}/forms`)).toBe(false)
  })

  it("leads excluídos é só do gestor (master ou gerente)", () => {
    expect(requiresManagerRole(`/${USER_A}/leads-excluidos`)).toBe(true)
    expect(isTenantAppRoute(`/${USER_A}/leads-excluidos`)).toBe(true)
    expect(requiresAuth(`/${USER_A}/leads-excluidos`)).toBe(true)
  })

})

describe("tenant associados route", () => {
  it("parses associados as tenant app route", () => {
    expect(isTenantAppRoute(`/${USER_A}/associados`)).toBe(true)
    expect(parseTenantPath(`/${USER_A}/associados`)?.routePath).toBe("/associados")
  })
})

describe("isSensitiveRoute", () => {
  it("marks backoffice routes as sensitive", () => {
    expect(isSensitiveRoute("/backoffice/clients")).toBe(true)
  })
})

describe("isBackofficeAppRoute", () => {
  it("matches /backoffice and its sub-routes", () => {
    expect(isBackofficeAppRoute("/backoffice")).toBe(true)
    expect(isBackofficeAppRoute("/backoffice/clients")).toBe(true)
    expect(isBackofficeAppRoute("/backoffice/emails/campanhas")).toBe(true)
  })

  it("does not match sibling public routes that merely share the prefix string", () => {
    expect(isBackofficeAppRoute("/backoffice-email-unsubscribe/some-token")).toBe(false)
    expect(isBackofficeAppRoute("/backoffice-lead-form")).toBe(false)
  })

  it("keeps isSensitiveRoute consistent with the same exact-segment rule", () => {
    expect(isSensitiveRoute("/backoffice-email-unsubscribe/some-token")).toBe(false)
  })
})
