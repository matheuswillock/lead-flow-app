import type { IMcpOAuthRepository } from "@/app/api/infra/data/repositories/mcpOAuth/IMcpOAuthRepository"
import { mcpOAuthRepository } from "@/app/api/infra/data/repositories/mcpOAuth/McpOAuthRepository"
import {
  generateOpaqueToken,
  getExpectedMcpResourceUrl,
  hashOpaqueToken,
  isValidMcpResource,
  MCP_ACCESS_TOKEN_TTL_SECONDS,
  MCP_AUTH_CODE_TTL_MS,
  normalizeMcpResource,
  signMcpAccessToken,
  verifyPkceS256,
} from "@/lib/mcp/auth/jwt"
import { parseMcpScopes } from "@/lib/mcp/scopes"
import { Output } from "@/lib/output"
import type { IMcpOAuthUseCase } from "./IMcpOAuthUseCase"

function isAllowedRedirectUri(raw: string): boolean {
  try {
    const parsed = new URL(raw)
    if (parsed.protocol === "https:") return true
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true
    }
    return false
  } catch {
    return false
  }
}

export class McpOAuthUseCase implements IMcpOAuthUseCase {
  constructor(private readonly repo: IMcpOAuthRepository = mcpOAuthRepository) {}

  async registerClient(input: {
    clientName?: string
    redirectUris: string[]
  }): Promise<Output> {
    if (!Array.isArray(input.redirectUris) || input.redirectUris.length === 0) {
      return new Output(false, [], ["redirect_uris é obrigatório."], null)
    }

    const validUris = input.redirectUris.filter(isAllowedRedirectUri)
    if (validUris.length !== input.redirectUris.length) {
      return new Output(
        false,
        [],
        ["Todas as redirect_uris devem usar HTTPS (ou localhost/127.0.0.1 em desenvolvimento)."],
        null
      )
    }

    const clientId = `cs_mcp_${generateOpaqueToken(16)}`
    const name = (input.clientName ?? "").trim() || "Cliente MCP"

    const created = await this.repo.createClient({
      clientId,
      clientSecret: null,
      name,
      redirectUris: validUris,
    })

    return new Output(true, ["Cliente MCP registrado."], [], {
      client_id: created.clientId,
      client_name: created.name,
      redirect_uris: created.redirectUris,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    })
  }

  async validateAuthorizeParams(input: {
    clientId: string
    redirectUri: string
    responseType: string
    codeChallenge: string
    codeChallengeMethod: string
    state?: string
    scope?: string
    resource?: string
  }): Promise<Output> {
    if (input.responseType !== "code") {
      return new Output(false, [], ["response_type deve ser 'code'."], null)
    }
    if (input.codeChallengeMethod !== "S256" || !input.codeChallenge) {
      return new Output(false, [], ["PKCE S256 (code_challenge e code_challenge_method=S256) é obrigatório."], null)
    }
    if (input.resource && !isValidMcpResource(input.resource)) {
      return new Output(false, [], ["Parâmetro resource inválido para este servidor MCP."], null)
    }

    const client = await this.repo.findClientByClientId(input.clientId)
    if (!client) {
      return new Output(false, [], ["client_id inválido ou não registrado."], null)
    }
    if (!client.redirectUris.includes(input.redirectUri)) {
      return new Output(false, [], ["redirect_uri não corresponde ao cliente registrado."], null)
    }

    return new Output(true, [], [], {
      client,
      scopes: parseMcpScopes(input.scope),
    })
  }

  async getConsentContext(input: {
    supabaseId: string
    clientId: string
    redirectUri: string
    scope?: string
  }): Promise<Output> {
    const client = await this.repo.findClientByClientId(input.clientId)
    if (!client || !client.redirectUris.includes(input.redirectUri)) {
      return new Output(false, [], ["Cliente OAuth ou redirect_uri inválido."], null)
    }

    const profile = await this.repo.findProfileWithTeamsBySupabaseId(input.supabaseId)
    if (!profile) {
      return new Output(false, [], ["Perfil de usuário não encontrado."], null)
    }

    return new Output(true, [], [], {
      clientName: client.name,
      clientId: client.clientId,
      scopes: parseMcpScopes(input.scope),
      user: {
        profileId: profile.id,
        name: profile.fullName,
        email: profile.email,
      },
      teams: profile.teams,
    })
  }

  async approveConsent(input: {
    supabaseId: string
    clientId: string
    teamId?: string
    teamIds?: string[]
    redirectUri: string
    codeChallenge: string
    codeChallengeMethod: string
    scope?: string
    resource?: string
  }): Promise<Output> {
    const validation = await this.validateAuthorizeParams({
      clientId: input.clientId,
      redirectUri: input.redirectUri,
      responseType: "code",
      codeChallenge: input.codeChallenge,
      codeChallengeMethod: input.codeChallengeMethod,
      scope: input.scope,
      resource: input.resource,
    })

    if (!validation.isValid) {
      return validation
    }

    const rawTeamIds = Array.isArray(input.teamIds) && input.teamIds.length > 0
      ? input.teamIds
      : input.teamId
        ? [input.teamId]
        : []
    const uniqueTeamIds = Array.from(new Set(rawTeamIds.map((id) => id.trim()).filter(Boolean)))

    if (uniqueTeamIds.length === 0) {
      return new Output(false, [], ["Selecione pelo menos um time para autorizar."], null)
    }

    const profileId = await this.repo.isProfileMemberOfTeams(input.supabaseId, uniqueTeamIds)
    if (!profileId) {
      return new Output(false, [], ["Usuário não pertence a um ou mais times selecionados."], null)
    }

    const rawCode = generateOpaqueToken(32)
    const scopes = parseMcpScopes(input.scope)
    const resolvedResource = normalizeMcpResource(input.resource) ?? getExpectedMcpResourceUrl()

    await this.repo.createAuthorizationCode({
      codeHash: hashOpaqueToken(rawCode),
      clientId: input.clientId,
      profileId,
      teamId: uniqueTeamIds[0],
      teamIds: uniqueTeamIds,
      redirectUri: input.redirectUri,
      resource: resolvedResource,
      codeChallenge: input.codeChallenge,
      scopes,
      expiresAt: new Date(Date.now() + MCP_AUTH_CODE_TTL_MS),
    })

    return new Output(true, ["Autorização concedida."], [], { code: rawCode })
  }

