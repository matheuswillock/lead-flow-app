import { prisma } from "@/app/api/infra/data/prisma"
import { isAccountMasterBanned } from "@/lib/account/isAccountMasterBanned"
import {
  isActiveMemberProAssignment,
  isBlockingMemberProAssignment,
} from "@/app/api/shared/billing/memberProBillingRules"
import { isValidAnnualSubscription } from "@/app/api/shared/billing/annualSubscriptionRules"
import { resolveEffectiveNextDueDate } from "@/lib/billing/delinquency-tier"
import type {
  AccountAccessRecord,
  IAccountAccessDecisionRepository,
} from "@/app/api/shared/accountAccessDecision/types"

export class AccountAccessDecisionRepository implements IAccountAccessDecisionRepository {
  async resolveProfileId(supabaseId: string): Promise<string | null> {
    const profile = await prisma.profile.findUnique({
      where: { supabaseId },
      select: { id: true },
    })

    return profile?.id ?? null
  }

  async resolveTeamMasterProfileId(teamId: string): Promise<string | null> {
    const team = await prisma.team.findFirst({ where: { id: teamId, deletedAt: null }, select: { masterId: true } })
    return team?.masterId ?? null
  }

  async resolveAccount(input: {
    profileId: string
    teamId?: string | null
  }): Promise<AccountAccessRecord | null> {
    const profile = await prisma.profile.findUnique({
      where: { id: input.profileId },
      select: {
        id: true,
        managerId: true,
        activeTeamId: true,
        backofficeUser: { select: { isActive: true, fullAccess: true } },
      },
    })

    if (!profile) {
      return null
    }

    if (profile.backofficeUser?.isActive && profile.backofficeUser.fullAccess) {
      const supportRecord = await this.resolveSupportAccount(profile, input.teamId)
      if (supportRecord) return supportRecord
    }

    const billingOwnerId = await this.resolveBillingOwnerId({
      profile,
      teamId: input.teamId,
    })
    if (!billingOwnerId) {
      return null
    }
    const effectiveTeamId = input.teamId ?? profile.activeTeamId
    const [billingOwner, isBanned] = await Promise.all([
      prisma.profile.findUnique({
        where: { id: billingOwnerId },
        select: {
          hasPermanentSubscription: true,
          subscriptionNextDueDate: true,
          subscriptionStatus: true,
          subscriptionCycle: true,
          subscriptionStartDate: true,
          subscriptionEndDate: true,
          subscription: {
            select: {
              hasPermanentSubscription: true,
              subscriptionNextDueDate: true,
              subscriptionStatus: true,
              subscriptionCycle: true,
              subscriptionStartDate: true,
              subscriptionEndDate: true,
            },
          },
          userTypeAssignment: {
            select: {
              accessStartsAt: true,
              accessExpiresAt: true,
              userType: { select: { slug: true } },
            },
          },
        },
      }),
      isAccountMasterBanned(billingOwnerId),
    ])

    if (!billingOwner) {
      return null
    }

    const subscription = billingOwner.subscription
    const annualSubscriptionActive = isValidAnnualSubscription(
      subscription ?? billingOwner,
    )
    const memberProAssignment = billingOwner.userTypeAssignment?.userType
      ? {
          slug: billingOwner.userTypeAssignment.userType.slug,
          accessStartsAt: billingOwner.userTypeAssignment.accessStartsAt,
          accessExpiresAt: billingOwner.userTypeAssignment.accessExpiresAt,
        }
      : null

    const temporaryAccessGrace = effectiveTeamId && !annualSubscriptionActive
      ? await this.resolveActiveBillingGrace(effectiveTeamId)
      : null

    return {
      billingOwnerId,
      subscriptionStatus: subscription ? subscription.subscriptionStatus : billingOwner.subscriptionStatus,
      // O atraso é sempre contado a partir da data de vencimento mais antiga (assinatura ou perfil).
      subscriptionNextDueDate: resolveEffectiveNextDueDate(
        subscription?.subscriptionNextDueDate,
        billingOwner.subscriptionNextDueDate,
      ),
      hasPermanentSubscription: subscription
        ? subscription.hasPermanentSubscription
        : billingOwner.hasPermanentSubscription,
      annualSubscriptionActive,
      memberProActive: isActiveMemberProAssignment(memberProAssignment),
      memberProBlocked: isBlockingMemberProAssignment(memberProAssignment),
      memberProAccessExpiresAt: memberProAssignment?.accessExpiresAt ?? null,
      temporaryAccessGranted: Boolean(temporaryAccessGrace),
      temporaryAccessUntil: temporaryAccessGrace?.expiresAt ?? null,
      isBanned,
    }
  }

  /** Manager do backoffice num time de cliente: acesso de suporte, sem cobrança. */
  private async resolveSupportAccount(
    profile: { id: string; activeTeamId: string | null },
    requestedTeamId?: string | null
  ): Promise<AccountAccessRecord | null> {
    const teamId = requestedTeamId ?? profile.activeTeamId
    if (!teamId) return null

    const team = await prisma.team.findFirst({
      where: { id: teamId, deletedAt: null },
      select: { masterId: true },
    })
    if (!team || team.masterId === profile.id) return null

    return {
      billingOwnerId: team.masterId,
      subscriptionStatus: null,
      hasPermanentSubscription: true,
      isBanned: false,
      isSupportAccess: true,
    }
  }

  private async resolveActiveBillingGrace(teamId: string): Promise<{ expiresAt: Date | null } | null> {
    const indefiniteGrace = await prisma.billingAccessGrace.findFirst({
      where: { teamId, isActive: true, expiresAt: null },
      select: { expiresAt: true },
    })
    if (indefiniteGrace) return indefiniteGrace

    return prisma.billingAccessGrace.findFirst({
      where: { teamId, isActive: true, expiresAt: { gt: new Date() } },
      orderBy: { expiresAt: "desc" },
      select: { expiresAt: true },
    })
  }

  private async resolveBillingOwnerId(input: {
    profile: { id: string; managerId: string | null; activeTeamId: string | null }
    teamId?: string | null
  }): Promise<string | null> {
    const teamId = input.teamId ?? input.profile.activeTeamId
    if (!teamId) {
      return input.profile.managerId ?? input.profile.id
    }

    const team = await prisma.team.findFirst({
      where: { id: teamId, deletedAt: null },
      select: {
        masterId: true,
        master: { select: { sponsorMasterId: true } },
      },
    })
    if (!team) {
      return input.teamId ? null : input.profile.managerId ?? input.profile.id
    }

    const membership = await prisma.teamMember.findFirst({
      where: { teamId, profileId: input.profile.id },
      select: { id: true },
    })
    if (
      team.masterId === input.profile.id ||
      membership ||
      team.master.sponsorMasterId === input.profile.id
    ) {
      return team.masterId
    }

    return input.teamId ? null : input.profile.managerId ?? input.profile.id
  }
}
