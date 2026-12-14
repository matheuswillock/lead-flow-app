import { afterEach, describe, expect, it, mock } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { createRef } from "react"
import { BrazilianPhoneInput } from "./BrazilianPhoneInput"

afterEach(cleanup)

describe("BrazilianPhoneInput", () => {
  it("keeps the persisted local digits when editing a phone", () => {
    const onChange = mock(() => {})
    const inputRef = createRef<HTMLInputElement>()
    render(
      <>
        <label htmlFor="phone">Telefone</label>
        <BrazilianPhoneInput id="phone" value="11999998888" onChange={onChange} inputRef={inputRef} />
      </>,
    )

    const input = screen.getByRole("textbox", { name: "Telefone" }) as HTMLInputElement
    expect(input.value).toBe("(11) 99999-8888")
    fireEvent.change(input, { target: { value: "(11) 98888-7777" } })
    expect(onChange).toHaveBeenCalledWith("11988887777")
    act(() => inputRef.current?.focus())
    expect(document.activeElement).toBe(input)
  })

  it("allows choosing an international country", async () => {
    const onPhoneContactChange = mock(() => {})
    const onCountryChange = mock((_country: string) => {})
    render(
      <>
        <label htmlFor="international-phone">Telefone</label>
        <BrazilianPhoneInput
          id="international-phone"
          value=""
          onChange={() => {}}
          onPhoneContactChange={onPhoneContactChange}
          onCountryChange={onCountryChange}
        />
      </>,
    )

    fireEvent.click(screen.getByRole("combobox"))
    fireEvent.click(await screen.findByText("Estados Unidos", { selector: "span" }))

    fireEvent.change(screen.getByRole("textbox", { name: "Telefone" }), {
      target: { value: "2025550123" },
    })

    expect(onPhoneContactChange).toHaveBeenCalledWith({
      phone: "2025550123",
      phoneCountry: "US",
      phoneE164: "+12025550123",
    })
  })
})
