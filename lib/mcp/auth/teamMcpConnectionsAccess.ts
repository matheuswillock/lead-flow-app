import { normalizeRole } from "@/lib/roles"

export type TeamMcpConnectionsAccessInput = {
  /** Dono da conta (master do time): é o `masterId` do time, não a flag global do usuário. */
  isMaster: boolean
  teamMemberRole: string | null | undefined
}

/**
 * Quem vê e revoga as conexões MCP do time: dono da conta e manager. Operador e backoffice de suporte
 * ficam de fora, porque a lista expõe nome e e-mail dos membros.
 */
export function canManageTeamMcpConnections(input: TeamMcpConnectionsAccessInput): boolean {
  return input.isMaster || normalizeRole(input.teamMemberRole) === "manager"
}
