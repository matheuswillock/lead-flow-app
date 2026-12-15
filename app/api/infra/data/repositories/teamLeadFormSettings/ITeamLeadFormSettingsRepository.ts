export interface ITeamLeadFormSettingsRepository {
  /** Null quando o time não existe ou foi excluído. */
  findQuoteEnabled(teamId: string): Promise<boolean | null>;
  updateQuoteEnabled(input: { teamId: string; enabled: boolean }): Promise<boolean | null>;
}
