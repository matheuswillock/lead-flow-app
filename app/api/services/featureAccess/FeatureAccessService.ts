import type {
  IFeatureAccessService,
  ResolveFeatureAccessInput,
  FeatureAccessResult,
  WaitlistFeatureSummary,
} from "./IFeatureAccessService"
import { FEATURE_PRODUCT_SLUG_MAP } from "@/lib/features/feature-product-slug-map"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import type {
  ActiveFeatureRecord,
  EmailBetaAccessContext,
  IFeatureAccessRepository,
  UserRoleInfo,
} from "@/app/api/infra/data/repositories/featureAccess/IFeatureAccessRepository"
import { FeatureAccessRepository } from "@/app/api/infra/data/repositories/featureAccess/FeatureAccessRepository"
import { addProductFeatureSlugsToSet } from "@/lib/backoffice-products/product-feature-slugs"
import { isAccountMasterBanned } from "@/lib/account/isAccountMasterBanned"
import { resolveEffectiveNextDueDate } from "@/lib/billing/delinquency-tier"
import {
  isActiveMemberProAssignment,
  isBlockingMemberProAssignment,
} from "@/app/api/shared/billing/memberProBillingRules"
import { resolveBillingGraceUntil, resolveMemberProLossGraceUntil } from "@/app/api/shared/billing/billingGraceWindow"

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["active", "trial"])

type ActiveFeature = ActiveFeatureRecord

function roleHasPublicAccess(level: string): boolean {
  switch (level) {
    case "NONE":
      return false
    case "READ":
    case "FULL":
    default:
      return true
  }
}

function principalsForUser(user: UserRoleInfo): Set<string> {
  const principals = new Set<string>()
  if (user.isMaster) principals.add("MASTER")
  if (user.role === "manager") principals.add("MANAGER")
  if (user.role === "backoffice") principals.add("BACKOFFICE")
  if (user.role === "operator") principals.add("OPERATOR")
  if (user.functions.includes("SDR")) principals.add("SDR")
  if (user.functions.includes("CLOSER")) principals.add("CLOSER")
  if (user.canManageAccountTeams) principals.add("CAN_MANAGE_TEAMS")
  if (user.canCreateAccountUsers) principals.add("CAN_CREATE_USERS")
  return principals
}

function evaluatePrincipalRules(
  accessRules: ActiveFeature["accessRules"],
  defaultAccessLevel: string,
  principals: Set<string>
): boolean {
  if (accessRules.length > 0) {
    const matchingRules = accessRules.filter((rule) => principals.has(rule.principal))
    return matchingRules.some((rule) => rule.accessLevel !== "NONE")
  }

  return roleHasPublicAccess(defaultAccessLevel)
}

function resolveBillingProductSlug(
  feature: ActiveFeature,
  featureById: Map<string, ActiveFeature>
): string | null {
  if (!feature.parentId || !feature.billedSeparately) {
    const visited = new Set<string>()
    let current: ActiveFeature | undefined = feature

    while (current?.parentId && !visited.has(current.id)) {
      visited.add(current.id)
      const parent = featureById.get(current.parentId)
      if (!parent) break
      if (!parent.billedSeparately) {
        current = parent
        continue
      }
      break
    }

    const slug = current?.productSlug ?? FEATURE_PRODUCT_SLUG_MAP[current?.slug ?? ""]
    return slug ?? null
  }

  return feature.productSlug ?? FEATURE_PRODUCT_SLUG_MAP[feature.slug] ?? null
}

export class FeatureAccessService implements IFeatureAccessService {
  constructor(private readonly repository: IFeatureAccessRepository) {}

  async hasTeamFeatureAccess(data: { teamId: string; featureSlug: string }): Promise<boolean> {
    const managerId = await this.repository.findTeamMasterId(data.teamId)
    if (!managerId) return false

    const access = await this.resolveAllowedSlugs({
      profileId: managerId,
      managerId,
      activeTeamId: data.teamId,
      teamContext: {
        isMaster: true,
        role: "manager",
        functions: [],
        canManageAccountTeams: true,
        canCreateAccountUsers: true,
      },
    })

    return access.slugs.includes(data.featureSlug)
  }

