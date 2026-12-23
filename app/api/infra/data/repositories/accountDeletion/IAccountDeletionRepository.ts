export type AccountForDeletion = {
  profileId: string
  email: string
  isMaster: boolean
  /** Assinaturas do próprio perfil e, para master, dos operadores vinculados. Sem tratamento aqui. */
  subscriptionAsaasIds: (string | null)[]
  /** Contas de login a remover: a do próprio perfil e, para master, a dos operadores ativos. */
  authUserIds: string[]
}

export type SoftDeleteAccountOptions = {
  /** Roda dentro da transação, depois das escritas e antes do commit. Se lançar, nada é gravado. */
  beforeCommit?: () => Promise<void>
}

export interface IAccountDeletionRepository {
  findAccountForDeletion(supabaseId: string): Promise<AccountForDeletion | null>
  softDeleteAccount(
    input: { profileId: string; actorProfileId: string },
    options?: SoftDeleteAccountOptions,
  ): Promise<void>
}
