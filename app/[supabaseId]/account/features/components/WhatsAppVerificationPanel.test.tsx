import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, mock } from "bun:test"
import { WhatsAppVerificationPanel } from "./WhatsAppVerificationPanel"

afterEach(() => {
  cleanup()
  mock.restore()
})

describe("WhatsAppVerificationPanel", () => {
  it("requests verification for the saved account phone without rendering another phone field", async () => {
    const onVerified = mock(() => {})
    const phone = "(11) 98765-4321"
    const fetchMock = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith("/request-code")) {
        expect(JSON.parse(String(init?.body))).toEqual({ phone })
        return Response.json({ success: true, challengeId: "challenge-1" }, { status: 202 })
      }
      expect(url).toEndWith("/verify-code")
      expect(JSON.parse(String(init?.body))).toEqual({ challengeId: "challenge-1", code: "123456" })
      return Response.json({ success: true })
    })
    globalThis.fetch = fetchMock as unknown as typeof fetch

    render(<WhatsAppVerificationPanel supabaseId="profile-1" phone={phone} savedPhone={phone} verifiedAt={null} onVerified={onVerified} />)

    expect(screen.queryByLabelText("Número de WhatsApp") === null).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Enviar código" }))
    await screen.findByLabelText("Código de verificação")
    fireEvent.change(screen.getByLabelText("Código de verificação"), { target: { value: "123456" } })
    fireEvent.click(screen.getByRole("button", { name: "Confirmar código" }))

    await waitFor(() => expect(onVerified).toHaveBeenCalledTimes(1))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("requires saving a changed phone before requesting a new verification", () => {
    render(<WhatsAppVerificationPanel supabaseId="profile-1" phone="11999998888" savedPhone="11999997777" verifiedAt="2026-11-23T12:00:00.000Z" onVerified={() => {}} />)
    const requestButton = screen.getByRole("button", { name: "Enviar código" })
    expect((requestButton as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole("status").textContent).toContain("WhatsApp não verificado")
    expect(screen.getByText("Salve as alterações antes de solicitar um código para este telefone.")).not.toBeNull()
  })

  it("shows verified state for the saved account phone", () => {
    render(<WhatsAppVerificationPanel supabaseId="profile-1" phone="11999999999" savedPhone="11999999999" verifiedAt="2026-11-23T12:00:00.000Z" onVerified={() => {}} />)
    const status = screen.getByRole("status")
    expect(status.textContent).toContain("WhatsApp verificado")
    expect(status.querySelector("svg")).not.toBeNull()
    expect((screen.getByRole("button", { name: "Enviar código" }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("shows unverified state with an icon when WhatsApp is not verified", () => {
    render(<WhatsAppVerificationPanel supabaseId="profile-1" phone="11999999999" savedPhone="11999999999" verifiedAt={null} onVerified={() => {}} />)
    const status = screen.getByRole("status")
    expect(status.textContent).toContain("WhatsApp não verificado")
    expect(status.querySelector("svg")).not.toBeNull()
  })

  it("prevents Enter in the OTP input from submitting an enclosing profile form", async () => {
    const onFormSubmit = mock((e: React.FormEvent) => e.preventDefault())
    const onVerified = mock(() => {})
    const fetchMock = mock(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith("/request-code")) {
        return Response.json({ success: true, challengeId: "challenge-enter" }, { status: 202 })
      }
      return Response.json({ success: true })
    })
    globalThis.fetch = fetchMock as unknown as typeof fetch

    render(
      <form onSubmit={onFormSubmit}>
        <WhatsAppVerificationPanel supabaseId="profile-1" phone="11999999999" savedPhone="11999999999" verifiedAt={null} onVerified={onVerified} />
      </form>,
    )

    fireEvent.click(screen.getByRole("button", { name: "Enviar código" }))
    const otpInput = await screen.findByLabelText("Código de verificação")
    fireEvent.change(otpInput, { target: { value: "123456" } })
    fireEvent.keyDown(otpInput, { key: "Enter", code: "Enter" })

    await waitFor(() => expect(onVerified).toHaveBeenCalledTimes(1))
    expect(onFormSubmit).not.toHaveBeenCalled()
  })
})
