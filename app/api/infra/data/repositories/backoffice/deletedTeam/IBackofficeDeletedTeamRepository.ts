export type DeletedTeamForRestore = {
  id: string
  name: string
  masterId: string
  isDefault: boolean
  /** Verdadeiro quando o master também foi excluído: o time não volta sem a conta. */
  masterDeleted: boolean
}

export interface IBackofficeDeletedTeamRepository {
  /** Time excluído logicamente, ou null se não existe ou não está excluído. */
  findDeletedTeam(teamId: string): Promise<DeletedTeamForRestore | null>
  /**
   * Limpa a exclusão do time, recoloca o master como gerente e audita o operador do login.
   * Devolve false se o time já não estiver excluído (corrida com outra restauração).
   */
  restoreTeam(input: { teamId: string; masterId: string; actorProfileId: string }): Promise<boolean>
}
