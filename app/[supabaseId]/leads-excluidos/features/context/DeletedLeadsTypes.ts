import type { DeletedLeadAuditEntry } from "@/components/deleted-leads/deletedLeadTypes"

export type { DeletedLeadsPage, RestoreLeadOutcome } from "@/components/deleted-leads/deletedLeadTypes"

export type DeletedLeadsAudit = {
  items: DeletedLeadAuditEntry[]
}