  async exchangeAuthorizationCode(input: {
    code: string
    clientId: string
    redirectUri: string
    codeVerifier: string
    resource?: string
  }): Promise<Output> {
    const codeRecord = await this.repo.consumeAuthorizationCode(hashOpaqueToken(input.code))
    if (!codeRecord) {
      return new Output(false, [], ["Authorization code inválido, expirado ou já utilizado."], null)
    }

    if (codeRecord.clientId !== input.clientId || codeRecord.redirectUri !== input.redirectUri) {
      return new Output(false, [], ["client_id ou redirect_uri não confere com a autorização."], null)
    }

    const expectedResource = normalizeMcpResource(codeRecord.resource) ?? getExpectedMcpResourceUrl()
    const requestedResource = normalizeMcpResource(input.resource)
    if (requestedResource && requestedResource !== expectedResource) {
      return new Output(false, [], ["Parâmetro resource não confere com o recurso autorizado."], null)
    }
    if (!isValidMcpResource(expectedResource)) {
      return new Output(false, [], ["Parâmetro resource inválido para este servidor MCP."], null)
    }

    if (!verifyPkceS256(input.codeVerifier, codeRecord.codeChallenge)) {
      return new Output(false, [], ["code_verifier PKCE inválido."], null)
    }

    const rawRefreshToken = generateOpaqueToken(32)
    const authorizedTeamIds =
      codeRecord.teamIds && codeRecord.teamIds.length > 0 ? codeRecord.teamIds : [codeRecord.teamId]

    const grant = await this.repo.upsertGrant({
      teamId: authorizedTeamIds[0],
      teamIds: authorizedTeamIds,
      profileId: codeRecord.profileId,
      clientId: codeRecord.clientId,
      resource: expectedResource,
      scopes: codeRecord.scopes,
      refreshTokenHash: hashOpaqueToken(rawRefreshToken),
    })

    const grantTeamIds = grant.teamIds && grant.teamIds.length > 0 ? grant.teamIds : [grant.teamId]
    const scopeString = grant.scopes.join(" ")
    const accessToken = await signMcpAccessToken({
      sub: grant.profileId,
      team_id: grantTeamIds[0],
      team_ids: grantTeamIds,
      client_id: grant.clientId,
      scope: scopeString,
      grant_id: grant.id,
      resource: expectedResource,
    })

    return new Output(true, [], [], {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: MCP_ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: rawRefreshToken,
      scope: scopeString,
    })
  }

  async exchangeRefreshToken(input: {
    refreshToken: string
    clientId?: string
    resource?: string
  }): Promise<Output> {
    const grant = await this.repo.findActiveGrantByRefreshTokenHash(
      hashOpaqueToken(input.refreshToken)
    )
    if (!grant) {
      return new Output(false, [], ["Refresh token inválido ou revogado."], null)
    }

    if (input.clientId && grant.clientId !== input.clientId) {
      return new Output(false, [], ["client_id não confere com o refresh token."], null)
    }

    const expectedResource = normalizeMcpResource(grant.resource) ?? getExpectedMcpResourceUrl()
    const requestedResource = normalizeMcpResource(input.resource)
    if (requestedResource && requestedResource !== expectedResource) {
      return new Output(false, [], ["Parâmetro resource não confere com o recurso autorizado."], null)
    }
    if (!isValidMcpResource(expectedResource)) {
      return new Output(false, [], ["Parâmetro resource inválido para este servidor MCP."], null)
    }

    const nextRefreshToken = generateOpaqueToken(32)
    await this.repo.rotateGrantRefreshToken(grant.id, hashOpaqueToken(nextRefreshToken))

    const grantTeamIds = grant.teamIds && grant.teamIds.length > 0 ? grant.teamIds : [grant.teamId]
    const scopeString = grant.scopes.join(" ")
    const accessToken = await signMcpAccessToken({
      sub: grant.profileId,
      team_id: grantTeamIds[0],
      team_ids: grantTeamIds,
      client_id: grant.clientId,
      scope: scopeString,
      grant_id: grant.id,
      resource: expectedResource,
    })

    return new Output(true, [], [], {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: MCP_ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: nextRefreshToken,
      scope: scopeString,
    })
  }

  async listTeamGrants(teamId: string): Promise<Output> {
    const grants = await this.repo.listActiveGrantsByTeam(teamId)
    return new Output(true, [], [], { grants })
  }

  async revokeTeamGrant(grantId: string, teamId: string): Promise<Output> {
    const revoked = await this.repo.revokeGrantForTeam(grantId, teamId)
    if (!revoked) {
      return new Output(false, [], ["Conexão MCP não encontrada para este time."], null)
    }
    return new Output(true, ["Conexão MCP revogada com sucesso."], [], { revoked: true })
  }
}

export const mcpOAuthUseCase = new McpOAuthUseCase()
