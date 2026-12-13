import { LegacyRecurrenceCutoverRepository } from "@/app/api/infra/data/repositories/legacyRecurrence/LegacyRecurrenceCutoverRepository"
import { LEGACY_RECURRENCE_PROVIDER } from "@/app/api/infra/providers/legacyRecurrenceRegistry"

/**
 * Registro único do repasse da recorrência antiga: cron, corte na regularização, webhook e sync.
 * A invalidação do cache de acesso é carregada só quando o cron repassa uma conta, para quem só lê
 * o registro (webhook, regularização) não depender do módulo restrito ao servidor.
 */
export const legacyRecurrenceCutoverRepository = new LegacyRecurrenceCutoverRepository(
  LEGACY_RECURRENCE_PROVIDER,
  (profileId) => {
    void import("@/lib/cache/invalidation")
      .then(({ invalidateAccountAccessStatusCache }) => invalidateAccountAccessStatusCache({ accountMasterId: profileId }))
      .catch((error) => console.error("[LegacyRecurrenceCutover] falha ao invalidar o cache de acesso", { profileId, error }))
  },
)
