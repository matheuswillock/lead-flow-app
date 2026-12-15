import { describe, expect, it } from "bun:test"
import { resolveSafeReturnPath } from "./safe-return-path"

describe("resolveSafeReturnPath", () => {
  it("aceita a página de créditos", () => {
    expect(resolveSafeReturnPath("/adquirir/creditos")).toBe("/adquirir/creditos")
  })

  it("aceita o checkout interno por id", () => {
    expect(resolveSafeReturnPath("/addon-checkout/0b9c3f6e-1111-4222-8333-444455556666")).toBe(
      "/addon-checkout/0b9c3f6e-1111-4222-8333-444455556666",
    )
  })

  it("aceita o consentimento OAuth MCP com ou sem query string OAuth", () => {
    expect(resolveSafeReturnPath("/oauth/mcp/consent")).toBe("/oauth/mcp/consent")
    expect(
      resolveSafeReturnPath("/oauth/mcp/consent?client_id=antigravity&state=abc123"),
    ).toBe("/oauth/mcp/consent?client_id=antigravity&state=abc123")
  })

  it.each([
    "https://evil.test/adquirir/creditos",
    "//evil.test/adquirir/creditos",
    "/\\evil.test",
    "/adquirir/creditos/../../admin",
    "/oauth/mcp/consent/../admin",
    "/oauth/mcp/consent#fragment",
    "/adquirir/creditos?x=1",
    "/outra-pagina",
    "javascript:void(0)",
    "",
    null,
    undefined,
  ])("rejeita %p", (value) => {
    expect(resolveSafeReturnPath(value as string | null | undefined)).toBeNull()
  })
})
