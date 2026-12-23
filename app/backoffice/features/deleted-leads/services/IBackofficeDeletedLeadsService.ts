import type { BatchRestoreItem, BatchRestoreResult } from "@/components/deleted-leads/deletedLeadBatch"
import type { DeletedLeadsFilters } from "@/components/deleted-leads/deletedLeadUrlFilters"
import type { DeletedLeadAuditEntry, DeletedLeadItem, DeletedLeadsPage, RestoreLeadOutcome } from "@/components/deleted-leads/deletedLeadTypes"
import type { DeletedLeadCard } from "@/lib/leads/deleted-lead-card"
import type { BackofficeDeletedLeadsScope } from "../context/BackofficeDeletedLeadsTypes"

export interface IBackofficeDeletedLeadsService {
  list(scope: BackofficeDeletedLeadsScope, filters: DeletedLeadsFilters): Promise<DeletedLeadsPage>
  listAudit(leadId: string): Promise<DeletedLeadAuditEntry[]>
  getCard(leadId: string): Promise<DeletedLeadCard>
  restore(item: DeletedLeadItem): Promise<RestoreLeadOutcome>
  /** Até 100 leads. Cada lead tem o seu resultado: uma falha não aborta os demais. */
  restoreBatch(items: BatchRestoreItem[]): Promise<BatchRestoreResult[]>
  restoreTeam(teamId: string): Promise<void>
}
