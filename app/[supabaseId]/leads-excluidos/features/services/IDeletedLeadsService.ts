import type { DeletedLeadAuditEntry } from "@/components/deleted-leads/deletedLeadTypes"
import type { DeletedLeadsFilters } from "@/components/deleted-leads/deletedLeadUrlFilters"
import type { DeletedLeadsPage, RestoreLeadOutcome } from "../context/DeletedLeadsTypes"

export interface IDeletedLeadsService {
  list(supabaseId: string, teamId: string, filters: DeletedLeadsFilters): Promise<DeletedLeadsPage>
  listAudit(supabaseId: string, teamId: string, leadId: string): Promise<DeletedLeadAuditEntry[]>
  restore(supabaseId: string, teamId: string, leadId: string): Promise<RestoreLeadOutcome>
  purge(supabaseId: string, teamId: string, leadId: string, confirmLeadCode: string): Promise<void>
}
