import type { Profile } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import { setLeadAuditContext } from "@/lib/leads/lead-audit-context"
import { profileHasLeadReferencesTx, softDeleteProfileTx } from "./softDeleteCascade"

/**
 * Remove o registro de um perfil sem autor autenticado (rollback de cadastro, operador desligado pelo
 * sistema). Perfil sem lead continua sendo apagado fisicamente; com lead, o delete físico é recusado
 * pelo banco e a remoção vira exclusão lógica.
 */
export async function removeProfileRecord(profileId: string): Promise<Profile> {
  return prisma.$transaction(async (tx) => {
    if (await profileHasLeadReferencesTx(tx, profileId)) {
      await setLeadAuditContext(tx, { actorProfileId: null, source: "app" })
      await softDeleteProfileTx(tx, { profileId, actorProfileId: null, now: new Date() })
      return tx.profile.findUniqueOrThrow({ where: { id: profileId } })
    }
    return tx.profile.delete({ where: { id: profileId } })
  })
}
