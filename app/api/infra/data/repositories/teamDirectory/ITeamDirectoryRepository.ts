import type { UserFunction, UserRole } from "@prisma/client"
import type { TeamPermissionFlags } from "@/lib/teams/team-access"

export interface DirectoryAccount {
  id: string
  name: string
  /** Conta que patrocina esta. Fica oculta para quem é da conta associada. */
  sponsorMasterId: string | null
}

export interface DirectoryActorMembership {
  teamId: string
  role: UserRole
  canCreateAccountUsers: boolean
  canManageAccountTeams: boolean
}

export interface DirectoryTeamRecord {
  id: string
  name: string
  color: string | null
  icon: string | null
  isDefault: boolean
}

export interface DirectoryMembershipRecord extends TeamPermissionFlags {
  teamId: string
  profileId: string
  role: UserRole
  functions: UserFunction[]
}

export interface DirectoryPersonRecord {
  id: string
  name: string
  email: string
  phone: string | null
  avatarUrl: string | null
  supabaseId: string | null
  /** Conta dona do cadastro. Membros externos pertencem a outra conta. */
  ownerAccountId: string | null
}

export interface DirectoryPendingPayment {
  id: string
  kind: "user" | "team"
  name: string
  email: string | null
  teamId: string | null
  monthlyPrice: number | null
  hasFailed: boolean
  requestedByProfileId: string | null
  createdAt: Date
  /** Pagamentos antigos não têm página própria de checkout. */
  hasCheckout: boolean
}

export interface SaveMembershipParams extends TeamPermissionFlags {
  teamId: string
  profileId: string
  role: UserRole
  functions: UserFunction[]
}

export interface UpdateTeamAppearanceParams {
  teamId: string
  name: string
  color: string
  icon: string
}

export interface ITeamDirectoryRepository {
  findAccount(accountId: string): Promise<DirectoryAccount | null>
  findActorMemberships(accountId: string, profileId: string): Promise<DirectoryActorMembership[]>
  findTeams(accountId: string): Promise<DirectoryTeamRecord[]>
  findMemberships(accountId: string): Promise<DirectoryMembershipRecord[]>
  findPeople(profileIds: string[]): Promise<DirectoryPersonRecord[]>
  findPendingPayments(accountId: string): Promise<DirectoryPendingPayment[]>
  /** Falso quando o pagamento já foi concluído ou cancelado por outra pessoa. */
  cancelPendingPayment(params: { accountId: string; paymentId: string }): Promise<boolean>
  isEmailTakenByAnother(email: string, profileId: string): Promise<boolean>
  saveMembership(params: SaveMembershipParams): Promise<{ id: string }>
  updateTeamAppearance(params: UpdateTeamAppearanceParams): Promise<void>
}
