import type { Output } from "@/lib/output"

export interface IMcpOAuthUseCase {
  registerClient(input: {
    clientName?: string
    redirectUris: string[]
  }): Promise<Output>

  validateAuthorizeParams(input: {
    clientId: string
    redirectUri: string
    responseType: string
    codeChallenge: string
    codeChallengeMethod: string
    state?: string
    scope?: string
    resource?: string
  }): Promise<Output>

  getConsentContext(input: {
    supabaseId: string
    clientId: string
    redirectUri: string
    scope?: string
  }): Promise<Output>

  approveConsent(input: {
    supabaseId: string
    clientId: string
    teamId?: string
    teamIds?: string[]
    redirectUri: string
    codeChallenge: string
    codeChallengeMethod: string
    scope?: string
    resource?: string
  }): Promise<Output>

  exchangeAuthorizationCode(input: {
    code: string
    clientId: string
    redirectUri: string
    codeVerifier: string
    resource?: string
  }): Promise<Output>

  exchangeRefreshToken(input: {
    refreshToken: string
    clientId?: string
    resource?: string
  }): Promise<Output>

  listTeamGrants(teamId: string): Promise<Output>

  revokeTeamGrant(grantId: string, teamId: string): Promise<Output>
}
