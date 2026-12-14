import { Output } from "@/lib/output";
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs";
import type { ITeamLeadFormSettingsRepository } from "@/app/api/infra/data/repositories/teamLeadFormSettings/ITeamLeadFormSettingsRepository";
import { teamLeadFormSettingsRepository } from "@/app/api/infra/data/repositories/teamLeadFormSettings/TeamLeadFormSettingsRepository";
import { featureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService";

export type TeamFeatureChecker = {
  hasTeamFeatureAccess(data: { teamId: string; featureSlug: string }): Promise<boolean>;
};

export type TeamLeadFormSettings = {
  /** Cotação ligada no formulário E simulador disponível para o time. */
  quoteEnabled: boolean;
  /** O time tem a feature do simulador; sem ela o toggle não aparece. */
  simulatorAvailable: boolean;
};

export const LEAD_FORM_SETTINGS_MESSAGES = {
  TEAM_NOT_FOUND: "Time não encontrado.",
  SIMULATOR_UNAVAILABLE: "O simulador de planos não está disponível para este time.",
  LOAD_FAILED: "Erro ao carregar a configuração do formulário.",
  UPDATE_FAILED: "Erro ao atualizar a configuração do formulário.",
} as const;

export class TeamLeadFormSettingsUseCase {
  constructor(
    private readonly repository: ITeamLeadFormSettingsRepository = teamLeadFormSettingsRepository,
    private readonly features: TeamFeatureChecker = featureAccessService,
  ) {}

  /** Estado efetivo usado também pelo bootstrap público. */
  async resolve(teamId: string): Promise<TeamLeadFormSettings | null> {
    const [enabled, simulatorAvailable] = await Promise.all([
      this.repository.findQuoteEnabled(teamId),
      this.features.hasTeamFeatureAccess({ teamId, featureSlug: FEATURE_SLUGS.CRM_SIMULATOR }),
    ]);
    if (enabled === null) return null;
    return { quoteEnabled: enabled && simulatorAvailable, simulatorAvailable };
  }

  async get(teamId: string): Promise<Output> {
    try {
      const settings = await this.resolve(teamId);
      if (!settings) return new Output(false, [], [LEAD_FORM_SETTINGS_MESSAGES.TEAM_NOT_FOUND], null);
      return new Output(true, [], [], settings);
    } catch (error) {
      console.error("[TeamLeadFormSettingsUseCase][get] Erro ao carregar configuração:", error);
      return new Output(false, [], [LEAD_FORM_SETTINGS_MESSAGES.LOAD_FAILED], null);
    }
  }

  async updateQuoteEnabled(input: { teamId: string; enabled: boolean }): Promise<Output> {
    try {
      const simulatorAvailable = await this.features.hasTeamFeatureAccess({
        teamId: input.teamId,
        featureSlug: FEATURE_SLUGS.CRM_SIMULATOR,
      });
      if (input.enabled && !simulatorAvailable) {
        return new Output(false, [], [LEAD_FORM_SETTINGS_MESSAGES.SIMULATOR_UNAVAILABLE], null);
      }

      const enabled = await this.repository.updateQuoteEnabled(input);
      if (enabled === null) return new Output(false, [], [LEAD_FORM_SETTINGS_MESSAGES.TEAM_NOT_FOUND], null);

      const message = enabled ? "Cotação ligada no formulário." : "Cotação desligada no formulário.";
      return new Output(true, [message], [], { quoteEnabled: enabled, simulatorAvailable } satisfies TeamLeadFormSettings);
    } catch (error) {
      console.error("[TeamLeadFormSettingsUseCase][updateQuoteEnabled] Erro ao atualizar configuração:", error);
      return new Output(false, [], [LEAD_FORM_SETTINGS_MESSAGES.UPDATE_FAILED], null);
    }
  }
}

export const teamLeadFormSettingsUseCase = new TeamLeadFormSettingsUseCase();
