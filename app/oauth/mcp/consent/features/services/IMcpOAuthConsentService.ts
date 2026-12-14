export interface IMcpOAuthConsentService {
  fetchContext(query: URLSearchParams): Promise<Response>
  approveConsent(payload: {
    clientId: string
    teamIds: string[]
    redirectUri: string
    codeChallenge: string
    codeChallengeMethod: string
    scope: string
    resource?: string
  }): Promise<Response>
}
