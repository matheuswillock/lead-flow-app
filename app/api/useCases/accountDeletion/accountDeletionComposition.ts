import { accountDeletionRepository } from "@/app/api/infra/data/repositories/accountDeletion/AccountDeletionRepository"
import { AsaasSubscriptionService } from "@/app/api/services/AsaasSubscription/AsaasSubscriptionService"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { createSupabaseAdmin } from "@/lib/supabase/server"
import {
  AccountDeletionUseCase,
  type IAccountAuthUsers,
  type IAccountPasswordChecker,
  type IAccountSubscriptionCanceller,
} from "./AccountDeletionUseCase"

/** Clientes criados a cada chamada: a configuração do Supabase é lida só quando a exclusão roda. */
const supabasePasswordChecker: IAccountPasswordChecker = {
  async check(email, password) {
    const supabase = createSupabaseAdmin()
    if (!supabase) return "unavailable"
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return error ? "invalid" : "valid"
  },
}

const asaasSubscriptionCanceller: IAccountSubscriptionCanceller = {
  async cancel(subscriptionId) {
    try {
      await AsaasSubscriptionService.cancelSubscription(subscriptionId)
    } catch (error) {
      rethrowIfPrerenderInterrupted(error)
      throw error
    }
  },
}

const supabaseAuthUsers: IAccountAuthUsers = {
  async remove(supabaseId) {
    const supabase = createSupabaseAdmin()
    if (!supabase) throw new Error("Erro de configuração do servidor")
    const { error } = await supabase.auth.admin.deleteUser(supabaseId)
    if (!error) return
    // Conta já removida em uma tentativa anterior: a exclusão continua idempotente.
    const status = (error as { status?: number }).status
    if (status === 404 || /not.?found/i.test(error.message)) return
    throw error
  },
}

export const accountDeletionUseCase = new AccountDeletionUseCase(
  accountDeletionRepository,
  supabasePasswordChecker,
  asaasSubscriptionCanceller,
  supabaseAuthUsers,
)
