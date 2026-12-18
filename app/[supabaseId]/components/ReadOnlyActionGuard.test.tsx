import { describe, expect, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"
import { Button } from "@/components/reui/button"
import { Dialog, DialogTrigger } from "@/components/reui/dialog"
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

  test("preserva props injetadas por Slot/DialogTrigger quando não está em somente leitura", () => {
    const markup = renderToStaticMarkup(
      <Dialog>
        <DialogTrigger asChild>
          <ReadOnlyActionGuard isReadOnly={false}>
            <Button type="button">+ Nova Lista</Button>
          </ReadOnlyActionGuard>
        </DialogTrigger>
      </Dialog>,
    )

    expect(markup).toContain("+ Nova Lista")
    expect(markup).toContain('aria-haspopup="dialog"')
    expect(markup).toContain('aria-expanded="false"')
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

  test("não repassa props do DialogTrigger e mantém o botão desabilitado quando está em somente leitura", () => {
    const markup = renderToStaticMarkup(
      <Dialog>
        <DialogTrigger asChild>
          <ReadOnlyActionGuard isReadOnly>
            <Button type="button">+ Nova Lista</Button>
          </ReadOnlyActionGuard>
        </DialogTrigger>
      </Dialog>,
    )

    expect(markup).toContain("+ Nova Lista")
    expect(markup).toContain('data-testid="read-only-action-guard"')
    expect(markup).toContain("disabled")
    expect(markup).toContain('aria-disabled="true"')
    expect(markup).not.toContain('aria-haspopup="dialog"')
  })
})
