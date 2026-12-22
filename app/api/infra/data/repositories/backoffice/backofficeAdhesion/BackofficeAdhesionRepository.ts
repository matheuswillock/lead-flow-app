import { Prisma, UserRole, SubscriptionStatus, SubscriptionPlan, type BackofficeAdhesionStatus } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import { escapeLikePattern } from "@/lib/prisma/escape-like-pattern"
import { buildTermsAcceptanceNote } from "@/lib/legal/terms-acceptance"
import { phoneContactFields } from "@/lib/phone-contact"
import { readInstallmentLedger } from "@/lib/backoffice-adhesions/installment-ledger"
import { setLeadAuditContext, withLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context"
import type { AsaasAccountId } from "@/lib/asaas"
import type {
  BackofficeAdhesionLeadRelation,
  BackofficeAdhesionOptions,
  BackofficeAdhesionWithRelations,
  BackofficeAdhesionInvoiceSource,
  CreateBackofficeAdhesionManagerProfileInput,
  CreateBackofficeAdhesionInput,
  IBackofficeAdhesionRepository,
  ListBackofficeAdhesionsInput,
  ListBackofficeAdhesionsResult,
  MarkBackofficeAdhesionExternalPaidInput,
  SelfCheckoutLeadContact,
  UpdateBackofficeAdhesionCheckoutInput,
  UpdateBackofficeAdhesionInput,
} from "./IBackofficeAdhesionRepository"

const backofficeAdhesionUserSelect = {
  id: true,
  email: true,
  isActive: true,
  isSdr: true,
  isCloser: true,
  profile: {
    select: {
      fullName: true,
      email: true,
      cpfCnpj: true,
      phone: true,
    },
  },
} satisfies Prisma.BackofficeUserSelect

const backofficeAdhesionLeadSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  cpfCnpj: true,
  status: true,
  sdrBackofficeUserId: true,
  closerBackofficeUserId: true,
  qualificationLeadOrganization: true,
} satisfies Prisma.BackofficeLeadSelect

const backofficeAdhesionInclude = {
  lead: {
    select: backofficeAdhesionLeadSelect,
  },
  sdrBackofficeUser: {
    select: backofficeAdhesionUserSelect,
  },
  closerBackofficeUser: {
    select: backofficeAdhesionUserSelect,
  },
  product: {
    select: { name: true },
  },
} satisfies Prisma.BackofficeAdhesionInclude

const MAX_TEAM_NAME_LENGTH = 120

/** Marca os leads que nasceram do auto-checkout; é o que separa o reaproveitamento do lead de operador. */
export const SELF_CHECKOUT_LEAD_NOTES = "auto-checkout"

const eligibleLeadStatuses = ["new_opportunity", "scheduled", "no_show", "new_adhesion"] as const

function toDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value)
}

/** Parcela já paga ou com cobrança emitida no provider: o livro guarda a referência dela. */
function ledgerHasIssuedCharge(ledger: unknown): boolean {
  // Lê os dois formatos (registro antigo e { provider, externalId }) pela mesma regra do domínio.
  return readInstallmentLedger(ledger).some((entry) => entry.status === "paid" || entry.externalId !== null)
}