  async hasTeamBetaFeatureAccess(data: { teamId: string; featureSlug: string }): Promise<boolean> {
    const managerId = await this.repository.findTeamMasterId(data.teamId)
    if (!managerId) return false

    const access = await this.resolveAllowedSlugs({
      profileId: managerId,
      managerId,
      activeTeamId: data.teamId,
      teamContext: {
        isMaster: true,
        role: "manager",
        functions: [],
        canManageAccountTeams: true,
        canCreateAccountUsers: true,
      },
    })

    return access.betaLabelSlugs.includes(data.featureSlug)
  }

  async resolveAllowedSlugs(data: ResolveFeatureAccessInput): Promise<FeatureAccessResult> {
    const ownerProfileId = data.managerId || data.profileId

    // Quando o TeamContext vem do getTeamAccess, não refaz profile/teamMember.
    const currentUserRoleFromContext: UserRoleInfo | null = data.teamContext
      ? {
          isMaster: data.teamContext.isMaster,
          role: data.teamContext.role,
          functions: data.teamContext.functions,
          canManageAccountTeams: data.teamContext.canManageAccountTeams,
          canCreateAccountUsers: data.teamContext.canCreateAccountUsers,
          userTypeSlug: "common",
          memberProActive: false,
          memberProExpiresAt: null,
          activeTeamId: data.activeTeamId ?? null,
        }
      : null

    const [
      features,
      ownerProfile,
      ownerProfileSubscription,
      userSubscriptions,
      ownerSubscriptions,
      currentUserRole,
      ownerUserType,
      ownerBanned,
      hasTemporaryBillingGrace,
      hasActiveExpiredMemberProCrmGrace,
    ] = await Promise.all([
      this.repository.listActiveFeatures(),
      this.repository.findOwnerProfile(ownerProfileId),
      this.repository.findOwnerProfileSubscription(ownerProfileId),
      this.repository.listActiveUserSubscriptions(data.profileId),
      this.repository.listActiveUserSubscriptions(ownerProfileId),
      currentUserRoleFromContext
        ? Promise.resolve(currentUserRoleFromContext)
        : this.repository.findCurrentUserRoleInfo(data.profileId),
      this.repository.findUserTypeAssignment(ownerProfileId),
      isAccountMasterBanned(ownerProfileId),
      data.activeTeamId
        ? this.repository.hasActiveTemporaryBillingGrace(data.activeTeamId)
        : Promise.resolve(false),
      data.activeTeamId
        ? this.repository.hasActiveExpiredMemberProCrmGrace(data.activeTeamId)
        : Promise.resolve(false),
    ])

    const userTypeSlug = ownerUserType?.slug ?? "common"
    const memberProExpiresAt = ownerUserType?.accessExpiresAt ?? null
    const memberProActive = isActiveMemberProAssignment(
      ownerUserType
        ? {
            slug: ownerUserType.slug,
            accessStartsAt: ownerUserType.accessStartsAt ? new Date(ownerUserType.accessStartsAt) : null,
            accessExpiresAt: ownerUserType.accessExpiresAt ? new Date(ownerUserType.accessExpiresAt) : null,
          }
        : null
    )
    const memberProBlocked = isBlockingMemberProAssignment(
      ownerUserType
        ? {
            slug: ownerUserType.slug,
            accessStartsAt: ownerUserType.accessStartsAt ? new Date(ownerUserType.accessStartsAt) : null,
            accessExpiresAt: ownerUserType.accessExpiresAt ? new Date(ownerUserType.accessExpiresAt) : null,
          }
        : null
    )

    const safeUserRole: UserRoleInfo = {
      ...(currentUserRole ?? {
        isMaster: false,
        role: "operator",
        functions: [],
        canManageAccountTeams: false,
        canCreateAccountUsers: false,
        userTypeSlug: "common",
        memberProActive: false,
        memberProExpiresAt: null,
        activeTeamId: null,
      }),
      userTypeSlug,
      memberProActive,
      memberProExpiresAt,
    }

    const hasPermanentAccess =
      ownerProfile?.hasPermanentSubscription === true ||
      ownerProfileSubscription?.hasPermanentSubscription === true

    const hasActiveMainSubscription =
      ACTIVE_SUBSCRIPTION_STATUSES.has(ownerProfile?.subscriptionStatus ?? "") ||
      ACTIVE_SUBSCRIPTION_STATUSES.has(ownerProfileSubscription?.subscriptionStatus ?? "")

    const now = new Date()
    const memberProExpired =
      ownerUserType?.slug === "member_pro" &&
      ownerUserType.accessExpiresAt !== null &&
      ownerUserType.accessExpiresAt !== undefined &&
      new Date(ownerUserType.accessExpiresAt).getTime() <= now.getTime() &&
      (!ownerUserType.accessStartsAt ||
        new Date(ownerUserType.accessStartsAt).getTime() <= now.getTime())

    // Mesma janela de carência (vencimento + BILLING_GRACE_DAYS) que AccountAccessDecisionService
    // já usa pro banner "regularize até"/estado read_only — calculada aqui em vez de depender
    // de uma BillingAccessGrace manual, pra não deixar os sistemas divergirem. O vencimento é a
    // data mais antiga entre perfil e assinatura (resolveEffectiveNextDueDate) — mesma regra que
    // AccountAccessDecisionRepository já aplica antes de decide(); usar qualquer outra combinação
    // aqui faria os dois decisores divergirem sobre quando a conta entrou em atraso.
    const dueDateGraceUntil = resolveBillingGraceUntil(
      {
        subscriptionStatus: ownerProfileSubscription?.subscriptionStatus ?? ownerProfile?.subscriptionStatus ?? null,
        subscriptionNextDueDate: resolveEffectiveNextDueDate(
          ownerProfileSubscription?.subscriptionNextDueDate,
          ownerProfile?.subscriptionNextDueDate
        ),
      },
      now
    )
    // Perdeu o Member PRO sem assinatura paga em dia: mesma regra do atraso (5 dias e depois só
    // leitura), a mesma que AccountAccessDecisionService aplica. Nenhum time fica pausado por isso.
    // Só Member PRO que de fato expirou (um que não começou ou sem data nunca concedeu acesso) e só
    // sem assinatura suspensa (que vai direto para leitura, mais abaixo) ou cancelada (restrita),
    // como no decisor da conta.
    const ownerSubscriptionStatus = ownerProfileSubscription?.subscriptionStatus ?? ownerProfile?.subscriptionStatus ?? null
    const memberProExpiredAt = memberProExpiresAt ? new Date(memberProExpiresAt) : null
    const memberProLossGraceUntil =
      memberProBlocked &&
      !hasActiveMainSubscription &&
      memberProExpiredAt !== null &&
      memberProExpiredAt.getTime() <= now.getTime() &&
      ownerSubscriptionStatus !== "suspended" &&
      ownerSubscriptionStatus !== "canceled"
        ? resolveMemberProLossGraceUntil(memberProExpiredAt, now)
        : null
    const dynamicGraceUntil =
      dueDateGraceUntil && memberProLossGraceUntil
        ? new Date(Math.max(dueDateGraceUntil.getTime(), memberProLossGraceUntil.getTime()))
        : (dueDateGraceUntil ?? memberProLossGraceUntil)
    const hasDynamicMemberProCrmGrace = dynamicGraceUntil !== null && dynamicGraceUntil.getTime() > now.getTime()

    const memberProGraceOverride =
      memberProExpired &&
      !hasPermanentAccess &&
      !hasActiveMainSubscription &&
      ownerProfileSubscription?.product?.featureSlugs.includes("crm") === true &&
      (hasDynamicMemberProCrmGrace || (hasTemporaryBillingGrace && hasActiveExpiredMemberProCrmGrace))

    // Carência de cobrança, dentro ou fora do prazo (mesma janela de AccountAccessDecisionService:
    // "allowed" com aviso dentro do prazo, "read_only" depois dele): a conta não está ativa, mas
    // continua past_due — acesso a tudo que já tinha contratado, sem lista fixa de módulos.
    // Generaliza o que antes só valia pro caso Member PRO + CRM (memberProGraceOverride, mantido
    // acima intacto — é o fix já validado em produção do PR #1395).
    const isGenericBillingGrace =
      !hasPermanentAccess &&
      !hasActiveMainSubscription &&
      !memberProActive &&
      dynamicGraceUntil !== null
    const isGenericBillingGraceExpired = isGenericBillingGrace && dynamicGraceUntil!.getTime() <= now.getTime()
    // Assinatura suspensa: somente leitura direto, sem carência (decisão do dono, 2026-12-01), a mesma
    // regra de AccountAccessDecisionService. Cancelada e conta banida seguem sem acesso.
    const isSuspendedReadOnly =
      ownerSubscriptionStatus === "suspended" &&
      !hasPermanentAccess &&
      !hasActiveMainSubscription &&
      !memberProActive

    // Mesmo critério de isAccountSubscriptionActive, sem repetir as queries:
    // ownerProfile + ownerProfileSubscription já foram buscados acima.
    const accountSubscriptionActive =
      hasPermanentAccess ||
      memberProGraceOverride ||
      isGenericBillingGrace ||
      isSuspendedReadOnly ||
      hasActiveMainSubscription ||
      (!memberProBlocked && (memberProActive || hasTemporaryBillingGrace))
    if (!accountSubscriptionActive || ownerBanned) {
      return {
        slugs: [],
        betaSlugs: [],
        betaLabelSlugs: [],
        waitlistSlugs: [],
        waitlistFeatures: [],
        comingSoonSlugs: [],
        userRole: safeUserRole,
      }
    }

    // Fora do caso Member PRO + CRM (que já é full access) e só depois que a carência expira,
    // o acesso vira somente leitura: a API recusa mutações (requireWritableAccountAccess/
    // getTeamAccess), este campo só informa o front.
    const accessMode: "full" | "read_only" =
      (isGenericBillingGraceExpired || isSuspendedReadOnly) && !memberProGraceOverride ? "read_only" : "full"

    const temporaryBillingGraceIsOnlyAccess =
      hasTemporaryBillingGrace &&
      !hasPermanentAccess &&
      !hasActiveMainSubscription &&
      !memberProActive


    const effectiveTeamId = data.activeTeamId ?? safeUserRole.activeTeamId
    const [betaEligibleFeatureIds, exemptFeatureIds, activeAddonSlugs] = await Promise.all([
      this.repository.resolveBetaEligibleFeatureIds({
        profileId: data.profileId,
        activeTeamId: effectiveTeamId,
        managerId: data.managerId || null,
        isMaster: safeUserRole.isMaster,
      }),
      this.repository.resolveExemptFeatureIds?.({
        profileId: data.profileId,
        activeTeamId: effectiveTeamId,
        managerId: data.managerId || null,
        isMaster: safeUserRole.isMaster,
      }) ?? Promise.resolve(new Set<string>()),
      effectiveTeamId && this.repository.listActiveTeamAddonSlugs
        ? this.repository.listActiveTeamAddonSlugs(effectiveTeamId)
        : Promise.resolve(new Set<string>()),
    ])

    const paidProductSlugs = new Set<string>()
    for (const item of userSubscriptions) {
      addProductFeatureSlugsToSet(paidProductSlugs, item.product)
    }
    for (const item of ownerSubscriptions) {
      addProductFeatureSlugsToSet(paidProductSlugs, item.product)
    }

    // isGenericBillingGrace entra aqui: a carência (dentro ou fora do prazo) dá acesso ao
    // que a conta já tinha contratado, e isso vem do produto da própria assinatura do dono —
    // sem isso, "leitura em tudo que já tinha" nunca inclui as features PAID/ADDON reais.
    const keepsOwnerPlanProduct =
      hasActiveMainSubscription || hasTemporaryBillingGrace || isGenericBillingGrace || isSuspendedReadOnly
    if (keepsOwnerPlanProduct && ownerProfileSubscription?.product) {
      addProductFeatureSlugsToSet(paidProductSlugs, ownerProfileSubscription.product)
    }

    // Member PRO vigente é uma concessão de CRM feita por admin: vale mesmo com a assinatura em
    // past_due, sem produto na assinatura ou com o plano CRM vencido. Libera só o CRM, nunca
    // add-ons de outros produtos (email, radar...).
    if (memberProActive && !memberProBlocked) {
      paidProductSlugs.add("crm")
    }
    // Perdeu o Member PRO: na carência e depois dela (somente leitura) o CRM continua visível, que
    // é o que a concessão dava. Add-ons de outros produtos não voltam.
    if (memberProBlocked && (isGenericBillingGrace || isSuspendedReadOnly)) {
      paidProductSlugs.add("crm")
    }

    const featureById = new Map(features.map((f) => [f.id, f]))
    const allowedSlugs = new Set<string>()

    const resolveEffectiveFeature = (
      featureId: string,
      visited = new Set<string>()
    ): ActiveFeature | undefined => {
      const feature = featureById.get(featureId)
      if (!feature) return undefined

      if (!feature.inheritParentSettings || !feature.parentId) {
        return feature
      }

      if (visited.has(feature.id)) {
        return feature
      }
      visited.add(feature.id)

      const parent = featureById.get(feature.parentId)
      if (!parent) {
        return feature
      }

      return resolveEffectiveFeature(parent.id, visited) ?? feature
    }

    // Sobe a mesma cadeia de herança usada por resolveEffectiveFeature (respeitando
    // inheritParentSettings), em vez da cadeia crua de parentId — do contrário, uma
    // feature com inheritParentSettings = false herdaria o beta de um ancestral com
    // quem ela não tem mais nenhuma relação de configuração.
    const getEffectiveAncestorChain = (featureId: string): string[] => {
      const chain: string[] = []
      const visited = new Set<string>()
      let current = featureById.get(featureId)

      while (current?.inheritParentSettings && current.parentId) {
        if (visited.has(current.parentId)) break
        const parent = featureById.get(current.parentId)
        if (!parent) break
        chain.push(parent.id)
        visited.add(parent.id)
        current = parent
      }

      return chain
    }

    const isBetaEligibleForFeature = (featureId: string, effectiveFeatureId: string): boolean => {
      const candidateIds = new Set([
        featureId,
        effectiveFeatureId,
        ...getEffectiveAncestorChain(featureId),
      ])

      for (const candidateId of candidateIds) {
        if (betaEligibleFeatureIds.has(candidateId)) {
          return true
        }
      }

      return false
    }

    const waitlistFeatures: WaitlistFeatureSummary[] = []
    const waitlistSlugsSet = new Set<string>()
    const comingSoonSlugsSet = new Set<string>()
    for (const feature of features) {
      const effectiveFeature = resolveEffectiveFeature(feature.id) ?? feature
      if (effectiveFeature.waitlistEnabled === true) {
        waitlistSlugsSet.add(feature.slug)
        if (effectiveFeature.comingSoonEnabled === true) {
          comingSoonSlugsSet.add(feature.slug)
        }
        waitlistFeatures.push({
          slug: feature.slug,
          name: feature.name,
          description: feature.description ?? null,
        })
      }
    }
    const waitlistSlugs = Array.from(waitlistSlugsSet)

    const betaSlugs = features
      .filter((feature) => {
        const effectiveFeature = resolveEffectiveFeature(feature.id)
        if (effectiveFeature?.waitlistEnabled === true) return false
        const isBetaFeature = effectiveFeature?.betaEnabled === true
        if (!isBetaFeature) return false

        return isBetaEligibleForFeature(feature.id, effectiveFeature?.id ?? feature.id)
      })
      .map((feature) => feature.slug)

    const resolvedUserPrincipals = principalsForUser(safeUserRole)

    for (const feature of features) {
      if (waitlistSlugsSet.has(feature.slug)) {
        continue
      }

      if (memberProGraceOverride && feature.slug !== "crm") {
        continue
      }

      if (
        (feature.slug === "email" || feature.slug.startsWith("email-")) &&
        !safeUserRole.isMaster &&
        safeUserRole.role !== "manager"
      ) {
        continue
      }

      const effectiveFeature = resolveEffectiveFeature(feature.id) ?? feature
      const betaEnabled = effectiveFeature.betaEnabled === true
      const chargeDuringBeta = effectiveFeature.chargeDuringBeta === true
      const betaEligible = betaEnabled
        ? isBetaEligibleForFeature(feature.id, effectiveFeature.id)
        : false
      // Beta gratuito = elegível e sem cobrança durante beta (RA-04 / RA-05).
      const freeBeta = betaEnabled && betaEligible && !chargeDuringBeta
      let hasAccess = false

      if (betaEnabled && !betaEligible) {
        continue
      }

      if (effectiveFeature.accessMode === "PUBLIC") {
        hasAccess = evaluatePrincipalRules(
          effectiveFeature.accessRules,
          effectiveFeature.defaultAccessLevel,
          resolvedUserPrincipals
        )
      } else if (effectiveFeature.accessMode === "PAID" || effectiveFeature.accessMode === "ADDON") {
        const billingProductSlug = resolveBillingProductSlug(feature, featureById)
        const isExempt =
          exemptFeatureIds.has(feature.id) || exemptFeatureIds.has(effectiveFeature.id)
        const hasActiveTeamAddon =
          activeAddonSlugs.has(feature.slug) || activeAddonSlugs.has(effectiveFeature.slug)
        const hasSubscription =
          hasPermanentAccess ||
          isExempt ||
          hasActiveTeamAddon ||
          (billingProductSlug ? paidProductSlugs.has(billingProductSlug) : false)

        if (hasSubscription && effectiveFeature.accessRules.length > 0) {
          hasAccess = evaluatePrincipalRules(
            effectiveFeature.accessRules,
            effectiveFeature.defaultAccessLevel,
            resolvedUserPrincipals
          )
        } else {
          hasAccess = hasSubscription
        }
      }

      // Fallback de acesso só para beta gratuito — beta cobrado exige produto/assinatura.
      if (!hasAccess && freeBeta) {
        if (effectiveFeature.accessMode === "PUBLIC") {
          hasAccess = evaluatePrincipalRules(
            effectiveFeature.accessRules,
            effectiveFeature.defaultAccessLevel,
            resolvedUserPrincipals
          )
        } else if (effectiveFeature.accessMode === "PAID" || effectiveFeature.accessMode === "ADDON") {
          hasAccess = evaluatePrincipalRules(
            effectiveFeature.accessRules,
            effectiveFeature.defaultAccessLevel,
            resolvedUserPrincipals
          )
        }
      }

      const temporaryGraceProductSlug = hasTemporaryBillingGrace
        ? resolveBillingProductSlug(feature, featureById)
        : null
      if (
        hasAccess &&
        (!temporaryBillingGraceIsOnlyAccess ||
          (temporaryGraceProductSlug !== null && paidProductSlugs.has(temporaryGraceProductSlug)) ||
          freeBeta)
      ) {
        allowedSlugs.add(feature.slug)
      }
    }

    const betaLabelSlugs = features
      .filter((feature) => {
        const effectiveFeature = resolveEffectiveFeature(feature.id)
        if (effectiveFeature?.waitlistEnabled === true) return false
        const isBetaFeature = effectiveFeature?.betaEnabled === true
        return isBetaFeature && allowedSlugs.has(feature.slug)
      })
      .map((feature) => feature.slug)

    return {
      slugs: Array.from(allowedSlugs),
      betaSlugs,
      betaLabelSlugs,
      waitlistSlugs,
      waitlistFeatures,
      comingSoonSlugs: Array.from(comingSoonSlugsSet),
      userRole: safeUserRole,
      mode: accessMode,
    }
  }

