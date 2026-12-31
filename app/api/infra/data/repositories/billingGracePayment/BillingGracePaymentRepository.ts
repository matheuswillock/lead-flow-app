import { prisma } from "@/app/api/infra/data/prisma"
import type { BillingGracePayment, Prisma } from "@prisma/client"
import type { ExternalPaymentRecord } from "@/lib/billing/external-payment"
import { markAccountOnRouter } from "@/app/api/infra/data/repositories/providerRenewal/markAccountOnRouter"
import { setLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context"
import {
  isAnnualRenewalCycle,
  resolveActiveTeamAfterRevoke,
  resolveRenewedPeriod,
  type RenewalAddedUserInput,
  type RenewalBilledUser,
} from "@/app/api/shared/billing/renewalQuote"
import { isSupportBillingUser } from "@/app/api/shared/billing/supportUsers"
import type {
  CompletedBillingGracePayment,
  CreateBillingGracePaymentInput,
  IBillingGracePaymentRepository,
  RevokedLeadRelease,
} from "./IBillingGracePaymentRepository"

export class BillingGracePaymentRepository implements IBillingGracePaymentRepository {
  findProfilesForRenewalNotice(profileIds: string[]) {
    return prisma.profile.findMany({
      where: { id: { in: profileIds } },
      select: { id: true, email: true, fullName: true },
    })
  }

  findAccountBuyer(accountId: string) {
    return prisma.profile.findUnique({
      where: { id: accountId },
      select: { fullName: true, email: true, phone: true },
    })
  }

  async findAccountContext(supabaseId: string) {
    const profile = await prisma.profile.findUnique({
      where: { supabaseId },
      select: {
        id: true,
        activeTeamId: true,
        fullName: true,
        email: true,
        cpfCnpj: true,
        phone: true,
        isMaster: true,
        hasUnlimitedUsers: true,
        hasPermanentSubscription: true,
        hasMonthlyPixOffer: true,
        subscriptionCycle: true,
        subscriptionNextDueDate: true,
        subscription: { select: { id: true, subscriptionCycle: true, subscriptionNextDueDate: true } },
        userTypeAssignment: { select: { userType: { select: { slug: true } } } },
        teamsOwned: {
          where: { deletedAt: null },
          select: { id: true, name: true },
          orderBy: { createdAt: "asc" },
        },
      },
    })
    if (!profile || !profile.isMaster) return null
    const currentCycle = profile.subscription?.subscriptionCycle ?? profile.subscriptionCycle
    const currentDueDate = profile.subscriptionNextDueDate ?? profile.subscription?.subscriptionNextDueDate ?? null
    // Member PRO e plano anual marcam ilimitado no perfil pelo pacote/ciclo:
    // na renovação para outro prazo esse ilimitado não segue. O concedido pelo time interno segue.
    const isMemberPro = profile.userTypeAssignment?.userType.slug === "member_pro"
    const isAnnualCycle = isAnnualRenewalCycle(currentCycle)
    const extraUsers = await this.findAccountExtraUsers(profile.id)
    const activeAddons = await this.findAccountActiveAddons(profile.id)
    return {
      accountId: profile.id,
      teamId: profile.activeTeamId,
      // profiles.subscriptionId é o id do provedor (texto); a FK de billing_grace_payments é a linha da assinatura.
      subscriptionId: profile.subscription?.id ?? null,
      name: profile.fullName ?? profile.email,
      email: profile.email,
      taxId: profile.cpfCnpj ?? "",
      cellphone: profile.phone ?? "",
      hasUnlimitedUsers: profile.hasUnlimitedUsers,
      hasManualUnlimitedUsers: profile.hasUnlimitedUsers && !isMemberPro && !isAnnualCycle,
      hasPermanentSubscription: profile.hasPermanentSubscription,
      hasMonthlyPixOffer: profile.hasMonthlyPixOffer,
      currentCycle,
      currentDueDate,
      teams: profile.teamsOwned.map((team) => ({ id: team.id, name: team.name })),
      extraUsers,
      activeAddons,
    }
  }

  private async findAccountActiveAddons(masterProfileId: string) {
    if (!prisma.teamFeatureAddon?.findMany) return []
    const now = new Date()
    const addons = await prisma.teamFeatureAddon.findMany({
      where: {
        masterProfileId,
        status: "active",
        currentPeriodEnd: { gt: now },
        team: { deletedAt: null },
      },
      select: {
        id: true,
        teamId: true,
        featureSlug: true,
        monthlyPrice: true,
        team: { select: { name: true } },
      },
      orderBy: { createdAt: "asc" },
    })
    if (addons.length === 0) return []

    const featureSlugs = [...new Set(addons.map((a) => a.featureSlug))]
    const exemptGrants = await prisma.backofficeFeatureGrant.findMany({
      where: {
        profileId: masterProfileId,
        grantType: "EXEMPT",
        isActive: true,
        feature: { slug: { in: featureSlugs } },
      },
      select: {
        betaTeamScope: true,
        teams: { select: { teamId: true } },
        feature: { select: { slug: true } },
      },
    })

    return addons
      .filter(
        (addon) =>
          !exemptGrants.some(
            (grant) =>
              grant.feature.slug === addon.featureSlug &&
              (grant.betaTeamScope !== "SPECIFIC_TEAMS" ||
                grant.teams.some((team) => team.teamId === addon.teamId)),
          ),
      )
      .map((addon) => ({
        id: addon.id,
        teamId: addon.teamId,
        teamName: addon.team.name,
        featureSlug: addon.featureSlug,
        label: addon.featureSlug === "whatsapp" ? "WhatsApp Studio" : addon.featureSlug,
        monthlyPrice: Number(addon.monthlyPrice),
      }))
  }

  /**
   * Usuários cobrados: membros distintos dos times do master, exceto ele e contas de suporte,
   * de qualquer papel (operator, manager ou backoffice do cliente).
   */
  private async findAccountExtraUsers(masterId: string): Promise<RenewalBilledUser[]> {
    const members = await prisma.teamMember.findMany({
      where: {
        team: { masterId, deletedAt: null },
        profileId: { not: masterId },
        profile: { deletedAt: null },
      },
      select: {
        role: true,
        createdAt: true,
        profile: {
          select: {
            id: true,
            fullName: true,
            email: true,
            backofficeUser: { select: { id: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    })
    const byProfile = new Map<string, RenewalBilledUser>()
    for (const member of members) {
      if (byProfile.has(member.profile.id)) continue
      if (
        isSupportBillingUser({
          email: member.profile.email,
          hasBackofficeUser: Boolean(member.profile.backofficeUser),
        })
      ) {
        continue
      }
      byProfile.set(member.profile.id, {
        id: member.profile.id,
        name: member.profile.fullName || member.profile.email,
        email: member.profile.email,
        role: String(member.role).toLowerCase(),
      })
    }
    return [...byProfile.values()]
  }

  create(input: CreateBillingGracePaymentInput): Promise<BillingGracePayment> {
    return prisma.billingGracePayment.create({
      data: {
        ...input,
        addedUsers: input.addedUsers as Prisma.InputJsonValue,
        status: "pending",
      },
    })
  }

  findByIdForAccount(id: string, accountId: string): Promise<BillingGracePayment | null> {
    return prisma.billingGracePayment.findFirst({ where: { id, accountId } })
  }

  listTermsAcceptancesByAccountId(accountId: string): Promise<Array<Pick<BillingGracePayment, "id" | "termsAcceptedAt" | "termsVersion">>> {
    return prisma.billingGracePayment.findMany({
      where: { accountId, termsAcceptedAt: { not: null } },
      select: { id: true, termsAcceptedAt: true, termsVersion: true },
      orderBy: { termsAcceptedAt: "desc" },
    })
  }

  findById(id: string): Promise<BillingGracePayment | null> {
    return prisma.billingGracePayment.findUnique({ where: { id } })
  }

  findByIdempotencyKey(input: { accountId: string; idempotencyKey: string }): Promise<BillingGracePayment | null> {
    return prisma.billingGracePayment.findUnique({
      where: { accountId_idempotencyKey: { accountId: input.accountId, idempotencyKey: input.idempotencyKey } },
    })
  }

  attachProviderAttempt(input: {
    id: string
    providerSessionId: string
    providerAttemptId: string
    providerExternalId?: string | null
    paymentInstructions?: Prisma.InputJsonValue
  }): Promise<BillingGracePayment> {
    return prisma.billingGracePayment.update({
      where: { id: input.id },
      data: {
        providerSessionId: input.providerSessionId,
        providerAttemptId: input.providerAttemptId,
        providerExternalId: input.providerExternalId,
        paymentInstructions: input.paymentInstructions,
      },
    })
  }

  markConfirmed(input: {
    id: string
    providerExternalId: string
    confirmedAt: Date
  }): Promise<BillingGracePayment | null> {
    return prisma.billingGracePayment.updateMany({
      where: { id: input.id, status: { in: ["pending", "confirmed"] } },
      data: {
        status: "confirmed",
        providerExternalId: input.providerExternalId,
        confirmedAt: input.confirmedAt,
      },
    }).then(async (result) => {
      if (result.count === 0) return null
      return prisma.billingGracePayment.findUnique({ where: { id: input.id } })
    })
  }

  async recordExternalPayment(
    id: string,
    externalPayment: ExternalPaymentRecord
  ): Promise<BillingGracePayment | null> {
    const recorded = await prisma.billingGracePayment.updateMany({
      where: { id, status: { in: ["pending", "failed", "confirmed"] } },
      data: { status: "pending", externalPayment },
    })
    return recorded.count === 0 ? null : prisma.billingGracePayment.findUnique({ where: { id } })
  }

  markFailed(id: string, reason: string): Promise<BillingGracePayment | null> {
    return prisma.billingGracePayment.updateMany({
      where: { id, status: { in: ["pending", "confirmed"] } },
      data: { status: "failed", failureReason: reason },
    }).then(async (result) => {
      if (result.count === 0) return null
      return prisma.billingGracePayment.findUnique({ where: { id } })
    })
  }

  async completeAndRestoreAccess(
    id: string,
    audit: LeadAuditContext,
    now = new Date(),
  ): Promise<CompletedBillingGracePayment | null> {
    return prisma.$transaction(async (transaction) => {
      // Primeira instrução: a liberação em massa de leads abaixo grava a auditoria com este autor.
      await setLeadAuditContext(transaction, audit)
      const payment = await transaction.billingGracePayment.findFirst({
        where: { id, status: "confirmed" },
      })
      if (!payment) return null

      const account = await transaction.profile.findUnique({
        where: { id: payment.accountId },
        select: {
          subscriptionStatus: true,
          subscriptionNextDueDate: true,
          subscriptionCycle: true,
          hasUnlimitedUsers: true,
          functions: true,
          activeTeamId: true,
          subscription: {
            select: { subscriptionStatus: true, subscriptionCycle: true, subscriptionNextDueDate: true, provider: true },
          },
          userTypeAssignment: { select: { userType: { select: { slug: true } } } },
        },
      })
      const currentCycle = account?.subscription?.subscriptionCycle ?? account?.subscriptionCycle ?? null
      const currentDueDate = account?.subscriptionNextDueDate ?? account?.subscription?.subscriptionNextDueDate ?? null
      // Conta da data do pagamento, não do processamento: o evento pode chegar ou ser refeito depois.
      const renewal = resolveRenewedPeriod({ cycle: payment.cycle, currentDueDate, now: payment.confirmedAt ?? now })
      const isMemberPro = account?.userTypeAssignment?.userType.slug === "member_pro"
      const hadCycleOrPackageUnlimited = isMemberPro || isAnnualRenewalCycle(currentCycle)
      const nextHasUnlimitedUsers =
        renewal.cycle === "annual"
          ? true
          : renewal.cycle && account?.hasUnlimitedUsers && hadCycleOrPackageUnlimited
            ? false
            : undefined
      const data = {
        subscriptionStatus: "active" as const,
        subscriptionNextDueDate: renewal.nextDueDate,
        ...(renewal.cycle ? { subscriptionCycle: renewal.cycle } : {}),
      }
      await transaction.profile.update({
        where: { id: payment.accountId },
        data: {
          ...data,
          ...(nextHasUnlimitedUsers !== undefined ? { hasUnlimitedUsers: nextHasUnlimitedUsers } : {}),
        },
      })
      // A assinatura passa a ser de quem recebeu: aviso de provedor antigo deixa de valer para ela.
      const subscriptionRows = await transaction.profileSubscription.updateMany({
        where: { profileId: payment.accountId },
        data: { ...data, provider: payment.provider },
      })
      if (subscriptionRows.count === 0) {
        await markAccountOnRouter(transaction, payment.accountId, payment.provider)
      }
      await transaction.subscriptionChangeLog.create({
        data: {
          profileId: payment.accountId,
          source: "billing_renewal_payment",
          actorProfileId: audit.actorProfileId,
          changeType: "renewal_payment_applied",
          eventType: "renewed",
          before: {
            profileStatus: account?.subscriptionStatus ?? null,
            profileSubscriptionStatus: account?.subscription?.subscriptionStatus ?? null,
            subscriptionNextDueDate: currentDueDate?.toISOString() ?? null,
            subscriptionCycle: currentCycle,
            provider: account?.subscription?.provider ?? null,
          },
          after: {
            profileStatus: "active",
            profileSubscriptionStatus: "active",
            subscriptionNextDueDate: renewal.nextDueDate.toISOString(),
            subscriptionCycle: renewal.cycle ?? currentCycle,
            provider: payment.provider,
          },
          metadata: {
            resolution: `Pagamento da renovação aplicado: assinatura ativa até ${renewal.nextDueDate.toISOString().slice(0, 10)} (ciclo ${payment.cycle}).`,
            paymentId: payment.id,
            amountCents: payment.amountCents,
          },
        },
      })
      if (payment.revokedTeamIds.length > 0) {
        await deactivateAccountTeams(transaction, payment.accountId, payment.revokedTeamIds, now)
      }
      if (transaction.teamFeatureAddon?.updateMany) {
        await transaction.teamFeatureAddon.updateMany({
          where: {
            masterProfileId: payment.accountId,
            status: "active",
            currentPeriodEnd: { gt: now },
            ...(payment.revokedTeamIds.length > 0
              ? { teamId: { notIn: payment.revokedTeamIds } }
              : {}),
          },
          data: {
            currentPeriodEnd: renewal.nextDueDate,
            ...(renewal.cycle ? { billingCycle: renewal.cycle } : {}),
          },
        })
      }
      if (payment.addedTeamNames.length > 0) {
        await createAddedAccountTeams(transaction, {
          accountId: payment.accountId,
          teamNames: payment.addedTeamNames,
          masterFunctions: account?.functions ?? [],
        })
      }
      const releasedLeads =
        payment.revokedProfileIds.length > 0
          ? await revokeFromAccountTeams(transaction, payment.accountId, payment.revokedProfileIds)
          : []

      const addedUsers = parseAddedUsers(payment.addedUsers)
      if (addedUsers.length > 0) {
        await createAddedAccountUsers(transaction, {
          accountId: payment.accountId,
          addedUsers,
        })
      }

      const completed = await transaction.billingGracePayment.update({
        where: { id },
        data: { status: "completed", completedAt: now },
      })
      return { ...completed, releasedLeads }
    }, { timeout: 30_000, maxWait: 10_000 })
  }

  async findPendingRenewalInvites(paymentId: string): Promise<{
    managerName: string
    users: Array<{ profileId: string; email: string; name: string; role: "operator" | "manager" }>
  }> {
    const payment = await prisma.billingGracePayment.findUnique({
      where: { id: paymentId },
      select: { accountId: true, addedUsers: true },
    })
    if (!payment) return { managerName: "Corretor Studio", users: [] }

    const addedUsers = parseAddedUsers(payment.addedUsers)
    if (addedUsers.length === 0) return { managerName: "Corretor Studio", users: [] }

    const master = await prisma.profile.findUnique({
      where: { id: payment.accountId },
      select: { fullName: true, email: true },
    })
    const emails = addedUsers.map((user) => user.email.trim().toLowerCase())
    const profiles = await prisma.profile.findMany({
      where: { email: { in: emails }, supabaseId: null },
      select: { id: true, email: true },
    })
    const profileByEmail = new Map(profiles.map((profile) => [profile.email.toLowerCase(), profile.id]))
    const users = addedUsers
      .map((user) => {
        const email = user.email.trim().toLowerCase()
        const profileId = profileByEmail.get(email)
        if (!profileId) return null
        return { profileId, email, name: user.name.trim(), role: user.role }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)

    return {
      managerName: master?.fullName || master?.email || "Corretor Studio",
      users,
    }
  }

  async linkProfileSupabaseId(profileId: string, supabaseId: string): Promise<void> {
    await prisma.profile.update({
      where: { id: profileId },
      data: { supabaseId },
    })
  }
}

function parseAddedUsers(raw: unknown): RenewalAddedUserInput[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((item): item is RenewalAddedUserInput => {
    if (!item || typeof item !== "object") return false
    const record = item as Record<string, unknown>
    return (
      typeof record.name === "string" &&
      record.name.trim().length > 0 &&
      typeof record.email === "string" &&
      record.email.trim().length > 0 &&
      (record.role === "operator" || record.role === "manager")
    )
  })
}

/**
 * Cria (ou vincula) os novos usuários adicionais adicionados na renovação ao time ativo principal
 * do master. Perfis que ainda não têm `supabaseId` recebem convite por e-mail pela camada de UseCase.
 */
async function createAddedAccountUsers(
  transaction: Prisma.TransactionClient,
  input: { accountId: string; addedUsers: RenewalAddedUserInput[] },
): Promise<void> {
  const master = await transaction.profile.findUnique({
    where: { id: input.accountId },
    select: {
      activeTeamId: true,
      teamsOwned: {
        where: { deletedAt: null },
        select: { id: true },
        orderBy: { createdAt: "asc" },
        take: 1,
      },
    },
  })
  const activeOwnedTeam = master?.activeTeamId
    ? await transaction.team.findFirst({
        where: { id: master.activeTeamId, masterId: input.accountId, deletedAt: null },
        select: { id: true },
      })
    : null
  const targetTeamId = activeOwnedTeam?.id ?? master?.teamsOwned[0]?.id ?? null
  if (!targetTeamId) return

  for (const user of input.addedUsers) {
    const email = user.email.trim().toLowerCase()
    const name = user.name.trim()
    let profile = await transaction.profile.findUnique({
      where: { email },
      select: { id: true, supabaseId: true },
    })

    if (!profile) {
      profile = await transaction.profile.create({
        data: {
          email,
          fullName: name,
          role: user.role,
          managerId: input.accountId,
          activeTeamId: targetTeamId,
          functions: [],
        },
        select: { id: true, supabaseId: true },
      })
    } else {
      await transaction.profile.update({
        where: { id: profile.id },
        data: {
          managerId: input.accountId,
          ...(profile.supabaseId ? {} : { fullName: name }),
        },
      })
    }

    const existingMembership = await transaction.teamMember.findUnique({
      where: { teamId_profileId: { teamId: targetTeamId, profileId: profile.id } },
      select: { id: true },
    })
    if (!existingMembership) {
      await transaction.teamMember.create({
        data: {
          teamId: targetTeamId,
          profileId: profile.id,
          role: user.role,
          functions: [],
        },
      })
    }
  }
}

/**
 * Desativa (soft-delete) os times que o master optou por excluir na renovação e realoca o
 * `activeTeamId` de quem estava usando algum desses times para outro time ativo restante.
 */
async function deactivateAccountTeams(
  transaction: Prisma.TransactionClient,
  accountId: string,
  revokedTeamIds: string[],
  now: Date,
): Promise<void> {
  await transaction.team.updateMany({
    where: { id: { in: revokedTeamIds }, masterId: accountId, deletedAt: null },
    data: { deletedAt: now, deletedByProfileId: accountId },
  })

  const affectedProfiles = await transaction.profile.findMany({
    where: { activeTeamId: { in: revokedTeamIds } },
    select: {
      id: true,
      activeTeamId: true,
      teamMemberships: {
        where: { team: { deletedAt: null } },
        select: { teamId: true },
        orderBy: { createdAt: "asc" },
      },
    },
  })

  for (const profile of affectedProfiles) {
    const nextActiveTeamId = resolveActiveTeamAfterRevoke({
      activeTeamId: profile.activeTeamId,
      revokedTeamIds,
      remainingTeamIds: profile.teamMemberships.map((membership) => membership.teamId),
    })
    if (nextActiveTeamId !== profile.activeTeamId) {
      await transaction.profile.update({ where: { id: profile.id }, data: { activeTeamId: nextActiveTeamId } })
    }
  }
}

/**
 * Cria os novos times contratados na renovação e vincula o master como manager em cada um deles.
 * Se o master ficou sem `activeTeamId` (ex.: desativou o time anterior), aponta para o primeiro criado.
 */
async function createAddedAccountTeams(
  transaction: Prisma.TransactionClient,
  input: {
    accountId: string
    teamNames: string[]
    masterFunctions: Prisma.ProfileCreateInput["functions"] extends infer F ? F : never
  },
): Promise<void> {
  let firstCreatedTeamId: string | null = null
  for (const rawName of input.teamNames) {
    const name = rawName.trim()
    if (!name) continue
    const created = await transaction.team.create({
      data: { name, masterId: input.accountId, isDefault: false },
      select: { id: true },
    })
    if (!firstCreatedTeamId) firstCreatedTeamId = created.id
    await transaction.teamMember.create({
      data: {
        teamId: created.id,
        profileId: input.accountId,
        role: "manager",
        functions: input.masterFunctions ?? [],
      },
    })
  }

  if (firstCreatedTeamId) {
    await transaction.profile.updateMany({
      where: { id: input.accountId, activeTeamId: null },
      data: { activeTeamId: firstCreatedTeamId },
    })
  }
}

/**
 * Tira os usuários que o master não manteve somente dos times desta conta. Os times de outras
 * contas em que a pessoa também está não são tocados; se o time ativo dela era desta conta, ela
 * passa para o time que sobrou (ou fica sem time ativo, se não sobrou nenhum).
 */
/**
 * Usuário revogado na renovação: solta leads (responsável e closer), tarefas, lembretes e
 * elegibilidade de formulário público. Histórico (atividades, criador) permanece.
 */
async function releaseRevokedProfilesWork(
  transaction: Prisma.TransactionClient,
  accountId: string,
  profileIds: string[],
  accountTeamIds: string[],
): Promise<RevokedLeadRelease[]> {
  const leads = await transaction.lead.findMany({
    where: {
      managerId: accountId,
      deletedAt: null,
      OR: [{ assignedTo: { in: profileIds } }, { closerId: { in: profileIds } }],
    },
    select: { id: true, leadCode: true, name: true, status: true, teamId: true },
  })
  await transaction.lead.updateMany({
    where: { managerId: accountId, deletedAt: null, assignedTo: { in: profileIds } },
    data: { assignedTo: null },
  })
  await transaction.lead.updateMany({
    where: { managerId: accountId, deletedAt: null, closerId: { in: profileIds } },
    data: { closerId: null },
  })
  await transaction.taskAssignee.deleteMany({
    where: { profileId: { in: profileIds }, task: { lead: { managerId: accountId } } },
  })
  await transaction.publicFormEligibleCloser.deleteMany({
    where: { profileId: { in: profileIds }, form: { teamId: { in: accountTeamIds } } },
  })
  await reassignPendingFollowUpReminders(transaction, accountId, profileIds, accountTeamIds)

  return leads.map((lead) => ({
    id: lead.id,
    leadCode: lead.leadCode,
    name: lead.name,
    status: lead.status,
    teamId: lead.teamId,
  }))
}

/**
 * Lembretes pendentes do usuário revogado passam para o master da conta; os já processados
 * mantêm o dono original (histórico). Quem era só notificado perde o aviso.
 */
async function reassignPendingFollowUpReminders(
  transaction: Prisma.TransactionClient,
  accountId: string,
  profileIds: string[],
  accountTeamIds: string[],
): Promise<void> {
  const reminders = await transaction.leadFollowUpReminder.findMany({
    where: {
      teamId: { in: accountTeamIds },
      OR: [{ ownerProfileId: { in: profileIds } }, { notifyProfileIds: { hasSome: profileIds } }],
    },
    select: { id: true, ownerProfileId: true, notifyProfileIds: true, processedAt: true },
  })
  for (const reminder of reminders) {
    const ownerRevoked = profileIds.includes(reminder.ownerProfileId)
    await transaction.leadFollowUpReminder.update({
      where: { id: reminder.id },
      data: {
        ownerProfileId: ownerRevoked && !reminder.processedAt ? accountId : reminder.ownerProfileId,
        notifyProfileIds: reminder.notifyProfileIds.filter((id) => !profileIds.includes(id)),
      },
    })
  }
}

async function revokeFromAccountTeams(
  transaction: Prisma.TransactionClient,
  accountId: string,
  profileIds: string[],
): Promise<RevokedLeadRelease[]> {
  const targets = profileIds.filter((profileId) => profileId !== accountId)
  if (targets.length === 0) return []
  const accountTeamIds = (
    await transaction.team.findMany({ where: { masterId: accountId }, select: { id: true } })
  ).map((team) => team.id)
  const released = await releaseRevokedProfilesWork(transaction, accountId, targets, accountTeamIds)
  if (accountTeamIds.length === 0) return released

  await transaction.teamMember.deleteMany({
    where: { profileId: { in: targets }, teamId: { in: accountTeamIds } },
  })

  const profiles = await transaction.profile.findMany({
    where: { id: { in: targets } },
    select: {
      id: true,
      activeTeamId: true,
      teamMemberships: {
        where: { team: { deletedAt: null } },
        select: { teamId: true },
        orderBy: { createdAt: "asc" },
      },
    },
  })
  for (const profile of profiles) {
    const nextActiveTeamId = resolveActiveTeamAfterRevoke({
      activeTeamId: profile.activeTeamId,
      revokedTeamIds: accountTeamIds,
      remainingTeamIds: profile.teamMemberships.map((membership) => membership.teamId),
    })
    if (nextActiveTeamId !== profile.activeTeamId) {
      await transaction.profile.update({ where: { id: profile.id }, data: { activeTeamId: nextActiveTeamId } })
    }
  }
  return released
}

export const billingGracePaymentRepository = new BillingGracePaymentRepository()
