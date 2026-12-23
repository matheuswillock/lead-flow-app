import type { DeletedLeadAuditEntry } from "@/components/deleted-leads/deletedLeadTypes"
import type { DeletedLeadsFilters } from "@/components/deleted-leads/deletedLeadUrlFilters"
import type { DeletedLeadCard } from "@/lib/leads/deleted-lead-card"
import type { DeletedLeadsPage, RestoreLeadOutcome } from "../context/DeletedLeadsTypes"

export interface IDeletedLeadsService {
  list(supabaseId: string, teamId: string, filters: DeletedLeadsFilters): Promise<DeletedLeadsPage>
  listAudit(supabaseId: string, teamId: string, leadId: string): Promise<DeletedLeadAuditEntry[]>
  getCard(supabaseId: string, teamId: string, leadId: string): Promise<DeletedLeadCard>
  restore(supabaseId: string, teamId: string, leadId: string): Promise<RestoreLeadOutcome>
  purge(supabaseId: string, teamId: string, leadId: string, confirmLeadCode: string): Promise<void>
}
