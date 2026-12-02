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
    teamId: string
    redirectUri: string
    codeChallenge: string
    codeChallengeMethod: string
    scope?: string
  }): Promise<Output>

  exchangeAuthorizationCode(input: {
    code: string
    clientId: string
    redirectUri: string
    codeVerifier: string
  }): Promise<Output>

  exchangeRefreshToken(input: {
    refreshToken: string
    clientId?: string
  }): Promise<Output>

  listTeamGrants(teamId: string): Promise<Output>

  revokeTeamGrant(grantId: string, teamId: string): Promise<Output>
}
