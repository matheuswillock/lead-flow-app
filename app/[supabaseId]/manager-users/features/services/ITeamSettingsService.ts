import type { OutputResponse } from "@/lib/http/request-output"
import type {
  LeadCustomFieldDefinitionApiCreateInput,
  LeadCustomFieldDefinitionDTO,
} from "@/lib/leadCustomFields/types"
import type { TeamFunction, TeamLevel } from "@/lib/teams/team-access"
import type { StatusRules, StatusRulesPayload } from "../utils/teamStatusRules"
import type { DirectorySession } from "./ITeamDirectoryService"

export type TeamPerson = { id: string; name: string; email: string }

export type TeamMemberDetail = TeamPerson & {
  profileId: string
  role: TeamLevel
  functions: TeamFunction[]
  isMaster?: boolean
  isCorretorStudioStaff?: boolean
}

export type TeamMembersDetail = {
  members: TeamMemberDetail[]
  /** Pessoas da conta que podem entrar no time, inclusive quem já saiu da equipe. */
  eligibleProfiles: TeamPerson[]
  transferCandidates: TeamPerson[]
  transferTargets?: Array<{ teamId: string; teamName: string }>
  canManageTransferRoutes?: boolean
  canManageMembers?: boolean
}

export type TeamPatchInput = { name?: string; isDefault?: true; transferTargetTeamIds?: string[] }

export type ExternalPerson = { found: boolean; name?: string; email?: string; hasActiveAccount?: boolean }
export type ExternalInviteInput = { email: string; role: TeamLevel; functions: TeamFunction[] }

export type CustomFieldInput = LeadCustomFieldDefinitionApiCreateInput

/** Ajustes de um time. `session.teamId` é sempre o time que está sendo alterado. */
export interface ITeamSettingsService {
  getMembers(session: DirectorySession): Promise<OutputResponse<TeamMembersDetail>>
  addMember(session: DirectorySession, profileId: string): Promise<OutputResponse<unknown>>
  removeMember(session: DirectorySession, profileId: string): Promise<OutputResponse<unknown>>
  findExternalPerson(session: DirectorySession, email: string): Promise<OutputResponse<ExternalPerson>>
  inviteExternal(
    session: DirectorySession,
    input: ExternalInviteInput
  ): Promise<OutputResponse<{ requiresPayment?: boolean; checkoutUrl?: string } | null>>
  patchTeam(session: DirectorySession, input: TeamPatchInput): Promise<OutputResponse<unknown>>
  deleteTeam(session: DirectorySession, input: { password: string; exportData: boolean }): Promise<OutputResponse<unknown>>
  transferTeam(session: DirectorySession, input: { newMasterId: string; password: string }): Promise<OutputResponse<unknown>>
  getStatusRules(session: DirectorySession): Promise<OutputResponse<Partial<StatusRules>>>
  saveStatusRules(session: DirectorySession, rules: StatusRulesPayload): Promise<OutputResponse<unknown>>
  getCustomFields(session: DirectorySession): Promise<OutputResponse<LeadCustomFieldDefinitionDTO[]>>
  createCustomField(session: DirectorySession, input: CustomFieldInput): Promise<OutputResponse<unknown>>
  updateCustomField(
    session: DirectorySession,
    fieldId: string,
    input: Partial<CustomFieldInput>
  ): Promise<OutputResponse<unknown>>
  removeCustomField(session: DirectorySession, fieldId: string): Promise<OutputResponse<unknown>>
}
