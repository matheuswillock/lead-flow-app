import { leadFilePurgeService } from "@/app/api/services/leads/LeadFilePurgeService"
import type { PurgeFollowUpInput } from "./PurgeDeletedLeadUseCase"

/** Depois da purga: remove os arquivos pendentes do lead. Nunca lança erro. */
export async function runLeadPurgeFollowUp(input: PurgeFollowUpInput): Promise<void> {
  await leadFilePurgeService.removePending({ leadId: input.leadId })
}
