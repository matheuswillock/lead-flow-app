import { getAbsoluteUrl } from "@/lib/metadata/share"
import { MCP_SCOPES } from "@/lib/mcp/scopes"

export function getLlmDiscoveryEndpoints() {
  const baseUrl = getAbsoluteUrl("/").replace(/\/+$/, "")
  return {
    baseUrl,
    mcpEndpoint: `${baseUrl}/api/mcp`,
    protectedResourceUrl: `${baseUrl}/.well-known/oauth-protected-resource`,
    authServerUrl: `${baseUrl}/.well-known/oauth-authorization-server`,
    llmsTxtUrl: `${baseUrl}/llms.txt`,
    scopes: MCP_SCOPES,
  }
}
