import { expect, mock, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"

let currentPathname: string | null = null
let currentSearch = ""
const actualNavigation = await import("next/navigation")
mock.module("next/navigation", () => ({
  ...actualNavigation,
  usePathname: () => currentPathname,
  useSearchParams: () => new URLSearchParams(currentSearch),
  useParams: () => ({ supabaseId: "conta-1" }),
  useRouter: () => ({ replace: () => undefined }),
}))

// Por padrão, nenhum slug concedido (mesmo fallback "falha fechado" do componente quando
// o provedor real não está montado); testes de somente leitura sobrescrevem por caso.
let currentHasAccess: (slug: string) => boolean = () => false
mock.module("@/app/context/FeatureAccessContext", () => ({
  useOptionalFeatureAccess: () => ({ hasAccess: currentHasAccess }),
}))

const { AccountAccessGate } = await import("./AccountAccessGate")

const PAYMENT_PATH = "/pagamento/conta-1"
const PAYMENT_HREF = 'href="/pagamento/conta-1"'

function renderGate({
  pathname,
  reason,
  isBillingOwner,
}: {
  pathname: string
  reason: "banned" | "past_due" | "suspended" | "canceled" | "subscription_unavailable"
  isBillingOwner: boolean
}) {
  currentPathname = pathname
  return renderToStaticMarkup(
    <AccountAccessGate decision={{ state: "restricted", reason, isBillingOwner }}>
      <section data-testid="platform-content">pagamento e CRM</section>
    </AccountAccessGate>
  )
}

test("master pausado recebe o botão de pagamento, sem o WhatsApp", () => {
  const markup = renderGate({ pathname: "/conta-1/dashboard", reason: "past_due", isBillingOwner: true })

  expect(markup).toContain("Seu acesso está pausado")
  expect(markup).toContain("Reativar assinatura")
  expect(markup).toContain(PAYMENT_HREF)
  expect(markup).not.toContain("wa.me")
  expect(markup).not.toContain("pagamento e CRM")
})

test("quem não é master vê só o aviso, sem botão de pagamento nem WhatsApp", () => {
  const markup = renderGate({ pathname: "/conta-1/dashboard", reason: "past_due", isBillingOwner: false })

  expect(markup).toContain("Avise o administrador desta conta")
  expect(markup).not.toContain("Reativar assinatura")
  expect(markup).not.toContain("/pagamento/")
  expect(markup).not.toContain("wa.me")
})

test("banido, mesmo master, só fala com o time de assinaturas", () => {
  const markup = renderGate({ pathname: "/conta-1/dashboard", reason: "banned", isBillingOwner: true })

  expect(markup).toContain("Falar com o time de assinaturas")
  expect(markup).toContain("wa.me")
  expect(markup).not.toContain("Reativar assinatura")
})

test("libera a página de pagamento só para o master que pode pagar", () => {
  const owner = renderGate({ pathname: PAYMENT_PATH, reason: "suspended", isBillingOwner: true })

  expect(owner).toContain("pagamento e CRM")
  expect(owner).not.toContain("Seu acesso está pausado")
})

test("mantém a tela pausada na página de pagamento para quem não pode usá-la", () => {
  const member = renderGate({ pathname: PAYMENT_PATH, reason: "past_due", isBillingOwner: false })
  const bannedOwner = renderGate({ pathname: PAYMENT_PATH, reason: "banned", isBillingOwner: true })
  const unavailableOwner = renderGate({
    pathname: PAYMENT_PATH,
    reason: "subscription_unavailable",
    isBillingOwner: true,
  })

  for (const markup of [member, bannedOwner, unavailableOwner]) {
    expect(markup).toContain("Seu acesso está pausado")
    expect(markup).not.toContain("pagamento e CRM")
  }
})

test("a liberação vale só para a rota de pagamento: o resto segue pausado para o master", () => {
  for (const pathname of ["/conta-1/subscription", "/pagamento/conta-1/extra"]) {
    const markup = renderGate({ pathname, reason: "past_due", isBillingOwner: true })

    expect(markup).toContain("Seu acesso está pausado")
    expect(markup).not.toContain("pagamento e CRM")
  }
})

test("renderiza apenas a navegação restrita, sem conteúdo da plataforma, para conta restrita", () => {
  const markup = renderToStaticMarkup(
    <AccountAccessGate decision={{ state: "restricted", reason: "past_due" }}>
      <aside data-testid="sidebar">sidebar</aside>
      <header data-testid="header">header</header>
      <section data-testid="platform-content">dados financeiros e CRM</section>
    </AccountAccessGate>
  )

  expect(markup).toContain("Seu acesso está pausado")
  expect(markup).toContain('data-testid="restricted-access-sidebar"')
  expect(markup).toContain("Trocar de time")
  expect(markup).toContain("Sair")
  expect(markup).not.toContain("data-testid=\"sidebar\"")
  expect(markup).not.toContain("data-testid=\"header\"")
  expect(markup).not.toContain("dados financeiros e CRM")
  expect(markup).toContain("w-full max-w-md")
  expect(markup).toContain("p-4")
  // Sem ser o master (quem paga), não há botão de reativar nem WhatsApp: só a orientação.
  expect(markup).not.toContain("Reativar assinatura")
  expect(markup).not.toContain("wa.me")
  expect(markup).toContain("Avise o administrador desta conta")
})

test("na carência mostra o aviso de vencimento sobre o conteúdo, sem bloquear", () => {
  const markup = renderToStaticMarkup(
    <AccountAccessGate
      decision={{
        state: "allowed",
        temporaryAccessGranted: true,
        temporaryAccessUntil: "2026-11-08T03:00:00.000Z",
        billingGraceUntil: "2026-11-08T03:00:00.000Z",
      }}
      decisionResolved
    >
      <section data-testid="platform-content">dados financeiros e CRM</section>
    </AccountAccessGate>
  )

  expect(markup).toContain("A assinatura desta conta está pendente")
  expect(markup).toContain("dados financeiros e CRM")
})

test("concessão operacional (sem billingGraceUntil) não mostra aviso de vencimento", () => {
  const markup = renderToStaticMarkup(
    <AccountAccessGate
      decision={{ state: "allowed", temporaryAccessGranted: true, temporaryAccessUntil: null }}
      decisionResolved
    >
      <section>conteúdo</section>
    </AccountAccessGate>
  )

  expect(markup).not.toContain("venceu")
})

test("falha fechado quando a decisão autenticada não foi resolvida", () => {
  const markup = renderToStaticMarkup(
    <AccountAccessGate decision={null} decisionResolved>
      <section data-testid="platform-content">dados financeiros e CRM</section>
    </AccountAccessGate>
  )

  expect(markup).toContain("Seu acesso está pausado")
  expect(markup).not.toContain("dados financeiros e CRM")
})

test("libera o conteúdo para conta com acesso permitido", () => {
  const markup = renderToStaticMarkup(
    <AccountAccessGate decision={{ state: "allowed" }} decisionResolved>
      <section data-testid="platform-content">dados financeiros e CRM</section>
    </AccountAccessGate>
  )

  expect(markup).toContain("dados financeiros e CRM")
  expect(markup).not.toContain("Seu acesso está pausado")
})

test("sessão na URL de outra conta sem decisão resolvida nunca exibe pausa alheia", () => {
  // Cenário do incidente: sessão de A na URL de B. O bootstrap server-side
  // recusa o mismatch (retorna null), então o gate recebe decision
  // indefinida + não resolvida e deve renderizar o conteúdo — jamais a
  // tela de pausa da conta da URL.
  const markup = renderToStaticMarkup(
    <AccountAccessGate decision={undefined} decisionResolved={false}>
      <section data-testid="platform-content">dados financeiros e CRM</section>
    </AccountAccessGate>
  )

  expect(markup).toContain("dados financeiros e CRM")
  expect(markup).not.toContain("Seu acesso está pausado")
})

function renderReadOnlyGate({ pathname, isBillingOwner }: { pathname: string; isBillingOwner: boolean }) {
  currentPathname = pathname
  return renderToStaticMarkup(
    <AccountAccessGate decision={{ state: "read_only", reason: "past_due", isBillingOwner }}>
      <section data-testid="platform-content">conteúdo da rota</section>
    </AccountAccessGate>
  )
}

test("somente leitura mantém visível o que a conta já tinha contratado (CRM e Carteira)", () => {
  currentHasAccess = (slug) => slug === "crm" || slug === "crm-wallet"
  try {
    for (const pathname of ["/conta-1/crm", "/conta-1/carteira", "/conta-1/carteira/lead-9"]) {
      const markup = renderReadOnlyGate({ pathname, isBillingOwner: false })

      expect(markup).toContain("conteúdo da rota")
      expect(markup).not.toContain("read-only-redirect")
    }
  } finally {
    currentHasAccess = () => false
  }
})

test("somente leitura esconde o que a conta não tinha contratado e leva ao CRM", () => {
  currentHasAccess = (slug) => slug === "crm" || slug === "crm-wallet"
  try {
    for (const pathname of ["/conta-1/dashboard", "/conta-1/email/campanhas", "/conta-1/whatsapp"]) {
      const markup = renderReadOnlyGate({ pathname, isBillingOwner: true })

      expect(markup).not.toContain("conteúdo da rota")
      expect(markup).toContain("read-only-redirect")
      expect(markup).toContain('data-href="/conta-1/crm"')
    }
  } finally {
    currentHasAccess = () => false
  }
})

test("somente leitura libera rotas sem slug de feature (ex.: assinatura), mesmo sem nada contratado", () => {
  const markup = renderReadOnlyGate({ pathname: "/conta-1/subscription", isBillingOwner: true })

  expect(markup).toContain("conteúdo da rota")
})

test("somente leitura libera a página de pagamento só para o master", () => {
  const owner = renderReadOnlyGate({ pathname: "/pagamento/conta-1", isBillingOwner: true })
  const member = renderReadOnlyGate({ pathname: "/pagamento/conta-1", isBillingOwner: false })

  expect(owner).toContain("conteúdo da rota")
  expect(member).not.toContain("conteúdo da rota")
  expect(member).toContain("read-only-redirect")
})

function renderGateWithDecision(
  decision: React.ComponentProps<typeof AccountAccessGate>["decision"],
  pathname: string,
  search = ""
) {
  currentPathname = pathname
  currentSearch = search
  try {
    return renderToStaticMarkup(
      <AccountAccessGate decision={decision} decisionResolved>
        <section data-testid="platform-content">conteúdo da rota</section>
      </AccountAccessGate>
    )
  } finally {
    currentSearch = ""
  }
}

test("somente leitura fecha entradas de escrita abertas por URL e volta à lista, sem montar o editor", () => {
  currentHasAccess = () => true
  const decision = { state: "read_only", reason: "past_due", isBillingOwner: true } as const
  try {
    const cases: Array<[string, string, string]> = [
      ["/conta-1/forms/new", "", "/conta-1/forms"],
      ["/conta-1/forms/form-9", "", "/conta-1/forms"],
      ["/conta-1/landing-pages/new", "?edit=lp-3", "/conta-1/landing-pages"],
      ["/conta-1/email/templates/tpl-5", "", "/conta-1/email/templates"],
      ["/conta-1/integrations/webhooks/inbound/new", "", "/conta-1/integrations/webhooks/inbound"],
    ]
    for (const [pathname, search, href] of cases) {
      const markup = renderGateWithDecision(decision, pathname, search)

      expect(markup).not.toContain("conteúdo da rota")
      expect(markup).toContain("read-only-redirect")
      expect(markup).toContain(`data-href="${href}"`)
    }
  } finally {
    currentHasAccess = () => false
  }
})

test("somente leitura mantém listas, preview e detalhes de consulta", () => {
  currentHasAccess = () => true
  const decision = { state: "read_only", reason: "past_due", isBillingOwner: true } as const
  try {
    const cases: Array<[string, string]> = [
      ["/conta-1/forms", ""],
      ["/conta-1/forms/form-9", "?preview=1"],
      ["/conta-1/landing-pages/analytics", ""],
      ["/conta-1/integrations/webhooks/outbound/wh-1", ""],
    ]
    for (const [pathname, search] of cases) {
      const markup = renderGateWithDecision(decision, pathname, search)

      expect(markup).toContain("conteúdo da rota")
      expect(markup).not.toContain("read-only-redirect")
    }
  } finally {
    currentHasAccess = () => false
  }
})

test("conta ativa ou em carência abre as telas de criar e editar normalmente", () => {
  currentHasAccess = () => true
  const grace = {
    state: "allowed",
    temporaryAccessGranted: true,
    temporaryAccessUntil: "2026-11-08T03:00:00.000Z",
    billingGraceUntil: "2026-11-08T03:00:00.000Z",
  } as const
  try {
    for (const decision of [{ state: "allowed" } as const, grace]) {
      for (const pathname of ["/conta-1/forms/new", "/conta-1/forms/form-9", "/conta-1/email/templates/tpl-5"]) {
        const markup = renderGateWithDecision(decision, pathname)

        expect(markup).toContain("conteúdo da rota")
        expect(markup).not.toContain("read-only-redirect")
      }
    }
  } finally {
    currentHasAccess = () => false
  }
})

test("somente leitura já na rota do CRM sem slug crm não entra em loop de redirecionamento", () => {
  currentHasAccess = () => false
  const markup = renderReadOnlyGate({ pathname: "/conta-1/crm", isBillingOwner: false })

  expect(markup).not.toContain("read-only-redirect")
  expect(markup).toContain("Seu acesso está pausado")
})
