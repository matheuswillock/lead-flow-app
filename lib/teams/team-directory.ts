import type { TeamFunction, TeamLevel, TeamPermission } from "./team-access"
import type { TeamColorKey, TeamIconKey } from "./team-appearance"
import type { AccessEmailDispatchStatus } from "@/lib/team-member-access/access-history"

/** Contrato da tela "Usuários e times": tudo que o gestor vê, já recortado ao que ele pode gerenciar. */
export type DirectoryMembership = {
  teamId: string
  role: TeamLevel
  functions: TeamFunction[]
  permissions: TeamPermission[]
}

export type DirectoryUser = {
  id: string
  name: string
  email: string
  phone: string | null
  avatarUrl: string | null
  isMaster: boolean
  isSelf: boolean
  /** Master, o próprio usuário e a equipe Corretor Studio não são editados por aqui. */
  isLocked: boolean
  /** Falso para quem tem o cadastro em outra conta: aqui só muda o acesso aos times. */
  canEditPerson: boolean
  memberships: DirectoryMembership[]
  /** Times da conta de que a pessoa participa e que este gestor não vê. */
  hiddenTeamsCount: number
}

export type DirectoryTeam = {
  id: string
  name: string
  color: TeamColorKey
  icon: TeamIconKey
  memberCount: number
  sdrCount: number
  closerCount: number
  canManageUsers: boolean
  canEdit: boolean
}

/**
 * Por que um pedido não pode ser aprovado:
 * `member` já está num time da conta, `former_member` é da conta mas está sem time,
 * `awaiting_payment` já foi aprovado e falta pagar, `other` usa o e-mail em outra conta.
 */
export type RegistrationConflict = "member" | "former_member" | "awaiting_payment" | "other"

export type DirectoryRequest = {
  id: string
  teamId: string
  name: string
  email: string
  phone: string
  createdAt: string
  conflict: RegistrationConflict | null
}

export type DirectoryLink = {
  id: string
  teamId: string
  path: string
  receivedCount: number
  expiresAt: string
}

export type DirectoryPayment = {
  id: string
  kind: "user" | "team"
  name: string
  hasFailed: boolean
  createdAt: string
  /** Só o master recebe valor e caminho de pagamento. */
  monthlyPrice: number | null
  checkoutPath: string | null
  canCancel: boolean
}

export type DirectorySeats = {
  used: number
  /** Nulo quando o plano não limita usuários. */
  total: number | null
  free: number | null
  hasFreeTeam: boolean
  /** Só o master recebe os valores. */
  userMonthlyPrice: number | null
  teamMonthlyPrice: number | null
}

export type TeamDirectory = {
  accountName: string
  viewer: { profileId: string; isMaster: boolean; canManageUsers: boolean; canManageTeams: boolean }
  seats: DirectorySeats
  teams: DirectoryTeam[]
  users: DirectoryUser[]
  requests: DirectoryRequest[]
  links: DirectoryLink[]
  payments: DirectoryPayment[]
}

export type DirectoryAccessSummary = {
  profileId: string
  lastSignInAt: string | null
  lastEmail: { status: AccessEmailDispatchStatus; createdAt: string } | null
}

/** `pending_payment`: conta criada só depois de o master pagar. */
export type UserCreationOutcome = { status: "created" | "pending_payment"; checkoutPath: string | null }
