import type { TeamMcpGrantItem } from "../../../features/services/mcpIntegrationService"

export interface IMcpIntegrationService {
  listGrants(): Promise<{ ok: boolean; grants: TeamMcpGrantItem[]; error?: string }>
  revokeGrant(grantId: string): Promise<{ ok: boolean; error?: string }>
}
