import { leadDeletionRepository } from "@/app/api/infra/data/repositories/leadDeletion/LeadDeletionRepository"
import { leadRepository } from "@/app/api/infra/data/repositories/lead/LeadRepository"
import { leadScheduleRepository } from "@/app/api/infra/data/repositories/leadSchedule/LeadScheduleRepository"
import { GetDeletedLeadCardUseCase } from "./GetDeletedLeadCardUseCase"
import { ListDeletedLeadAuditUseCase } from "./ListDeletedLeadAuditUseCase"
import { ListDeletedLeadsUseCase } from "./ListDeletedLeadsUseCase"
import { PurgeDeletedLeadUseCase } from "./PurgeDeletedLeadUseCase"
import { RestoreDeletedLeadsBatchUseCase, RestoreDeletedLeadUseCase } from "./RestoreDeletedLeadUseCase"
import { runLeadPurgeFollowUp } from "./leadPurgeFollowUp"

/** Montagem única com as dependências reais. As rotas usam estas instâncias. */
const restoreDeletedLead = new RestoreDeletedLeadUseCase({
  repository: leadDeletionRepository,
  leads: {
    findLeadSummary: async (leadId) => {
      const lead = await leadRepository.findById(leadId)
      return lead ? { teamId: lead.teamId, leadCode: lead.leadCode, name: lead.name } : null
    },
  },
  googleMeetings: {
    leadHasGoogleMeeting: async (leadId) => {
      const schedule = await leadScheduleRepository.findLatestByLeadId(leadId)
      return Boolean(schedule?.googleEventId)
    },
  },
})

export const listDeletedLeadsUseCase = new ListDeletedLeadsUseCase({ repository: leadDeletionRepository })

export const listDeletedLeadAuditUseCase = new ListDeletedLeadAuditUseCase({ repository: leadDeletionRepository })

export const getDeletedLeadCardUseCase = new GetDeletedLeadCardUseCase({ repository: leadDeletionRepository })

export const restoreDeletedLeadUseCase = restoreDeletedLead

export const restoreDeletedLeadsBatchUseCase = new RestoreDeletedLeadsBatchUseCase(restoreDeletedLead)

export const purgeDeletedLeadUseCase = new PurgeDeletedLeadUseCase({
  repository: leadDeletionRepository,
  followUp: runLeadPurgeFollowUp,
})