function buildAdhesionUpdateData(data: UpdateBackofficeAdhesionInput): Prisma.BackofficeAdhesionUpdateInput {
  return {
    ...(data.fullName !== undefined ? { fullName: data.fullName } : {}),
    ...(data.phone !== undefined ? { phone: data.phone } : {}),
    ...(data.phone !== undefined ? phoneContactFields(data.phone, "BR") : {}),
    ...(data.email !== undefined ? { email: data.email } : {}),
    ...(data.cpfCnpj !== undefined ? { cpfCnpj: data.cpfCnpj } : {}),
    ...(data.productId !== undefined ? { productId: data.productId } : {}),
    ...(data.cycle !== undefined ? { cycle: data.cycle } : {}),
    ...(data.modules !== undefined ? { modules: data.modules } : {}),
    ...(data.extraTeams !== undefined ? { extraTeams: data.extraTeams } : {}),
    ...(data.extraUsers !== undefined ? { extraUsers: data.extraUsers } : {}),
    ...(data.monthlyBaseAmount !== undefined
      ? { monthlyBaseAmount: toDecimal(data.monthlyBaseAmount) }
      : {}),
    ...(data.monthlyExtraTeamsAmount !== undefined
      ? { monthlyExtraTeamsAmount: toDecimal(data.monthlyExtraTeamsAmount) }
      : {}),
    ...(data.monthlyExtraUsersAmount !== undefined
      ? { monthlyExtraUsersAmount: toDecimal(data.monthlyExtraUsersAmount) }
      : {}),
    ...(data.monthlyTotalAmount !== undefined
      ? { monthlyTotalAmount: toDecimal(data.monthlyTotalAmount) }
      : {}),
    ...(data.totalAmount !== undefined ? { totalAmount: toDecimal(data.totalAmount) } : {}),
    ...(data.sdrBackofficeUserId !== undefined
      ? { sdrBackofficeUserId: data.sdrBackofficeUserId }
      : {}),
    ...(data.closerBackofficeUserId !== undefined
      ? { closerBackofficeUserId: data.closerBackofficeUserId }
      : {}),
    ...(data.billingType !== undefined ? { billingType: data.billingType } : {}),
    ...(data.status !== undefined ? { status: data.status } : {}),
    ...(data.hasUnlimitedUsers !== undefined
      ? { hasUnlimitedUsers: data.hasUnlimitedUsers }
      : {}),
    ...(data.tokenHash !== undefined ? { tokenHash: data.tokenHash } : {}),
    ...(data.tokenPreview !== undefined ? { tokenPreview: data.tokenPreview } : {}),
    ...(data.tokenPlain !== undefined ? ({ tokenPlain: data.tokenPlain } as object) : {}),
    ...(data.expiresAt !== undefined ? { expiresAt: data.expiresAt } : {}),
    ...(data.installmentLedger !== undefined
      ? { installmentLedger: data.installmentLedger as Prisma.InputJsonValue }
      : {}),
    ...(data.installmentSchedule !== undefined
      ? { installmentSchedule: data.installmentSchedule as Prisma.InputJsonValue }
      : {}),
    ...(data.asaasCustomerId !== undefined ? { asaasCustomerId: data.asaasCustomerId } : {}),
    ...(data.paidAt !== undefined ? { paidAt: data.paidAt } : {}),
    ...(data.extrasTotalAmount !== undefined
      ? { extrasTotalAmount: data.extrasTotalAmount == null ? null : toDecimal(data.extrasTotalAmount) }
      : {}),
  }
}

export class BackofficeAdhesionRepository implements IBackofficeAdhesionRepository {
  async createAndMoveLeadToAdhesion(
    data: CreateBackofficeAdhesionInput,
    audit: LeadAuditContext
  ): Promise<BackofficeAdhesionWithRelations> {
    return prisma.$transaction(async (tx) => {
      await setLeadAuditContext(tx, audit)
      const adhesion = await tx.backofficeAdhesion.create({
        data: {
          leadId: data.leadId,
          fullName: data.fullName,
          phone: data.phone,
          ...phoneContactFields(data.phone, "BR"),
          email: data.email ?? null,
          cpfCnpj: data.cpfCnpj,
          billingType: data.billingType ?? null,
          plan: data.plan,
          productId: data.productId ?? null,
          cycle: data.cycle,
          modules: data.modules,
          extraTeams: data.extraTeams,
          extraUsers: data.extraUsers,
          monthlyBaseAmount: toDecimal(data.monthlyBaseAmount),
          monthlyExtraTeamsAmount: toDecimal(data.monthlyExtraTeamsAmount),
          monthlyExtraUsersAmount: toDecimal(data.monthlyExtraUsersAmount),
          monthlyTotalAmount: toDecimal(data.monthlyTotalAmount),
          totalAmount: toDecimal(data.totalAmount),
          tokenHash: data.tokenHash,
          tokenPreview: data.tokenPreview,
          ...(data.tokenPlain !== undefined ? ({ tokenPlain: data.tokenPlain } as object) : {}),
          expiresAt: data.expiresAt,
          sdrBackofficeUserId: data.sdrBackofficeUserId ?? null,
          closerBackofficeUserId: data.closerBackofficeUserId ?? null,
          createdByBackofficeUserId: data.createdByBackofficeUserId ?? null,
          requestedUserTypeSlug: data.requestedUserTypeSlug ?? null,
          requestedMemberProAccessExpiresAt: data.requestedMemberProAccessExpiresAt ?? null,
          sponsorMasterId: data.sponsorMasterId ?? null,
          multiskillEnabled: data.multiskillEnabled ?? false,
          hasUnlimitedUsers: data.hasUnlimitedUsers ?? false,
          additionalUsersData: (data.additionalUsersData ?? []) as Prisma.InputJsonValue,
          additionalTeamsData: (data.additionalTeamsData ?? []) as Prisma.InputJsonValue,
          installmentSchedule: (data.installmentSchedule ?? []) as Prisma.InputJsonValue,
          installmentLedger: (data.installmentLedger ?? []) as Prisma.InputJsonValue,
          couponId: data.couponId ?? null,
          couponCode: data.couponCode ?? null,
          couponDiscountType: data.couponDiscountType ?? null,
          couponDiscountValue:
            data.couponDiscountValue == null ? null : toDecimal(data.couponDiscountValue),
          couponDiscountAmount:
            data.couponDiscountAmount == null ? null : toDecimal(data.couponDiscountAmount),
          extrasTotalAmount: data.extrasTotalAmount == null ? null : toDecimal(data.extrasTotalAmount),
          // E4/E5 de [[10 — Fundações Multi-conta — Backend]] (C33): toda
          // adesão nova nasce na conta primary — as cobranças que essa
          // adesão vai gerar (createCheckout/chargePendingInstallments)
          // sempre passam por asaasFetch, que aponta para a primary. Sem
          // isso a coluna cai no default do schema (legacy) e o lookup do
          // webhook, que filtra por conta, nunca encontra a adesão.
          asaasAccount: "primary",
        },
        include: backofficeAdhesionInclude,
      })

      await tx.backofficeLead.update({
        where: { id: data.leadId },
        data: {
          status: "new_adhesion",
          statusEnteredAt: new Date(),
        },
      })

      return adhesion
    })
  }

