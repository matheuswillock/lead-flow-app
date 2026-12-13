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
    expect(input.value).toContain("99999")
    fireEvent.change(input, { target: { value: "(11) 98888-7777" } })
    expect(onChange).toHaveBeenCalledWith("11988887777")
    act(() => inputRef.current?.focus())
    expect(document.activeElement).toBe(input)
  })
})
