import { afterEach, describe, expect, mock, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"

let readOnly = false
mock.module("@/app/[supabaseId]/components/useIsReadOnlyAccess", () => ({
  useIsReadOnlyAccess: () => readOnly,
}))

const { RadarSegmentCard } = await import("./RadarSegmentCard")
const { RadarEmptyState } = await import("./RadarEmptyState")

const noop = () => {}
const customCard = (
  <RadarSegmentCard
    name="Leads quentes"
    description={null}
    count={12}
    variant="custom"
    mutationLock={false}
    onViewProfiles={noop}
    onCreateContactList={noop}
    onExport={noop}
    onEdit={noop}
    onDelete={noop}
    onGenerateChild={noop}
  />
)

afterEach(() => {
  readOnly = false
})

describe("Radar em somente leitura", () => {
  test("com acesso pleno o card libera o menu de edição e a criação de lista", () => {
    const markup = renderToStaticMarkup(customCard)

    expect(markup).toContain("Criar lista de contatos")
    expect(markup).not.toContain('data-testid="read-only-action-guard"')
  })

  test("em somente leitura o menu de edição e a criação de lista ficam desabilitados, mas ver perfis segue livre", () => {
    readOnly = true
    const markup = renderToStaticMarkup(customCard)

    expect(markup.match(/data-testid="read-only-action-guard"/g)).toHaveLength(2)
    expect(markup).toContain("Ver perfis")
    expect(markup).toContain("Exportar")
  })

  test("a ação do estado vazio (Novo segmento) fica protegida em somente leitura", () => {
    readOnly = true
    const markup = renderToStaticMarkup(
      <RadarEmptyState title="Nenhum segmento" description="Crie um segmento" actionLabel="Novo segmento" onAction={noop} />,
    )

    expect(markup).toContain('data-testid="read-only-action-guard"')
    expect(markup).toContain("Novo segmento")
  })
})
