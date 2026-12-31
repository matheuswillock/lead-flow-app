import type { TeamFunction, TeamLevel, TeamPermission } from "@/lib/teams/team-access"

type Label = { label: string; description: string }
/** Uma cor por nível, a mesma na lista, nos cartões e nos filtros. */
export type LevelTone = "brand" | "info" | "new" | "success"

export const MASTER_LABEL: { label: string; tone: LevelTone } = { label: "Master", tone: "brand" }

/** Textos de nível, função e permissão. Quem lê decide o acesso por eles: diga o que a pessoa passa a poder fazer. */
export const LEVEL_LABELS: Readonly<Record<TeamLevel, Label & { tone: LevelTone }>> = {
  manager: { label: "Manager", tone: "info", description: "Gerencia usuários e configurações do time." },
  backoffice: {
    label: "Backoffice",
    tone: "new",
    description: "Acesso de gestão equivalente ao Manager, sem privilégios de master.",
  },
  operator: {
    label: "Operator",
    tone: "success",
    description: "Acesso operacional aos leads e atividades do time.",
  },
}

export const FUNCTION_LABELS: Readonly<Record<TeamFunction, Label>> = {
  SDR: { label: "SDR", description: "Visualiza, edita e agenda os leads." },
  CLOSER: { label: "Closer", description: "Mesmo acesso do SDR e pode fechar contratos." },
}

export const PERMISSION_LABELS: Readonly<Record<TeamPermission, Label>> = {
  canCreateAccountUsers: { label: "Cadastrar usuários", description: "Convida, aprova e edita usuários da conta." },
  canManageAccountTeams: { label: "Gerenciar times", description: "Cria, edita e remove times da conta." },
  canManageTeamWhatsApp: {
    label: "Configurar o WhatsApp Studio",
    description: "Conecta, ativa e desconecta o WhatsApp do time.",
  },
  canTransferAccountLeads: {
    label: "Transferir leads entre times",
    description: "Repassa leads para outro time da mesma conta.",
  },
  canViewAllTeams: { label: "Ver todos os times", description: "Vê as métricas de todos os times da conta." },
}
