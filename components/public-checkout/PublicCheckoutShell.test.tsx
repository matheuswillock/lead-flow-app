import { describe, expect, it } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"
import { PublicCheckoutShell } from "./PublicCheckoutShell"

function render(provider?: Parameters<typeof PublicCheckoutShell>[0]["provider"]) {
  return renderToStaticMarkup(
    <PublicCheckoutShell issuedValue="20/10/2026" provider={provider}>
      <div />
    </PublicCheckoutShell>
  )
}

describe("PublicCheckoutShell footer", () => {
  it("mostra o logo do Asaas por padrão (fluxos legados)", () => {
    const html = render()

    expect(html).toContain("asaas-pagamentos-logo.svg")
    expect(html).not.toContain("AbacatePay")
  })

  it("mostra rótulo textual da AbacatePay, sem logo do Asaas, no pagamento do Abacate", () => {
    const html = render("ABACATE_PAY")

    expect(html).toContain("Pagamento processado pela AbacatePay")
    expect(html).not.toContain("asaas")
    expect(html).not.toContain("Asaas")
  })

  it("não mostra marca de provider enquanto o provider ainda não foi resolvido", () => {
    const html = render(null)

    expect(html).toContain("Ambiente seguro")
    expect(html).not.toContain("Asaas")
    expect(html).not.toContain("AbacatePay")
  })
})

describe("PublicCheckoutShell sair", () => {
  const renderLight = (showSignOut?: boolean) =>
    renderToStaticMarkup(
      <PublicCheckoutShell variant="light" issuedValue="" showSignOut={showSignOut}>
        <div />
      </PublicCheckoutShell>
    )

  it("não mostra Sair por padrão (checkouts públicos sem sessão)", () => {
    expect(renderLight()).not.toContain("Sair")
  })

  it("mostra Sair no cabeçalho claro quando a página logada liga a prop, com alvo de 44 px no celular", () => {
    const html = renderLight(true)

    expect(html).toContain("Sair")
    expect(html).toContain("max-lg:min-h-11")
    expect(html.match(/<header/g)).toHaveLength(1)
  })
})