  /**
   * D8 (EMAIL_SPEC) + RA-04/RA-05: isenção de créditos só para beta gratuito.
   * Usa `betaLabelSlugs` (betaEnabled com herança ∧ hasAccess) e exige
   * `chargeDuringBeta=false` na feature efetiva de e-mail.
   */
  async resolveEmailBetaAccess(ctx: EmailBetaAccessContext): Promise<boolean> {
    const access = await this.resolveAllowedSlugs({
      profileId: ctx.profileId,
      managerId: ctx.managerId,
      activeTeamId: ctx.teamId,
    })

    const emailBetaSlugs = [FEATURE_SLUGS.EMAIL_CAMPAIGNS, FEATURE_SLUGS.EMAIL].filter((slug) =>
      access.betaLabelSlugs.includes(slug)
    )
    if (emailBetaSlugs.length === 0) {
      return false
    }

    const features = await this.repository.listActiveFeatures()
    const featureById = new Map(features.map((feature) => [feature.id, feature]))
    const featureBySlug = new Map(features.map((feature) => [feature.slug, feature]))

    const resolveEffectiveFeature = (
      featureId: string,
      visited = new Set<string>()
    ): ActiveFeatureRecord | undefined => {
      const feature = featureById.get(featureId)
      if (!feature) return undefined
      if (!feature.inheritParentSettings || !feature.parentId) return feature
      if (visited.has(feature.id)) return feature
      visited.add(feature.id)
      const parent = featureById.get(feature.parentId)
      if (!parent) return feature
      return resolveEffectiveFeature(parent.id, visited) ?? feature
    }

    for (const slug of emailBetaSlugs) {
      const feature = featureBySlug.get(slug)
      if (!feature) continue
      const effective = resolveEffectiveFeature(feature.id) ?? feature
      if (effective.betaEnabled === true && effective.chargeDuringBeta !== true) {
        return true
      }
    }

    return false
  }

  async resolveRadarBetaAccess(ctx: EmailBetaAccessContext): Promise<boolean> {
    const access = await this.resolveAllowedSlugs({
      profileId: ctx.profileId,
      managerId: ctx.managerId,
      activeTeamId: ctx.teamId,
    })

    return access.betaLabelSlugs.includes(FEATURE_SLUGS.RADAR)
  }
}

export const featureAccessService = new FeatureAccessService(new FeatureAccessRepository())
