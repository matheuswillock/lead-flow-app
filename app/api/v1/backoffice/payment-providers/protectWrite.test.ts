import { describe, expect, it } from "bun:test"
import { NextRequest } from "next/server"
import { isSameOriginPaymentProviderWrite } from "./protectWrite"

describe("isSameOriginPaymentProviderWrite", () => {
  it("aceita mesma origem usando host quando nextUrl difere do bind interno", () => {
    const request = new NextRequest("http://localhost:3000/api/v1/backoffice/payment-providers/instances", {
      method: "PUT",
      headers: {
        origin: "http://127.0.0.1:3000",
        host: "127.0.0.1:3000",
      },
    })

    expect(isSameOriginPaymentProviderWrite(request)).toBe(true)
  })

  it("aceita mesma origem atrás de proxy usando x-forwarded-host e x-forwarded-proto", () => {
    const request = new NextRequest("http://localhost:3000/api/v1/backoffice/payment-providers/instances", {
      method: "PUT",
      headers: {
        origin: "https://corretorstudio.com",
        "x-forwarded-host": "corretorstudio.com",
        "x-forwarded-proto": "https",
        host: "localhost:3000",
      },
    })

    expect(isSameOriginPaymentProviderWrite(request)).toBe(true)
  })

  it("rejeita origem externa mesmo atrás de proxy", () => {
    const request = new NextRequest("http://localhost:3000/api/v1/backoffice/payment-providers/instances", {
      method: "PUT",
      headers: {
        origin: "https://evil.example",
        "x-forwarded-host": "corretorstudio.com",
        "x-forwarded-proto": "https",
      },
    })

    expect(isSameOriginPaymentProviderWrite(request)).toBe(false)
  })

  it("rejeita requisição sem cabeçalho Origin", () => {
    const request = new NextRequest("http://localhost:3000/api/v1/backoffice/payment-providers/instances", {
      method: "PUT",
      headers: { host: "corretorstudio.com" },
    })

    expect(isSameOriginPaymentProviderWrite(request)).toBe(false)
  })
})
