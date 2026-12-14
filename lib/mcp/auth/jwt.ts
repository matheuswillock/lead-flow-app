import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { SignJWT, jwtVerify } from "jose"

export const MCP_ACCESS_TOKEN_TTL_SECONDS = 3600
export const MCP_AUTH_CODE_TTL_MS = 5 * 60 * 1000

export type McpJwtPayload = {
  sub: string
  team_id: string
  team_ids?: string[]
  client_id: string
  scope: string
  grant_id: string
  resource?: string
}

function getJwtSecretBytes(): Uint8Array {
  const secret = process.env.MCP_OAUTH_JWT_SECRET?.trim() || process.env.ENCRYPTION_KEY?.trim()
  if (!secret || secret.length < 16) {
    throw new Error("MCP_OAUTH_JWT_SECRET não configurado (mínimo 16 caracteres).")
  }
  return new TextEncoder().encode(secret)
}

export function getMcpOAuthIssuer(): string {
  const issuer = process.env.MCP_OAUTH_ISSUER?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (!issuer) {
    return "http://localhost:3000"
  }
  return issuer.replace(/\/+$/, "")
}

export function getExpectedMcpResourceUrl(): string {
  return `${getMcpOAuthIssuer()}/api/mcp`
}

export function normalizeMcpResource(resource?: string | null): string | null {
  if (!resource) return null
  const trimmed = resource.trim()
  if (!trimmed) return null
  return trimmed.replace(/\/+$/, "")
}

export function isValidMcpResource(resource?: string | null): boolean {
  const normalized = normalizeMcpResource(resource)
  if (!normalized) return false
  return normalized === getExpectedMcpResourceUrl()
}

export async function signMcpAccessToken(payload: McpJwtPayload): Promise<string> {
  const issuer = getMcpOAuthIssuer()
  const audience = normalizeMcpResource(payload.resource) ?? getExpectedMcpResourceUrl()
  const claims: Record<string, unknown> = {
    team_id: payload.team_id,
    client_id: payload.client_id,
    scope: payload.scope,
    grant_id: payload.grant_id,
  }
  if (Array.isArray(payload.team_ids) && payload.team_ids.length > 0) {
    claims.team_ids = Array.from(new Set(payload.team_ids.filter(Boolean)))
  }

  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.sub)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${MCP_ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(getJwtSecretBytes())
}

export async function verifyMcpAccessToken(token: string): Promise<McpJwtPayload | null> {
  try {
    const issuer = getMcpOAuthIssuer()
    const { payload } = await jwtVerify(token, getJwtSecretBytes(), {
      issuer,
      audience: `${issuer}/api/mcp`,
    })

    if (
      typeof payload.sub !== "string" ||
      typeof payload.team_id !== "string" ||
      typeof payload.client_id !== "string" ||
      typeof payload.scope !== "string" ||
      typeof payload.grant_id !== "string"
    ) {
      return null
    }

    const teamIds = Array.isArray(payload.team_ids)
      ? payload.team_ids.filter((id): id is string => typeof id === "string" && id.length > 0)
      : undefined

    return {
      sub: payload.sub,
      team_id: payload.team_id,
      ...(teamIds && teamIds.length > 0 ? { team_ids: teamIds } : {}),
      client_id: payload.client_id,
      scope: payload.scope,
      grant_id: payload.grant_id,
    }
  } catch {
    return null
  }
}

export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url")
}

export function hashOpaqueToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}

export function verifyPkceS256(codeVerifier: string, codeChallenge: string): boolean {
  if (!codeVerifier || !codeChallenge) return false
  const digest = createHash("sha256").update(codeVerifier).digest("base64url")
  const a = Buffer.from(digest)
  const b = Buffer.from(codeChallenge)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}
