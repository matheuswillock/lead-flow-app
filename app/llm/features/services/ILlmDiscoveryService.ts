export interface ILlmDiscoveryService {
  getEndpoints(): {
    baseUrl: string
    mcpEndpoint: string
    protectedResourceUrl: string
    authServerUrl: string
    llmsTxtUrl: string
    scopes: readonly string[]
  }
}
