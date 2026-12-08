import { createHash } from "node:crypto"
import { beforeAll, describe, expect, it } from "bun:test"
import {
  hashOpaqueToken,
  isValidMcpResource,
  signMcpAccessToken,
  verifyMcpAccessToken,
  verifyPkceS256,
} from "./jwt"

describe("lib/mcp/auth/jwt", () => {
  beforeAll(() => {
    process.env.MCP_OAUTH_JWT_SECRET = "test-mcp-oauth-jwt-secret-min-32-chars"
    process.env.MCP_OAUTH_ISSUER = "http://localhost:3000"
  })

  it("signs and verifies a valid MCP access token with team_id and grant_id", async () => {
    const token = await signMcpAccessToken({
      sub: "profile-1",
      team_id: "team-1",
      client_id: "client-1",
      scope: "leads:read meetings:read",
      grant_id: "grant-1",
    })

    const decoded = await verifyMcpAccessToken(token)
    expect(decoded).toEqual({
      sub: "profile-1",
      team_id: "team-1",
      client_id: "client-1",
      scope: "leads:read meetings:read",
      grant_id: "grant-1",
    })
  })

  it("returns null for tampered or invalid JWT", async () => {
    const decoded = await verifyMcpAccessToken("invalid.jwt.token")
    expect(decoded).toBeNull()
  })

  it("verifies PKCE S256 code_verifier against code_challenge", () => {
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
    const challenge = createHash("sha256").update(verifier).digest("base64url")

    expect(verifyPkceS256(verifier, challenge)).toBe(true)
    expect(verifyPkceS256("wrong-verifier", challenge)).toBe(false)
  })

  it("produces deterministic sha256 hex hashes for opaque tokens", () => {
    expect(hashOpaqueToken("abc")).toBe(hashOpaqueToken("abc"))
    expect(hashOpaqueToken("abc")).not.toBe(hashOpaqueToken("abcd"))
  })

  it("validates and binds resource as JWT audience", async () => {
    expect(isValidMcpResource("http://localhost:3000/api/mcp")).toBe(true)
    expect(isValidMcpResource("http://localhost:3000/api/mcp/")).toBe(true)
    expect(isValidMcpResource("https://evil.example.com/api/mcp")).toBe(false)

    const tokenForOtherResource = await signMcpAccessToken({
      sub: "profile-1",
      team_id: "team-1",
      client_id: "client-1",
      scope: "leads:read",
      grant_id: "grant-1",
      resource: "https://other.example.com/api/mcp",
    })

    expect(await verifyMcpAccessToken(tokenForOtherResource)).toBeNull()
  })

  it("preserves team_ids array when signing multi-team MCP access token", async () => {
    const token = await signMcpAccessToken({
      sub: "profile-1",
      team_id: "team-1",
      team_ids: ["team-1", "team-2"],
      client_id: "client-1",
      scope: "leads:read",
      grant_id: "grant-1",
    })

    const decoded = await verifyMcpAccessToken(token)
    expect(decoded).toEqual({
      sub: "profile-1",
      team_id: "team-1",
      team_ids: ["team-1", "team-2"],
      client_id: "client-1",
      scope: "leads:read",
      grant_id: "grant-1",
    })
  })
})
