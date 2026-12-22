import { accountDeletionRepository } from "@/app/api/infra/data/repositories/accountDeletion/AccountDeletionRepository"
import { AsaasSubscriptionService } from "@/app/api/services/AsaasSubscription/AsaasSubscriptionService"
import { SupabaseStorageService, STORAGE_BUCKETS } from "@/lib/supabase/storage"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { createSupabaseAdmin } from "@/lib/supabase/server"
import {
  AccountDeletionUseCase,
  type IAccountAuthUsers,
  type IAccountPasswordChecker,
  type IAccountProfilePhotos,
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

/** As fotos ficam na pasta da conta (`<supabaseId>/arquivo`), então a listagem cobre também as antigas. */
const supabaseProfilePhotos: IAccountProfilePhotos = {
  async removeAll(supabaseId) {
    const listed = await SupabaseStorageService.listFiles(supabaseId, STORAGE_BUCKETS.PROFILE_ICONS)
    if (!listed.success) throw new Error(listed.error ?? "Falha ao listar fotos de perfil")

    for (const file of listed.files ?? []) {
      const removed = await SupabaseStorageService.deleteFile(
        `${supabaseId}/${file.name}`,
        STORAGE_BUCKETS.PROFILE_ICONS,
      )
      if (!removed.success) throw new Error(removed.error ?? "Falha ao apagar foto de perfil")
    }
  },
}

export const accountDeletionUseCase = new AccountDeletionUseCase(
  accountDeletionRepository,
  supabasePasswordChecker,
  asaasSubscriptionCanceller,
  supabaseAuthUsers,
  supabaseProfilePhotos,
)
