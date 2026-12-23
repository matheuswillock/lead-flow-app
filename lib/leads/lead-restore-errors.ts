/** Lead de time excluído não volta para um time excluído: a restauração pede que o time seja restaurado antes. */
export class LeadRestoreTeamDeletedError extends Error {
  constructor() {
    super("O time deste lead foi excluído. Restaure o time antes de restaurar o lead.")
    this.name = "LeadRestoreTeamDeletedError"
  }
}
