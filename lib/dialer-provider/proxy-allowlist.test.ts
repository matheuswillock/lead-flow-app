import { describe, expect, it } from "bun:test"
import { validateDialerProxyRequest } from "./proxy-allowlist"

describe("validateDialerProxyRequest", () => {
  it("allows valid operator login and manual dial payloads", () => {
    const login = validateDialerProxyRequest({
      method: "POST",
      path: "agent/login",
      body: { campaign: 12345, mode: "manual" },
    })
    expect(login.ok).toBe(true)

    const dial = validateDialerProxyRequest({
      method: "POST",
      path: "agent/manual_call/dial",
      body: { phone: "5511999998888" },
    })
    expect(dial.ok).toBe(true)
  })

  it("rejects admin routes, traversal, URLs and invalid payloads", () => {
    expect(
      validateDialerProxyRequest({ method: "POST", path: "users/1/enable/web_extension" }).ok,
    ).toBe(false)
    expect(
      validateDialerProxyRequest({ method: "GET", path: "agent/../users" }).ok,
    ).toBe(false)
    expect(
      validateDialerProxyRequest({ method: "GET", path: "https://evil.example/api" }).ok,
    ).toBe(false)
    expect(
      validateDialerProxyRequest({
        method: "POST",
        path: "agent/login",
        body: { campaign: -1 },
      }).ok,
    ).toBe(false)
  })
})
