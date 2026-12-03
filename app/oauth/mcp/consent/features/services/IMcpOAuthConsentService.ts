export interface IMcpOAuthConsentService {
  fetchContext(query: URLSearchParams): Promise<Response>
  approveConsent(payload: {
    clientId: string
    teamId: string
    redirectUri: string
    codeChallenge: string
    codeChallengeMethod: string
    scope: string
  }): Promise<Response>
}
