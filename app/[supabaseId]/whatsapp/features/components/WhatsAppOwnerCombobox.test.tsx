import { cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it } from "bun:test"
import { WhatsAppOwnerCombobox, type WhatsAppOwnerOption } from "./WhatsAppOwnerCombobox"

afterEach(() => {
  cleanup()
})

const owner: WhatsAppOwnerOption = {
  profileId: "b0737bfd-7bea-493b-8c10-000000000001",
  fullName: "Nathiele Willock",
  profileIconUrl: null,
}

describe("WhatsAppOwnerCombobox", () => {
  it("mostra o nome do responsável selecionado e nunca o objeto serializado", () => {
    const { container } = render(
      <WhatsAppOwnerCombobox
        label="Responsável"
        value={owner}
        options={[owner]}
        onChange={() => {}}
      />,
    )

    const inputValues = Array.from(container.querySelectorAll("input")).map((input) => input.value)
    expect(inputValues.some((value) => value.includes("profileId"))).toBe(false)
    expect(container.textContent).toContain("Nathiele Willock")
    expect(container.textContent).not.toContain("profileId")
    expect(
      container.querySelector<HTMLButtonElement>(
        'button[aria-label="Remover responsável Nathiele Willock"]',
      )?.className,
    ).toContain("[@media(pointer:coarse)]:size-11")
  })
})
