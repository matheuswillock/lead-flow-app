import { leadDeletionRepository } from "@/app/api/infra/data/repositories/leadDeletion/LeadDeletionRepository"
import { leadFilePurgeService } from "@/app/api/services/leads/LeadFilePurgeService"
import { PurgeDeletedLeadsUseCase } from "./PurgeDeletedLeadsUseCase"

export const purgeDeletedLeadsUseCase = new PurgeDeletedLeadsUseCase(leadDeletionRepository, leadFilePurgeService)
