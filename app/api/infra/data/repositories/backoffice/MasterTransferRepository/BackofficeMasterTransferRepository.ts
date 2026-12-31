import { prisma } from "@/app/api/infra/data/prisma"
import { withLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context"
import type { Prisma } from "@prisma/client"

export interface MasterTransferProfile {
  id: string
  email: string
  fullName: string | null
  supabaseId: string | null
  isMaster: boolean
  deletedAt: Date | null
}

export interface MasterTransferContext {
  currentMaster: MasterTransferProfile | null
  candidate: MasterTransferProfile | null
  /** O candidato é membro de ao menos um time cujo master é o atual. */
  candidateIsAccountMember: boolean
  /** O candidato já é dono de outra conta: tem times, produto ou assinatura com conteúdo. */
  candidateOwnsAccount: boolean
  teamIds: string[]
  activeTeamCount: number
  leadCount: number
  operatorCount: number
  subscriptionStatus: string | null
  userTypeSlug: string | null
  featureGrantCount: number
}

export interface IBackofficeMasterTransferRepository {
  findTransferContext(currentMasterId: string, candidateId: string): Promise<MasterTransferContext>
  /** `audit` identifica o operador do backoffice que pediu a troca. */
  transferAccount(currentMasterId: string, newMasterId: string, audit: LeadAuditContext): Promise<void>
}

/** A troca reescreve todos os leads da conta, com uma linha de auditoria cada: 5 s não bastam. */
const BULK_WRITE_OPTIONS = { timeout: 30_000, maxWait: 10_000 }

const profileSelect = {
  id: true,
  email: true,
  fullName: true,
  supabaseId: true,
  isMaster: true,
  deletedAt: true,
} as const

/** Estado da assinatura e liberações da conta que ficam no perfil do master. */
const accountProfileFields = {
  subscriptionStatus: true,
  subscriptionPlan: true,
  subscriptionCycle: true,
  operatorCount: true,
  subscriptionStartDate: true,
  subscriptionEndDate: true,
  subscriptionNextDueDate: true,
  trialEndDate: true,
  hasPermanentSubscription: true,
  hasUnlimitedUsers: true,
  hasMonthlyPixOffer: true,
  multiskillEnabled: true,
} as const

type SubscriptionShell = {
  id: string
  subscriptionStatus: string | null
  asaasSubscriptionId: string | null
  provider: string | null
  adhesionId: string | null
  productId: string | null
}

/** Linha de assinatura sem conteúdo: sobra de cadastro de membro, pode ser descartada. */
export function isEmptySubscriptionShell(subscription: SubscriptionShell, historyCount: number): boolean {
  return (
    historyCount === 0 &&
    !subscription.subscriptionStatus &&
    !subscription.asaasSubscriptionId &&
    !subscription.provider &&
    !subscription.adhesionId &&
    !subscription.productId
  )
}

const subscriptionShellSelect = {
  id: true,
  subscriptionStatus: true,
  asaasSubscriptionId: true,
  provider: true,
  adhesionId: true,
  productId: true,
  capacity: { select: { id: true } },
} as const

async function countSubscriptionHistory(
  client: Prisma.TransactionClient | typeof prisma,
  subscription: { id: string; capacity: { id: string } | null },
): Promise<number> {
  const gracePayments = await client.billingGracePayment.count({ where: { subscriptionId: subscription.id } })
  return gracePayments + (subscription.capacity ? 1 : 0)
}

export class BackofficeMasterTransferRepository implements IBackofficeMasterTransferRepository {
  async findTransferContext(currentMasterId: string, candidateId: string): Promise<MasterTransferContext> {
    const [currentMaster, candidate, teams] = await Promise.all([
      prisma.profile.findUnique({
        where: { id: currentMasterId },
        select: {
          ...profileSelect,
          subscription: { select: { subscriptionStatus: true } },
          userTypeAssignment: { select: { userType: { select: { slug: true } } } },
        },
      }),
      prisma.profile.findUnique({
        where: { id: candidateId },
        select: {
          ...profileSelect,
          subscription: { select: subscriptionShellSelect },
          _count: { select: { teamsOwned: true, backofficeSubscriptions: true } },
        },
      }),
      prisma.team.findMany({
        where: { masterId: currentMasterId },
        select: { id: true, deletedAt: true },
      }),
    ])

    const teamIds = teams.map((team) => team.id)
    const [membership, leadCount, operatorCount, pendingOperatorCount, featureGrantCount, candidateSubscriptionHistory] =
      await Promise.all([
        teamIds.length > 0
          ? prisma.teamMember.findFirst({
              where: { profileId: candidateId, teamId: { in: teamIds } },
              select: { id: true },
            })
          : null,
        prisma.lead.count({ where: { managerId: currentMasterId, deletedAt: null } }),
        prisma.profile.count({ where: { managerId: currentMasterId, id: { not: candidateId }, deletedAt: null } }),
        prisma.pendingOperator.count({ where: { managerId: currentMasterId, operatorCreated: false } }),
        prisma.backofficeFeatureGrant.count({ where: { profileId: currentMasterId, isActive: true } }),
        candidate?.subscription ? countSubscriptionHistory(prisma, candidate.subscription) : 0,
      ])

    const candidateSubscriptionHasContent = candidate?.subscription
      ? !isEmptySubscriptionShell(candidate.subscription, candidateSubscriptionHistory)
      : false

    return {
      currentMaster: currentMaster ? toTransferProfile(currentMaster) : null,
      candidate: candidate ? toTransferProfile(candidate) : null,
      candidateIsAccountMember: Boolean(membership),
      candidateOwnsAccount: candidate
        ? candidate._count.teamsOwned > 0 ||
          candidate._count.backofficeSubscriptions > 0 ||
          candidateSubscriptionHasContent
        : false,
      teamIds,
      activeTeamCount: teams.filter((team) => !team.deletedAt).length,
      leadCount,
      operatorCount: operatorCount + pendingOperatorCount,
      subscriptionStatus: currentMaster?.subscription?.subscriptionStatus ?? null,
      userTypeSlug: currentMaster?.userTypeAssignment?.userType.slug ?? null,
      featureGrantCount,
    }
  }

  async transferAccount(currentMasterId: string, newMasterId: string, audit: LeadAuditContext): Promise<void> {
    const fromMaster = { managerId: currentMasterId }
    const toNewMaster = { managerId: newMasterId }

    await withLeadAuditContext(audit, async (tx) => {
      const oldMaster = await tx.profile.findUniqueOrThrow({
        where: { id: currentMasterId },
        select: accountProfileFields,
      })

      const accountTeams = await tx.team.findMany({ where: { masterId: currentMasterId }, select: { id: true } })
      const teamIds = accountTeams.map((team) => team.id)

      await tx.team.updateMany({ where: { masterId: currentMasterId }, data: { masterId: newMasterId } })
      await tx.teamMember.updateMany({
        where: { profileId: newMasterId, teamId: { in: teamIds } },
        data: { role: "manager" },
      })
      await tx.lead.updateMany({ where: fromMaster, data: toNewMaster })
      await tx.pendingOperator.updateMany({ where: fromMaster, data: toNewMaster })
      await tx.profile.updateMany({ where: { ...fromMaster, id: { not: newMasterId } }, data: toNewMaster })
      // Ações já aplicadas ou canceladas são histórico do master antigo.
      await tx.pendingAction.updateMany({
        where: { masterId: currentMasterId, status: "pending" },
        data: { masterId: newMasterId },
      })

      await moveSubscription(tx, currentMasterId, newMasterId)
      await tx.backofficeUserSubscription.updateMany({
        where: { profileId: currentMasterId },
        data: { profileId: newMasterId },
      })
      await swapUserType(tx, currentMasterId, newMasterId)
      await moveFeatureGrants(tx, currentMasterId, newMasterId)

      // IDs do provedor de pagamento ficam no master antigo: são do documento dele.
      await tx.profile.update({
        where: { id: newMasterId },
        data: { ...oldMaster, isMaster: true, managerId: null },
      })
      await tx.profile.update({
        where: { id: currentMasterId },
        data: { isMaster: false, managerId: newMasterId },
      })
    }, BULK_WRITE_OPTIONS)
  }
}

async function moveSubscription(tx: Prisma.TransactionClient, fromId: string, toId: string): Promise<void> {
  const accountSubscription = await tx.profileSubscription.findUnique({ where: { profileId: fromId }, select: { id: true } })
  if (!accountSubscription) return

  const candidateSubscription = await tx.profileSubscription.findUnique({
    where: { profileId: toId },
    select: subscriptionShellSelect,
  })
  if (candidateSubscription) {
    const history = await countSubscriptionHistory(tx, candidateSubscription)
    if (!isEmptySubscriptionShell(candidateSubscription, history)) {
      throw new Error("O novo master já tem uma assinatura própria")
    }
    await tx.profileSubscription.delete({ where: { id: candidateSubscription.id } })
  }

  await tx.profileSubscription.update({ where: { id: accountSubscription.id }, data: { profileId: toId } })
}

/** O novo master fica com o tipo da conta e o antigo com o do novo master; nada é apagado. */
async function swapUserType(tx: Prisma.TransactionClient, fromId: string, toId: string): Promise<void> {
  const typeSelect = { id: true, userTypeId: true, accessStartsAt: true, accessExpiresAt: true, assignedByProfileId: true }
  const [accountType, candidateType] = await Promise.all([
    tx.profileUserTypeAssignment.findUnique({ where: { profileId: fromId }, select: typeSelect }),
    tx.profileUserTypeAssignment.findUnique({ where: { profileId: toId }, select: typeSelect }),
  ])
  if (!accountType) return

  if (!candidateType) {
    await tx.profileUserTypeAssignment.update({ where: { id: accountType.id }, data: { profileId: toId } })
    return
  }

  const { id: accountTypeId, ...accountTypeData } = accountType
  const { id: candidateTypeId, ...candidateTypeData } = candidateType
  await tx.profileUserTypeAssignment.update({ where: { id: candidateTypeId }, data: accountTypeData })
  await tx.profileUserTypeAssignment.update({ where: { id: accountTypeId }, data: candidateTypeData })
}

/** Passa as liberações que o novo master ainda não tem; as repetidas ficam com o antigo. */
async function moveFeatureGrants(tx: Prisma.TransactionClient, fromId: string, toId: string): Promise<void> {
  const candidateGrants = await tx.backofficeFeatureGrant.findMany({
    where: { profileId: toId },
    select: { featureId: true, grantType: true },
  })
  const taken = new Set(candidateGrants.map((grant) => `${grant.featureId}:${grant.grantType}`))
  const accountGrants = await tx.backofficeFeatureGrant.findMany({
    where: { profileId: fromId },
    select: { id: true, featureId: true, grantType: true },
  })
  const movable = accountGrants.filter((grant) => !taken.has(`${grant.featureId}:${grant.grantType}`))
  if (movable.length === 0) return

  await tx.backofficeFeatureGrant.updateMany({
    where: { id: { in: movable.map((grant) => grant.id) } },
    data: { profileId: toId },
  })
}

function toTransferProfile(profile: MasterTransferProfile): MasterTransferProfile {
  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.fullName,
    supabaseId: profile.supabaseId,
    isMaster: profile.isMaster,
    deletedAt: profile.deletedAt,
  }
}

export const backofficeMasterTransferRepository = new BackofficeMasterTransferRepository()
