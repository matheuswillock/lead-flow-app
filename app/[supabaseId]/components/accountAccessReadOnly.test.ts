import { describe, expect, test } from "bun:test"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import {
  getReadOnlyHomeHref,
  getReadOnlyWriteEntryRedirectHref,
  isReadOnlyAllowedPath,
} from "./accountAccessReadOnly"

const hasOnlyCrmAndWallet = (slug: string) =>
  slug === FEATURE_SLUGS.CRM || slug === FEATURE_SLUGS.CRM_WALLET
const hasNothing = () => false
const hasEverything = () => true

describe("isReadOnlyAllowedPath", () => {
  test("libera uma rota só se a conta tem pelo menos um dos slugs que ela exige", () => {
    expect(isReadOnlyAllowedPath("/conta-1/crm", false, hasOnlyCrmAndWallet)).toBe(true)
    expect(isReadOnlyAllowedPath("/conta-1/carteira", false, hasOnlyCrmAndWallet)).toBe(true)
    expect(isReadOnlyAllowedPath("/conta-1/carteira/lead-9", false, hasOnlyCrmAndWallet)).toBe(true)
    // Dashboard exige crm-dashboard, que não está no conjunto contratado deste teste —
    // prova de que a generalização olha o slug exigido, não um prefixo fixo de rota.
    expect(isReadOnlyAllowedPath("/conta-1/dashboard", false, hasOnlyCrmAndWallet)).toBe(false)
    expect(isReadOnlyAllowedPath("/conta-1/whatsapp", false, hasOnlyCrmAndWallet)).toBe(false)
  })

  test("generaliza: com tudo contratado, tudo que exige slug fica visível", () => {
    for (const area of ["crm", "carteira", "dashboard", "whatsapp", "radar", "email/campanhas"]) {
      expect(isReadOnlyAllowedPath(`/conta-1/${area}`, false, hasEverything)).toBe(true)
    }
  })

  test("sem nada contratado, só a rota de pagamento (pro master) e rotas sem slug obrigatório ficam de pé", () => {
    for (const area of ["crm", "carteira", "dashboard", "whatsapp"]) {
      expect(isReadOnlyAllowedPath(`/conta-1/${area}`, false, hasNothing)).toBe(false)
    }
    // Rotas sem slug de feature associado (ex.: notificações, conta) nunca são bloqueadas por feature.
    for (const area of ["notifications", "account", "docs", "subscription"]) {
      expect(isReadOnlyAllowedPath(`/conta-1/${area}`, false, hasNothing)).toBe(true)
    }
  })

  test("libera uma rota com múltiplos slugs aceitos quando a conta tem qualquer um deles", () => {
    const hasOnlyRadar = (slug: string) => slug === FEATURE_SLUGS.RADAR
    expect(isReadOnlyAllowedPath("/conta-1/integrations/webhooks", false, hasOnlyRadar)).toBe(true)
  })

  test("libera a página de pagamento só para o master", () => {
    expect(isReadOnlyAllowedPath("/pagamento/conta-1", true, hasNothing)).toBe(true)
    expect(isReadOnlyAllowedPath("/pagamento/conta-1", false, hasNothing)).toBe(false)
  })

  test("não confunde caminhos fora do padrão", () => {
    expect(isReadOnlyAllowedPath("", false, hasEverything)).toBe(false)
    expect(isReadOnlyAllowedPath(null, false, hasEverything)).toBe(false)
    expect(isReadOnlyAllowedPath(undefined, true, hasEverything)).toBe(false)
  })
})

describe("getReadOnlyHomeHref", () => {
  test("leva para o CRM da conta", () => {
    expect(getReadOnlyHomeHref("conta-1")).toBe("/conta-1/crm")
  })
})

describe("getReadOnlyWriteEntryRedirectHref", () => {
  const redirects: Array<[string, string, string]> = [
    ["/conta-1/forms/new", "", "/conta-1/forms"],
    ["/conta-1/forms/new", "?template=lead", "/conta-1/forms"],
    ["/conta-1/forms/new", "?preview=1", "/conta-1/forms"],
    ["/conta-1/forms/form-9", "", "/conta-1/forms"],
    ["/conta-1/forms/form-9/", "?preview=0", "/conta-1/forms"],
    ["/conta-1/landing-pages/new", "", "/conta-1/landing-pages"],
    ["/conta-1/landing-pages/new", "?edit=lp-3", "/conta-1/landing-pages"],
    ["/conta-1/email/templates/new", "", "/conta-1/email/templates"],
    ["/conta-1/email/templates/tpl-5", "", "/conta-1/email/templates"],
    ["/conta-1/integrations/webhooks/inbound/new", "?from_name=Meta", "/conta-1/integrations/webhooks/inbound"],
    ["/conta-1/integrations/webhooks/outbound/new", "", "/conta-1/integrations/webhooks/outbound"],
  ]

  test.each(redirects)("fecha a entrada de escrita %s%s", (pathname, query, expected) => {
    expect(getReadOnlyWriteEntryRedirectHref(pathname, new URLSearchParams(query))).toBe(expected)
  })

  const stayOpen: Array<[string, string]> = [
    ["/conta-1/forms", ""],
    ["/conta-1/forms/form-9", "?preview=1"],
    ["/conta-1/landing-pages", ""],
    // O listing ignora ?edit=; só /landing-pages/new abre o wizard.
    ["/conta-1/landing-pages", "?edit=lp-3"],
    ["/conta-1/landing-pages/analytics", "?landingPageId=lp-3"],
    ["/conta-1/email/templates", ""],
    ["/conta-1/email/campanhas", ""],
    ["/conta-1/integrations/webhooks", ""],
    ["/conta-1/integrations/webhooks/inbound", ""],
    ["/conta-1/integrations/webhooks/inbound/wh-1", ""],
    ["/conta-1/integrations/webhooks/outbound/wh-1", ""],
    ["/conta-1/integrations/webhooks/generic", ""],
    ["/conta-1/crm", ""],
    ["/pagamento/conta-1", ""],
  ]

  test.each(stayOpen)("mantém aberta a consulta %s%s", (pathname, query) => {
    expect(getReadOnlyWriteEntryRedirectHref(pathname, new URLSearchParams(query))).toBeNull()
  })

  test("aceita rota sem query e entradas vazias", () => {
    expect(getReadOnlyWriteEntryRedirectHref("/conta-1/forms/new")).toBe("/conta-1/forms")
    expect(getReadOnlyWriteEntryRedirectHref("/conta-1/forms/form-9", null)).toBe("/conta-1/forms")
    expect(getReadOnlyWriteEntryRedirectHref("")).toBeNull()
    expect(getReadOnlyWriteEntryRedirectHref(null)).toBeNull()
    expect(getReadOnlyWriteEntryRedirectHref("/conta-1")).toBeNull()
  })
})
