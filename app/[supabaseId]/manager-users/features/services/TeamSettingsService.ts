import { jsonRequest } from "@/lib/http/request-output"
import type { LeadCustomFieldDefinitionDTO } from "@/lib/leadCustomFields/types"
import type { StatusRules, StatusRulesPayload } from "../utils/teamStatusRules"
import type { DirectorySession } from "./ITeamDirectoryService"
import type {
  CustomFieldInput,
  ExternalInviteInput,
  ExternalPerson,
  ITeamSettingsService,
  TeamMembersDetail,
  TeamPatchInput,
} from "./ITeamSettingsService"
import { send } from "./directoryRequest"

function sendToTeam<T>(session: DirectorySession, path = "", init?: RequestInit) {
  return send<T>(session, `/teams/${encodeURIComponent(session.teamId)}${path}`, init)
}

class TeamSettingsService implements ITeamSettingsService {
  getMembers(session: DirectorySession) {
    return sendToTeam<TeamMembersDetail>(session, "/members")
  }

  addMember(session: DirectorySession, profileId: string) {
    return sendToTeam<unknown>(session, "/members", jsonRequest("POST", { profileId }))
  }

  removeMember(session: DirectorySession, profileId: string) {
    return sendToTeam<unknown>(session, "/members", jsonRequest("DELETE", { profileId }))
  }

  findExternalPerson(session: DirectorySession, email: string) {
    return sendToTeam<ExternalPerson>(session, `/members/external/lookup?email=${encodeURIComponent(email)}`)
  }

  inviteExternal(session: DirectorySession, input: ExternalInviteInput) {
    return sendToTeam<{ requiresPayment?: boolean; checkoutUrl?: string } | null>(
      session,
      "/members/external",
      jsonRequest("POST", input)
    )
  }

  patchTeam(session: DirectorySession, input: TeamPatchInput) {
    return sendToTeam<unknown>(session, "", jsonRequest("PATCH", input))
  }

  deleteTeam(session: DirectorySession, input: { password: string; exportData: boolean }) {
    return sendToTeam<unknown>(session, "", jsonRequest("DELETE", input))
  }

  transferTeam(session: DirectorySession, input: { newMasterId: string; password: string }) {
    return sendToTeam<unknown>(session, "/transfer", jsonRequest("POST", input))
  }

  getStatusRules(session: DirectorySession) {
    return sendToTeam<Partial<StatusRules>>(session, "/status-rules")
  }

  saveStatusRules(session: DirectorySession, rules: StatusRulesPayload) {
    return sendToTeam<unknown>(session, "/status-rules", jsonRequest("PUT", rules))
  }

  getCustomFields(session: DirectorySession) {
    return sendToTeam<LeadCustomFieldDefinitionDTO[]>(session, "/lead-custom-fields?includeInactive=true")
  }

  createCustomField(session: DirectorySession, input: CustomFieldInput) {
    return sendToTeam<unknown>(session, "/lead-custom-fields", jsonRequest("POST", input))
  }

  updateCustomField(session: DirectorySession, fieldId: string, input: Partial<CustomFieldInput>) {
    return sendToTeam<unknown>(session, `/lead-custom-fields/${fieldId}`, jsonRequest("PATCH", input))
  }

  removeCustomField(session: DirectorySession, fieldId: string) {
    return sendToTeam<unknown>(session, `/lead-custom-fields/${fieldId}`, { method: "DELETE" })
  }
}

export const teamSettingsService: ITeamSettingsService = new TeamSettingsService()
