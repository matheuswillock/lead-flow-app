import type { OutputResponse } from "@/lib/http/request-output"
import type { TeamMemberAccessHistory } from "@/lib/team-member-access/access-history"
import type { TeamAccessInput, TeamLevel } from "@/lib/teams/team-access"
import type { TeamColorKey, TeamIconKey } from "@/lib/teams/team-appearance"
import type {
  DirectoryAccessSummary,
  DirectoryLink,
  TeamDirectory,
  UserCreationOutcome,
} from "@/lib/teams/team-directory"
import type { PersonData } from "@/lib/teams/team-registration"

export type DirectorySession = { supabaseId: string; teamId: string }

export type TeamAppearanceInput = { name: string; color: TeamColorKey; icon: TeamIconKey }
export type TeamUpdateInput = TeamAppearanceInput & { members?: Array<{ profileId: string; role: TeamLevel }> }
export type UserUpdateInput = { person?: PersonData; memberships: TeamAccessInput[] }

export interface ITeamDirectoryService {
  getDirectory(session: DirectorySession): Promise<OutputResponse<TeamDirectory>>
  getAccessSummary(session: DirectorySession): Promise<OutputResponse<DirectoryAccessSummary[]>>
  createUser(
    session: DirectorySession,
    input: { person: PersonData; access: TeamAccessInput }
  ): Promise<OutputResponse<UserCreationOutcome>>
  updateUser(session: DirectorySession, userId: string, input: UserUpdateInput): Promise<OutputResponse<null>>
  removeUser(session: DirectorySession, userId: string): Promise<OutputResponse<null>>
  /** `session.teamId` precisa ser um time em que a pessoa está. */
  getAccessHistory(session: DirectorySession, userId: string): Promise<OutputResponse<TeamMemberAccessHistory>>
  resendAccess(session: DirectorySession, userId: string): Promise<OutputResponse<unknown>>
  createTeam(
    session: DirectorySession,
    input: TeamAppearanceInput
  ): Promise<OutputResponse<{ created?: boolean; pendingActionId?: string }>>
  updateTeam(session: DirectorySession, teamId: string, input: TeamUpdateInput): Promise<OutputResponse<null>>
  createLink(session: DirectorySession, teamId: string): Promise<OutputResponse<DirectoryLink>>
  cancelLink(session: DirectorySession, linkId: string): Promise<OutputResponse<null>>
  approveRequest(
    session: DirectorySession,
    requestId: string,
    access: TeamAccessInput
  ): Promise<OutputResponse<UserCreationOutcome>>
  rejectRequest(session: DirectorySession, requestId: string): Promise<OutputResponse<null>>
  cancelPayment(session: DirectorySession, paymentId: string): Promise<OutputResponse<null>>
}