  async list(input: ListBackofficeAdhesionsInput): Promise<ListBackofficeAdhesionsResult> {
    const page = Math.max(input.page, 1)
    const pageSize = Math.max(input.pageSize, 5)
    const query = input.query?.trim()
    const where: Prisma.BackofficeAdhesionWhereInput = {
      ...(input.status ? { status: input.status } : {}),
      ...(query
        ? {
            OR: [
              { fullName: { contains: query, mode: "insensitive" } },
              { phone: { contains: query, mode: "insensitive" } },
              { email: { contains: query, mode: "insensitive" } },
              { lead: { name: { contains: query, mode: "insensitive" } } },
            ],
          }
        : {}),
    }

    const [items, totalItems] = await Promise.all([
      prisma.backofficeAdhesion.findMany({
        where,
        include: backofficeAdhesionInclude,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.backofficeAdhesion.count({ where }),
    ])

    return { items, totalItems }
  }

  async findById(id: string): Promise<BackofficeAdhesionWithRelations | null> {
    return prisma.backofficeAdhesion.findUnique({
      where: { id },
      include: backofficeAdhesionInclude,
    })
  }

  async findByLeadId(leadId: string): Promise<BackofficeAdhesionWithRelations | null> {
    return prisma.backofficeAdhesion.findUnique({
      where: { leadId },
      include: backofficeAdhesionInclude,
    })
  }

  async findByAsaasPaymentId(
    paymentId: string,
    account: AsaasAccountId
  ): Promise<BackofficeAdhesionWithRelations | null> {
    return prisma.backofficeAdhesion.findFirst({
      where: { asaasPaymentId: paymentId, asaasAccount: account },
      include: backofficeAdhesionInclude,
    })
  }

  async findByLedgerAsaasPaymentId(
    paymentId: string,
    account: AsaasAccountId
  ): Promise<BackofficeAdhesionWithRelations | null> {
    // Registro antigo grava `asaasPaymentId`; a entrada nova grava `externalId`.
    const legacyPayload = JSON.stringify([{ asaasPaymentId: paymentId }])
    const payload = JSON.stringify([{ externalId: paymentId }])
    const rows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM backoffice_adhesions
      WHERE ("installmentLedger" @> CAST(${legacyPayload} AS jsonb)
          OR "installmentLedger" @> CAST(${payload} AS jsonb))
        AND "asaasAccount" = ${account}::"asaas_account"
      LIMIT 1
    `
    const id = rows[0]?.id
    if (!id) return null
    return this.findById(id)
  }

  async findByCreatedProfileId(profileId: string): Promise<BackofficeAdhesionInvoiceSource[]> {
    const adhesions = await prisma.backofficeAdhesion.findMany({
      where: { createdProfileId: profileId },
      select: {
        id: true,
        installmentLedger: true,
        paidAt: true,
        createdAt: true,
        asaasCustomerId: true,
        asaasAccount: true,
        product: {
          select: {
            name: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    })

    return adhesions.map((adhesion) => ({
      id: adhesion.id,
      productName: adhesion.product?.name ?? null,
      installmentLedger: adhesion.installmentLedger,
      paidAt: adhesion.paidAt,
      createdAt: adhesion.createdAt,
      asaasCustomerId: adhesion.asaasCustomerId,
      asaasAccount: adhesion.asaasAccount,
    }))
  }

  async mutateInstallmentLedger(
    id: string,
    apply: (ledger: unknown) => unknown
  ): Promise<BackofficeAdhesionWithRelations> {
    return prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ installmentLedger: unknown }>>`
        SELECT "installmentLedger"
        FROM backoffice_adhesions
        WHERE id = ${id}::uuid
        FOR UPDATE
      `
      const current = rows[0]?.installmentLedger ?? []
      const next = apply(current)
      return tx.backofficeAdhesion.update({
        where: { id },
        data: { installmentLedger: next as Prisma.InputJsonValue },
        include: backofficeAdhesionInclude,
      })
    })
  }

  async findByTokenHash(tokenHash: string): Promise<BackofficeAdhesionWithRelations | null> {
    return prisma.backofficeAdhesion.findUnique({
      where: { tokenHash },
      include: backofficeAdhesionInclude,
    })
  }

  async update(
    id: string,
    data: UpdateBackofficeAdhesionInput
  ): Promise<BackofficeAdhesionWithRelations> {
    return prisma.backofficeAdhesion.update({
      where: { id },
      data: buildAdhesionUpdateData(data),
      include: backofficeAdhesionInclude,
    })
  }

  async updateIfUnsettled(
    id: string,
    data: UpdateBackofficeAdhesionInput
  ): Promise<BackofficeAdhesionWithRelations | null> {
    return prisma.$transaction(async (tx) => {
      // A trava da linha serializa com quem cria pagamento (a FK da tentativa pega a mesma linha):
      // a checagem e a gravação acontecem sobre o mesmo estado.
      const locked = await tx.$queryRaw<
        Array<{ status: string; asaasPaymentId: string | null; invoiceUrl: string | null; installmentLedger: unknown }>
      >`
        SELECT status::text AS status, "asaasPaymentId", "invoiceUrl", "installmentLedger"
        FROM backoffice_adhesions
        WHERE id = ${id}::uuid
        FOR UPDATE
      `
      const row = locked[0]
      if (row?.status !== "pending") return null
      // Cobrança já emitida (referência na adesão ou parcela paga/com cobrança viva no livro): o
      // livro não pode ser zerado nem o valor trocado por baixo dela. Falha fechada.
      if (row.asaasPaymentId || row.invoiceUrl || ledgerHasIssuedCharge(row.installmentLedger)) return null
      // Pagamento já confirmado, concluído ou em revisão (qualquer provider): o valor não pode mais mudar.
      const settled = await tx.backofficeAdhesionPayment.count({
        where: { adhesionId: id, status: { in: ["confirmed", "completed", "review"] } },
      })
      if (settled > 0) return null
      // Cobranças em aberto ou que falharam deixam de valer com o novo valor: uma confirmação tardia
      // de qualquer uma delas cai em revisão manual em vez de ativar com o valor antigo.
      await tx.backofficeAdhesionPayment.updateMany({
        where: { adhesionId: id, status: { in: ["pending", "failed"] } },
        data: { status: "superseded", failureReason: "superseded_by_adhesion_change" },
      })
      return tx.backofficeAdhesion.update({
        where: { id },
        // A cotação gravada era do valor antigo: sem ela nenhum pagamento anterior casa com a adesão.
        data: { ...buildAdhesionUpdateData(data), quoteSnapshot: Prisma.DbNull, quoteHash: null },
        include: backofficeAdhesionInclude,
      })
    })
  }

  async updateCheckoutData(
    id: string,
    data: UpdateBackofficeAdhesionCheckoutInput
  ): Promise<BackofficeAdhesionWithRelations> {
    const { quoteSnapshot, ...checkoutData } = data
    const updateData: Prisma.BackofficeAdhesionUncheckedUpdateInput = {
      ...checkoutData,
      ...(checkoutData.phone !== undefined ? phoneContactFields(checkoutData.phone, "BR") : {}),
      ...(quoteSnapshot !== undefined
        ? { quoteSnapshot: quoteSnapshot as Prisma.InputJsonValue }
        : {}),
    }
    return prisma.backofficeAdhesion.update({
      where: { id },
      data: updateData,
      include: backofficeAdhesionInclude,
    })
  }

  async markExternalPaid(
    id: string,
    data: MarkBackofficeAdhesionExternalPaidInput
  ): Promise<BackofficeAdhesionWithRelations> {
    return prisma.backofficeAdhesion.update({
      where: { id },
      data: {
        fullName: data.fullName,
        phone: data.phone,
        ...phoneContactFields(data.phone, "BR"),
        email: data.email,
        cpfCnpj: data.cpfCnpj ?? null,
        billingType: "EXTERNAL",
        status: "paid",
        paidAt: data.paidAt,
        ...(data.asaasCustomerId !== undefined
          ? { asaasCustomerId: data.asaasCustomerId }
          : {}),
      },
      include: backofficeAdhesionInclude,
    })
  }

  async updateStatus(
    id: string,
    status: BackofficeAdhesionStatus,
    dates?: { paidAt?: Date; overdueAt?: Date; canceledAt?: Date }
  ): Promise<BackofficeAdhesionWithRelations> {
    return prisma.backofficeAdhesion.update({
      where: { id },
      data: {
        status,
        ...(dates?.paidAt ? { paidAt: dates.paidAt } : {}),
        ...(dates?.overdueAt ? { overdueAt: dates.overdueAt } : {}),
        ...(dates?.canceledAt ? { canceledAt: dates.canceledAt } : {}),
      },
      include: backofficeAdhesionInclude,
    })
  }

  async markAccountCreated(
    id: string,
    data: { createdProfileId: string; createdSupabaseId: string }
  ): Promise<BackofficeAdhesionWithRelations> {
    return prisma.backofficeAdhesion.update({
      where: { id },
      data,
      include: backofficeAdhesionInclude,
    })
  }

  async findProfileIdByEmail(email: string): Promise<string | null> {
    const profile = await prisma.profile.findFirst({
      where: { email: { equals: escapeLikePattern(email), mode: "insensitive" } },
      select: { id: true },
    })

    return profile?.id ?? null
  }

  async createSelfCheckoutLead(
    input: SelfCheckoutLeadContact,
    audit: LeadAuditContext
  ): Promise<BackofficeAdhesionLeadRelation> {
    return withLeadAuditContext(audit, (tx) =>
      tx.backofficeLead.create({
        data: {
          name: input.name,
          email: input.email,
          phone: input.phone,
          ...phoneContactFields(input.phone, "BR"),
          origin: "landing_page",
          cpfCnpj: input.cnpj ?? null,
          // Preferência: nome fantasia; sem ele, a razão social. Vira o nome do time da conta.
          qualificationLeadOrganization:
            input.companyTradeName?.trim() || input.companyLegalName?.trim() || null,
          notes: [
            SELF_CHECKOUT_LEAD_NOTES,
            input.companyLegalName ? `Razão social: ${input.companyLegalName}` : null,
            input.companyTradeName ? `Nome fantasia: ${input.companyTradeName}` : null,
            input.cnpj ? `CNPJ: ${input.cnpj}` : null,
            input.termsAcceptedAt
              ? buildTermsAcceptanceNote(input.termsAcceptedAt, input.termsVersion ?? "não informada")
              : null,
          ]
            .filter((line): line is string => Boolean(line))
            .join("\n"),
          createdByProfileId: null,
        },
        select: backofficeAdhesionLeadSelect,
      })
    )
  }

  /**
   * Nota de aceite no lead. Lead na lixeira não falha a liquidação: o pagamento já foi registrado
   * na adesão, e a nota só é gravada num lead ativo.
   */
  async appendLeadNote(leadId: string, note: string, audit: LeadAuditContext): Promise<void> {
    // shortcut: leitura e escrita separadas; duas tentativas simultâneas podem perder uma linha de aceite. Upgrade: concatenar no SQL.
    await withLeadAuditContext(audit, async (tx) => {
      const lead = await tx.backofficeLead.findUnique({
        where: { id: leadId },
        select: { notes: true },
      })
      if (!lead) return
      await tx.backofficeLead.updateMany({
        where: { id: leadId },
        data: { notes: [lead.notes, note].filter(Boolean).join("\n") },
      })
    })
  }

  async createPaidManagerProfile(
    data: CreateBackofficeAdhesionManagerProfileInput
  ): Promise<{ profileId: string; supabaseId: string }> {
    const profileData: Prisma.ProfileUncheckedCreateInput = {
      supabaseId: data.supabaseId,
      fullName: data.fullName,
      phone: data.phone,
      ...phoneContactFields(data.phone, "BR"),
      email: data.email,
      role: UserRole.manager,
      isMaster: true,
      functions: ["SDR", "CLOSER"],
      cpfCnpj: data.cpfCnpj ?? undefined,
      asaasCustomerId: data.asaasCustomerId ?? undefined,
      subscriptionId: data.subscriptionId ?? undefined,
      subscriptionStatus: "active",
      subscriptionPlan: "manager_base",
      operatorCount: data.operatorCount,
      subscriptionStartDate: data.subscriptionStartDate,
      postalCode: data.postalCode ?? undefined,
      address: data.address ?? undefined,
      addressNumber: data.addressNumber ?? undefined,
      neighborhood: data.neighborhood ?? undefined,
      complement: data.complement ?? undefined,
      city: data.city ?? undefined,
      state: data.state ?? undefined,
      hasPermanentSubscription: data.hasPermanentSubscription ?? false,
      hasUnlimitedUsers: data.hasUnlimitedUsers ?? false,
      multiskillEnabled: data.multiskillEnabled ?? false,
      sponsorMasterId: data.sponsorMasterId ?? undefined,
    }

    const profile = await prisma.$transaction(async (tx) => {
      const createdProfile = await tx.profile.create({ data: profileData })
      const team = await tx.team.create({
        data: {
          name: data.teamName?.trim().slice(0, MAX_TEAM_NAME_LENGTH) || "Meu Time",
          masterId: createdProfile.id,
          isDefault: true,
        },
      })

      await tx.teamMember.create({
        data: {
          teamId: team.id,
          profileId: createdProfile.id,
          role: "manager",
          functions: createdProfile.functions ?? [],
          canCreateAccountUsers: true,
          canManageAccountTeams: true,
        },
      })

      await tx.profile.update({
        where: { id: createdProfile.id },
        data: { activeTeamId: team.id },
      })

      return createdProfile
    })

    return { profileId: profile.id, supabaseId: data.supabaseId }
  }

  async activateCreatedProfileSubscription(
    profileId: string,
    data: {
      subscriptionEndDate: Date
      subscriptionCycle: string
      subscriptionNextDueDate: Date
    }
  ): Promise<void> {
    await prisma.profile.update({
      where: { id: profileId },
      data,
    })
  }

  async revokePaidAdhesionAccess(profileId: string): Promise<void> {
    await prisma.$transaction([
      prisma.profile.update({
        where: { id: profileId },
        data: { subscriptionStatus: SubscriptionStatus.canceled },
      }),
      prisma.profileSubscription.updateMany({
        where: { profileId },
        data: { subscriptionStatus: SubscriptionStatus.canceled },
      }),
    ])
  }

  async upsertProfileSubscription(data: {
    profileId: string
    adhesionId: string
    productId: string
    subscriptionStatus: string
    subscriptionPlan: string
    subscriptionCycle: string
    subscriptionStartDate: Date
    subscriptionEndDate: Date
    subscriptionNextDueDate: Date
  }): Promise<void> {
    const payload = {
      adhesionId: data.adhesionId,
      productId: data.productId,
      subscriptionStatus: data.subscriptionStatus as SubscriptionStatus,
      subscriptionPlan: data.subscriptionPlan as SubscriptionPlan,
      subscriptionCycle: data.subscriptionCycle,
      subscriptionStartDate: data.subscriptionStartDate,
      subscriptionEndDate: data.subscriptionEndDate,
      subscriptionNextDueDate: data.subscriptionNextDueDate,
    }
    const subscription = await prisma.profileSubscription.upsert({
      where: { profileId: data.profileId },
      create: { profileId: data.profileId, ...payload, hasPermanentSubscription: false },
      update: payload,
      select: { id: true },
    })

    const activeAdhesions = await prisma.backofficeAdhesion.findMany({
      where: {
        createdProfileId: data.profileId,
        status: "paid",
      },
      select: { extraTeams: true, extraUsers: true },
    })

    if (activeAdhesions.length > 0) {
      const capacity = activeAdhesions.reduce(
        (acc, adhesion) => ({
          includedExtraTeams: acc.includedExtraTeams + Math.max(0, adhesion.extraTeams),
          includedExtraUsers: acc.includedExtraUsers + Math.max(0, adhesion.extraUsers),
        }),
        { includedExtraTeams: 0, includedExtraUsers: 0 }
      )

      try {
        await prisma.profileSubscriptionCapacity.upsert({
          where: { profileSubscriptionId: subscription.id },
          create: {
            profileSubscriptionId: subscription.id,
            ...capacity,
          },
          update: capacity,
        })
      } catch (error) {
        console.info("[BackofficeAdhesionRepository] Tabela de capacidades indisponível; backfill posterior necessário.", error)
      }
    }
  }

  async clearPaymentArtifacts(id: string): Promise<BackofficeAdhesionWithRelations> {
    return prisma.backofficeAdhesion.update({
      where: { id },
      data: {
        status: "pending",
        asaasPaymentId: null,
        asaasInstallmentId: null,
        installmentCount: null,
        pixQrCode: null,
        pixPayload: null,
        bankSlipUrl: null,
        invoiceUrl: null,
        paymentDueDate: null,
      },
      include: backofficeAdhesionInclude,
    })
  }

  async getOptions(): Promise<BackofficeAdhesionOptions> {
    const [leads, users] = await Promise.all([
      prisma.backofficeLead.findMany({
        where: {
          status: { in: [...eligibleLeadStatuses] },
          adhesion: null,
        },
        select: backofficeAdhesionLeadSelect,
        orderBy: { updatedAt: "desc" },
      }),
      prisma.backofficeUser.findMany({
        where: { isActive: true },
        select: backofficeAdhesionUserSelect,
        orderBy: { profile: { fullName: "asc" } },
      }),
    ])

    return { leads, users, sponsorOptions: [] }
  }

  async cancelAdhesionAndRestoreLead(
    adhesionId: string,
    previousLeadStatus: import("@prisma/client").BackofficeLeadStatus,
    audit: LeadAuditContext
  ): Promise<void> {
    const adhesion = await prisma.backofficeAdhesion.findUnique({
      where: { id: adhesionId },
      select: { leadId: true },
    })
    if (!adhesion) return

    await prisma.$transaction(async (tx) => {
      await setLeadAuditContext(tx, audit)
      await tx.backofficeAdhesion.delete({ where: { id: adhesionId } })
      // updateMany: lead na lixeira não faz a cancelação falhar; o status só volta num lead ativo.
      await tx.backofficeLead.updateMany({
        where: { id: adhesion.leadId },
        data: { status: previousLeadStatus },
      })
    })
  }

  async updateLeadEmail(leadId: string, email: string, audit: LeadAuditContext): Promise<void> {
    await withLeadAuditContext(audit, (tx) =>
      tx.backofficeLead.update({
        where: { id: leadId },
        data: { email },
      })
    )
  }

  async findProfileEmailById(profileId: string): Promise<string | null> {
    const profile = await prisma.profile.findUnique({
      where: { id: profileId },
      select: { email: true },
    })
    return profile?.email ?? null
  }

  async updateProfileEmail(profileId: string, email: string): Promise<void> {
    await prisma.profile.update({
      where: { id: profileId },
      data: { email },
    })
  }

  async syncLeadAndProfileEmails(
    input: {
      leadId: string
      profileId: string | null
      email: string
    },
    audit: LeadAuditContext
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await setLeadAuditContext(tx, audit)
      await tx.backofficeLead.update({
        where: { id: input.leadId },
        data: { email: input.email },
      })
      if (input.profileId) {
        await tx.profile.update({
          where: { id: input.profileId },
          data: { email: input.email },
        })
      }
    })
  }
}
