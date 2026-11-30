import { describe, expect, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"
import { Button } from "@/components/ui/button"
import { READ_ONLY_ACTION_TOOLTIP, ReadOnlyActionGuard } from "./ReadOnlyActionGuard"

describe("ReadOnlyActionGuard", () => {
  test("renderiza o botão normal quando a conta não está em somente leitura", () => {
    const markup = renderToStaticMarkup(
      <ReadOnlyActionGuard isReadOnly={false}>
        <Button type="button">Adicionar novo lead</Button>
      </ReadOnlyActionGuard>,
    )

    expect(markup).toContain("Adicionar novo lead")
    expect(markup).not.toContain('data-testid="read-only-action-guard"')
    expect(markup).not.toContain('disabled=""')
    expect(markup).not.toContain('aria-disabled="true"')
  })

  test("desabilita o botão e adiciona wrapper focável com explicação em somente leitura", () => {
    const markup = renderToStaticMarkup(
      <ReadOnlyActionGuard isReadOnly>
        <Button type="button">Adicionar novo lead</Button>
      </ReadOnlyActionGuard>,
    )

    expect(markup).toContain("Adicionar novo lead")
    expect(markup).toContain('data-testid="read-only-action-guard"')
    expect(markup).toContain('tabindex="0"')
    expect(markup).toContain('role="group"')
    expect(markup).toContain("disabled")
    expect(markup).toContain('aria-disabled="true"')
    expect(markup).toContain(`aria-label="${READ_ONLY_ACTION_TOOLTIP}"`)
  })
})
