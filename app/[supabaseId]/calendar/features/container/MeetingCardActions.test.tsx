import { afterEach, describe, expect, mock, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"

let readOnly = false
mock.module("@/app/[supabaseId]/components/useIsReadOnlyAccess", () => ({
  useIsReadOnlyAccess: () => readOnly,
}))

const { MeetingCardActions } = await import("./MeetingCardActions")

const noop = () => {}
const allActions = (
  <MeetingCardActions
    isOverdue
    confirmPresence={{ saving: false, onClick: noop }}
    meetingHeld={{ saving: false, held: false, onClick: noop }}
    onReschedule={noop}
    onNoShow={noop}
    onCancel={noop}
  />
)

afterEach(() => {
  readOnly = false
})

describe("MeetingCardActions", () => {
  test("com acesso pleno os botões de escrita ficam habilitados e sem proteção", () => {
    const markup = renderToStaticMarkup(allActions)

    expect(markup).toContain("Reagendar")
    expect(markup).not.toContain('data-testid="read-only-action-guard"')
    expect(markup).not.toContain('disabled=""')
  })

  test("em somente leitura confirmar, realizada, reagendar, não compareceu e cancelar ficam desabilitados com explicação", () => {
    readOnly = true
    const markup = renderToStaticMarkup(allActions)

    expect(markup.match(/data-testid="read-only-action-guard"/g)).toHaveLength(5)
    expect(markup.match(/disabled=""/g)).toHaveLength(5)
    for (const label of ["Confirmar reunião", "Reunião realizada", "Reagendar", "Não compareceu", "Cancelar"]) {
      expect(markup).toContain(label)
    }
  })
})
