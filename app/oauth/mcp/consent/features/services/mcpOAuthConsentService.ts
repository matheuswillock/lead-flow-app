export type OAuthConsentTeam = {
  id: string
  name: string
  role: string
}

export async function fetchMcpOAuthConsentContext(query: URLSearchParams) {
  return fetch(`/api/oauth/mcp/consent?${query.toString()}`, {
    cache: "no-store",
  })
}

export async function submitMcpOAuthConsent(payload: {
  clientId: string
  teamIds: string[]
  redirectUri: string
  codeChallenge: string
  codeChallengeMethod: string
  scope: string
  resource?: string
}) {
  return fetch("/api/oauth/mcp/consent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
}
