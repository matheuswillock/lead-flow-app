import { mock } from "bun:test"
import type {
  DirectoryMembershipRecord,
  DirectoryPersonRecord,
} from "@/app/api/infra/data/repositories/teamDirectory/ITeamDirectoryRepository"
import {
  TeamDirectoryScopeService,
  type DirectoryActor,
} from "@/app/api/services/teamDirectory/TeamDirectoryScopeService"
import type { SaveMembershipInput, RemoveMembershipInput } from "@/app/api/services/teamDirectory/TeamMembershipService"

export const ACCOUNT = "master"
export const SALES = "team-sales"
export const RENEWALS = "team-renewals"

export const masterActor: DirectoryActor = {
  profileId: ACCOUNT,
  managerId: ACCOUNT,
  teamId: SALES,
  isMaster: true,
  canCreateAccountUsers: true,
  canManageAccountTeams: true,
}

/** Manager do Comercial com todas as delegações; no Renovações é só Operator. */
export const salesManagerActor: DirectoryActor = { ...masterActor, profileId: "bruno", isMaster: false }

const NO_PERMISSIONS = {
  canCreateAccountUsers: false,
  canManageAccountTeams: false,
  canManageTeamWhatsApp: false,
  canTransferAccountLeads: false,
  canViewAllTeams: false,
}

export function membership(input: Partial<DirectoryMembershipRecord> & Pick<DirectoryMembershipRecord, "teamId" | "profileId">) {
  return { role: "operator", functions: ["SDR"], ...NO_PERMISSIONS, ...input } satisfies DirectoryMembershipRecord
}

export function person(id: string, overrides: Partial<DirectoryPersonRecord> = {}): DirectoryPersonRecord {
  return {
    id,
    name: `${id} Souza`,
    email: `${id}@horizonte.example`,
    phone: "11900000000",
    avatarUrl: null,
    supabaseId: null,
    ownerAccountId: ACCOUNT,
    ...overrides,
  }
}

export function buildDirectory(options: { people?: DirectoryPersonRecord[]; memberships?: DirectoryMembershipRecord[] } = {}) {
  const memberships = options.memberships ?? [
    membership({ teamId: SALES, profileId: ACCOUNT, role: "manager" }),
    membership({
      teamId: SALES,
      profileId: "bruno",
      role: "manager",
      canCreateAccountUsers: true,
      canManageAccountTeams: true,
    }),
    membership({ teamId: RENEWALS, profileId: "bruno" }),
    membership({ teamId: SALES, profileId: "larissa" }),
    membership({ teamId: RENEWALS, profileId: "larissa" }),
    membership({ teamId: SALES, profileId: "gabriel", role: "backoffice", canTransferAccountLeads: true }),
    membership({ teamId: RENEWALS, profileId: "carla" }),
  ]
  const people = options.people ?? [ACCOUNT, "bruno", "larissa", "gabriel", "carla"].map((id) => person(id))
  const repository = {
    findAccount: mock(async () => ({ id: ACCOUNT, name: "Corretora Horizonte", sponsorMasterId: null as string | null })),
    findActorMemberships: mock(async (_accountId: string, profileId: string) =>
      memberships.filter((item) => item.profileId === profileId)
    ),
    findTeams: mock(async () => [
      { id: SALES, name: "Comercial SP", color: "blue", icon: "target", isDefault: true },
      { id: RENEWALS, name: "Renovações", color: null, icon: "desconhecido", isDefault: false },
    ]),
    findMemberships: mock(async () => memberships),
    findPeople: mock(async (ids: string[]) => people.filter((item) => ids.includes(item.id))),
    findPendingPayments: mock(async () => []),
    cancelPendingPayment: mock(async () => true),
    isEmailTakenByAnother: mock(async () => false),
    saveMembership: mock(async () => ({ id: "membership" })),
    updateTeamAppearance: mock(async () => {}),
  }
  return { repository, scope: new TeamDirectoryScopeService(repository) }
}

/** Registra a ordem das mudanças de vínculo sem tocar em banco. */
export function buildMembershipRecorder() {
  const calls: string[] = []
  return {
    calls,
    service: {
      save: mock(async ({ profileId, access }: SaveMembershipInput) => {
        calls.push(`save ${profileId} ${access.teamId} ${access.role}`)
      }),
      remove: mock(async ({ current }: RemoveMembershipInput) => {
        calls.push(`remove ${current.profileId} ${current.teamId}`)
      }),
    },
  }
}
