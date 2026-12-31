import type { Prisma } from "@prisma/client";
import { setLeadAuditContext } from "../../lib/leads/lead-audit-context";

export const FAKE_EMAIL_CLEANUP_SCRIPT_NAME = "cleanup-fake-email-attribution-leads";

export type FakeEmailLeadRef = { id: string; leadCode: string };

export type FakeEmailCleanupDeps = {
  /** Abre uma transação do cliente Prisma. Injetado para o teste não precisar de banco. */
  transaction: <T>(run: (tx: Prisma.TransactionClient) => Promise<T>) => Promise<T>;
  now?: () => Date;
  onDeleted?: (lead: FakeEmailLeadRef) => void;
};

/**
 * Move os leads fantasma para a lixeira (exclusão lógica). Não há autor autenticado: a auditoria grava
 * source "script" e actorProfileId nulo. Cada lead vai em sua transação, com o autor definido antes da escrita.
 * Nunca faz delete físico: o banco recusa, e o lead pode ser restaurado pela lixeira.
 */
export async function softDeleteFakeEmailLeads(
  leads: FakeEmailLeadRef[],
  deps: FakeEmailCleanupDeps,
): Promise<number> {
  const now = deps.now ?? (() => new Date());
  let moved = 0;

  for (const lead of leads) {
    const count = await deps.transaction(async (tx) => {
      await setLeadAuditContext(tx, {
        actorProfileId: null,
        source: "script",
        metadata: { script: FAKE_EMAIL_CLEANUP_SCRIPT_NAME, leadCode: lead.leadCode },
      });
      const result = await tx.lead.updateMany({
        where: { id: lead.id, deletedAt: null },
        data: { deletedAt: now(), deletedByProfileId: null },
      });
      return result.count;
    });

    if (count > 0) {
      moved += count;
      deps.onDeleted?.(lead);
    }
  }

  return moved;
}
