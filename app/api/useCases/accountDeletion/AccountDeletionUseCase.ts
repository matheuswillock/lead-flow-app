import type {
  AccountForDeletion,
  IAccountDeletionRepository,
} from "@/app/api/infra/data/repositories/accountDeletion/IAccountDeletionRepository"
import { Output } from "@/lib/output"

export type AccountDeletionFailure =
  | "invalid_request"
  | "missing_password"
  | "not_found"
  | "invalid_password"
  | "server_config"
  | "subscription_cancel_failed"
  | "auth_removal_failed"
  | "persistence_failed"

export type PasswordCheckResult = "valid" | "invalid" | "unavailable"

export interface IAccountPasswordChecker {
  check(email: string, password: string): Promise<PasswordCheckResult>
}

export interface IAccountSubscriptionCanceller {
  cancel(subscriptionId: string): Promise<void>
}

export interface IAccountAuthUsers {
  /** Remove a conta de login. Conta já inexistente conta como removida. Lança erro se a remoção falhar. */
  remove(supabaseId: string): Promise<void>
}

export interface IAccountProfilePhotos {
  /** Apaga todas as fotos de perfil da conta, inclusive as antigas. Lança erro se alguma ficar. */
  removeAll(supabaseId: string): Promise<void>
}

/** Falha ao remover a conta de login: a transação é desfeita e nada do banco muda. */
export class AccountAuthRemovalError extends Error {
  constructor(
    readonly supabaseId: string,
    readonly cause: unknown,
  ) {
    super(`Falha ao remover conta de login ${supabaseId}`)
    this.name = "AccountAuthRemovalError"
  }
}

const FAILURE_MESSAGES: Record<AccountDeletionFailure, string> = {
  invalid_request: "Supabase ID is required",
  missing_password: "Senha é obrigatória para confirmar a exclusão",
  not_found: "Usuário não encontrado",
  invalid_password: "Senha incorreta",
  server_config: "Erro de configuração do servidor",
  subscription_cancel_failed: "Não foi possível desativar sua assinatura agora. Tente novamente em alguns instantes.",
  auth_removal_failed: "Não foi possível excluir sua conta agora. Tente novamente em alguns instantes.",
  persistence_failed: "Erro ao deletar dados da conta",
}

/**
 * Exclusão da própria conta. Ordem:
 * 1. senha validada no Supabase Auth;
 * 2. assinaturas canceladas no Asaas (idempotente: repetir a exclusão após uma falha é seguro);
 * 3. transação no banco: leads vão para a lixeira e os perfis viram tombstone; dentro dela, as contas
 *    de login são removidas ANTES do commit. Se a remoção do login falhar, a transação é desfeita.
 *    O login de quem pediu sai por último: sem ele, a pessoa não conseguiria repetir a exclusão;
 * 4. depois do commit, as fotos de perfil saem do Storage. Falha aqui só é registrada: a conta já foi excluída.
 */
export class AccountDeletionUseCase {
  constructor(
    private readonly accounts: IAccountDeletionRepository,
    private readonly passwords: IAccountPasswordChecker,
    private readonly subscriptions: IAccountSubscriptionCanceller,
    private readonly authUsers: IAccountAuthUsers,
    private readonly photos: IAccountProfilePhotos,
  ) {}

  async deleteAccount(input: { supabaseId: string; password?: string | null }): Promise<Output> {
    if (!input.supabaseId) return this.failure("invalid_request")
    if (!input.password) return this.failure("missing_password")

    const account = await this.accounts.findAccountForDeletion(input.supabaseId)
    if (!account) return this.failure("not_found")

    const passwordCheck = await this.passwords.check(account.email, input.password)
    if (passwordCheck === "unavailable") return this.failure("server_config")
    if (passwordCheck === "invalid") {
      console.error("❌ [DELETE Profile] Senha incorreta")
      return this.failure("invalid_password")
    }

    const cancelled = await this.cancelSubscriptions(account)
    if (!cancelled) return this.failure("subscription_cancel_failed")

    try {
      await this.accounts.softDeleteAccount(
        { profileId: account.profileId, actorProfileId: account.profileId },
        { beforeCommit: () => this.removeAuthUsers(requesterLast(account.authUserIds, input.supabaseId)) },
      )
    } catch (error) {
      if (error instanceof AccountAuthRemovalError) {
        console.error("❌ [DELETE Profile] Login não removido; exclusão desfeita", {
          profileId: account.profileId,
          supabaseId: error.supabaseId,
        })
        return this.failure("auth_removal_failed")
      }
      console.error("❌ [DELETE Profile] Erro durante a exclusão", { profileId: account.profileId, error })
      return this.failure("persistence_failed")
    }

    await this.removePhotos(account.authUserIds)
    console.info("✅ [DELETE Profile] Conta excluída", { profileId: account.profileId })
    return new Output(true, ["Conta deletada com sucesso"], [], { deleted: true })
  }

  /** Assinaturas de marcadores de adesão não são IDs do Asaas e são ignoradas. */
  private async cancelSubscriptions(account: AccountForDeletion): Promise<boolean> {
    const ids = new Set<string>()
    for (const raw of account.subscriptionAsaasIds) {
      const id = raw?.trim()
      if (id && !id.startsWith("backoffice-adhesion-")) ids.add(id)
    }

    for (const subscriptionId of ids) {
      try {
        await this.subscriptions.cancel(subscriptionId)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (isIdempotentAsaasCancelError(message)) continue
        console.error("❌ [DELETE Profile] Falha ao cancelar assinatura no Asaas", {
          profileId: account.profileId,
          subscriptionId,
          errorMessage: message,
        })
        return false
      }
    }
    return true
  }

  private async removeAuthUsers(supabaseIds: string[]): Promise<void> {
    for (const supabaseId of supabaseIds) {
      try {
        await this.authUsers.remove(supabaseId)
      } catch (error) {
        throw new AccountAuthRemovalError(supabaseId, error)
      }
    }
  }

  private async removePhotos(supabaseIds: string[]): Promise<void> {
    for (const supabaseId of supabaseIds) {
      try {
        await this.photos.removeAll(supabaseId)
      } catch (error) {
        console.error("❌ [DELETE Profile] Foto de perfil não removida do Storage", {
          supabaseId,
          errorMessage: error instanceof Error ? error.message : String(error),
        })
      }
    }
  }

  private failure(code: AccountDeletionFailure): Output {
    return new Output(false, [], [FAILURE_MESSAGES[code]], { code })
  }
}

function requesterLast(authUserIds: string[], requesterId: string): string[] {
  const others = authUserIds.filter((id) => id !== requesterId)
  return authUserIds.includes(requesterId) ? [...others, requesterId] : others
}

export function isIdempotentAsaasCancelError(errorMessage: string): boolean {
  const normalized = errorMessage
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()

  const idempotentPatterns = [
    "not found",
    "nao encontrado",
    "nao encontrada",
    "already canceled",
    "already cancelled",
    "already deleted",
    "ja cancelada",
    "ja cancelado",
    "cancelada anteriormente",
    "inexistente",
    "erro na api asaas: 404",
  ]

  return idempotentPatterns.some((pattern) => normalized.includes(pattern))
}
