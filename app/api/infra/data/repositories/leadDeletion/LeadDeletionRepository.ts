import type {
  DeletedLeadListQuery,
  DeletedLeadListResult,
  ILeadDeletionRepository,
  LeadAuditTrailItem,
  PurgeExpiredInput,
  PurgeExpiredResult,
  PurgeNowInput,
  PurgeNowResult,
  RestoreInput,
  RestoreResult,
  SoftDeleteInput,
  SoftDeleteResult,
} from "./ILeadDeletionRepository"
import { getLeadAuditTrail } from "./leadDeletionAuditTrail"
import { listDeletedLeads } from "./leadDeletionList"
import { readDeletionPausedUntil } from "./leadDeletionPauseStatus"
import { purgeExpiredLeads, purgeLeadNow } from "./leadDeletionPurge"
import { restoreDeletedLead } from "./leadDeletionRestore"
import { softDeleteLead } from "./leadDeletionSoftDelete"

export class LeadDeletionRepository implements ILeadDeletionRepository {
  softDelete(input: SoftDeleteInput): Promise<SoftDeleteResult> {
    return softDeleteLead(input)
  }

  purgeNow(input: PurgeNowInput): Promise<PurgeNowResult> {
    return purgeLeadNow(input)
  }

  restore(input: RestoreInput): Promise<RestoreResult> {
    return restoreDeletedLead(input)
  }

  purgeExpired(input: PurgeExpiredInput): Promise<PurgeExpiredResult> {
    return purgeExpiredLeads(input)
  }

  list(input: DeletedLeadListQuery): Promise<DeletedLeadListResult> {
    return listDeletedLeads(input)
  }

  getDeletionPausedUntil(input: { teamId: string; now: Date }): Promise<Date | null> {
    return readDeletionPausedUntil(input)
  }

  getAuditTrail(input: { leadId: string; teamId: string | null }): Promise<LeadAuditTrailItem[]> {
    return getLeadAuditTrail(input)
  }
}

export const leadDeletionRepository = new LeadDeletionRepository()
