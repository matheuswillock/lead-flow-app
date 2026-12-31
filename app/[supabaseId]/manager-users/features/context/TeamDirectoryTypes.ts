import type { OutputResponse } from "@/lib/http/request-output"
import type { TeamMemberAccessHistory } from "@/lib/team-member-access/access-history"
import type { TeamAccessInput } from "@/lib/teams/team-access"
import type {
  DirectoryAccessSummary,
  DirectoryLink,
  DirectoryRequest,
  DirectoryUser,
  TeamDirectory,
  UserCreationOutcome,
} from "@/lib/teams/team-directory"
import type { PersonData } from "@/lib/teams/team-registration"
import type { TeamAppearanceInput, TeamUpdateInput, UserUpdateInput } from "../services/ITeamDirectoryService"

/** Situação de acesso vem depois da lista: enquanto não chega, a tela não inventa um estado. */
export type AccessSummaryState = "loading" | "ready" | "failed"

export type TeamDirectoryContextValue = {
  directory: TeamDirectory | null
  loadError: string | null
  /** A pessoa só participa de times: a tela mostra apenas a aba Times. */
  isMemberOnly: boolean
  accessState: AccessSummaryState
  accessByUserId: ReadonlyMap<string, DirectoryAccessSummary>
  /** Uma gravação por vez: os botões travam enquanto ela não termina. */
  isSaving: boolean
  reload: () => void
  createUser: (person: PersonData, access: TeamAccessInput) => Promise<OutputResponse<UserCreationOutcome> | null>
  updateUser: (userId: string, input: UserUpdateInput) => Promise<OutputResponse<null> | null>
  removeUser: (user: DirectoryUser) => Promise<boolean>
  resendAccess: (user: DirectoryUser) => Promise<boolean>
  getAccessHistory: (user: DirectoryUser) => Promise<OutputResponse<TeamMemberAccessHistory>>
  createTeam: (input: TeamAppearanceInput) => Promise<boolean>
  updateTeam: (teamId: string, input: TeamUpdateInput) => Promise<boolean>
  createLink: (teamId: string) => Promise<DirectoryLink | null>
  cancelLink: (linkId: string) => Promise<boolean>
  approveRequest: (request: DirectoryRequest, access: TeamAccessInput) => Promise<boolean>
  rejectRequest: (requestId: string) => Promise<boolean>
  cancelPayment: (paymentId: string) => Promise<boolean>
}
