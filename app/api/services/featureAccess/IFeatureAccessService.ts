import type {
  EmailBetaAccessContext,
  UserRoleInfo,
} from "@/app/api/infra/data/repositories/featureAccess/IFeatureAccessRepository"

/**
 * Contexto já resolvido pelo getTeamAccess. Quando presente, o serviço
 * não refaz profile.findUnique + teamMember.findUnique.
 */
export interface FeatureAccessTeamContext {
  isMaster: boolean
  role: string
  functions: string[]
  canManageAccountTeams: boolean
  canCreateAccountUsers: boolean
}

export interface ResolveFeatureAccessInput {
  profileId: string
  managerId: string
  activeTeamId?: string | null
  teamContext?: FeatureAccessTeamContext | null
}

export interface WaitlistFeatureSummary {
  slug: string
  name: string
  description: string | null
}

export interface FeatureAccessResult {
  slugs: string[]
  betaSlugs: string[]
  betaLabelSlugs: string[]
  waitlistSlugs?: string[]
  waitlistFeatures?: WaitlistFeatureSummary[]
  comingSoonSlugs?: string[]
  userRole: UserRoleInfo
  /** Ausente/"full" = acesso normal. "read_only" = carência expirada; API recusa mutações. */
  mode?: "full" | "read_only"
}

export interface IFeatureAccessService {
  resolveAllowedSlugs(data: ResolveFeatureAccessInput): Promise<FeatureAccessResult>
  hasTeamFeatureAccess(data: { teamId: string; featureSlug: string }): Promise<boolean>
  hasTeamBetaFeatureAccess?(data: { teamId: string; featureSlug: string }): Promise<boolean>
  /**
   * D8: isenção de créditos só quando a feature de e-mail está em beta
   * E o usuário/conta tem entitlement (EMAIL_CAMPAIGNS ou EMAIL).
   */
  resolveEmailBetaAccess(ctx: EmailBetaAccessContext): Promise<boolean>
  /**
   * D12 (beta-addons SPEC): gate inicial de disparo de e-mail = Grupo Beta de Radar.
   * Respeita ALL_TEAMS vs SPECIFIC_TEAMS via activeTeamId (Tickets 1/1b).
   */
  resolveRadarBetaAccess(ctx: EmailBetaAccessContext): Promise<boolean>
}
