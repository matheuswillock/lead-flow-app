import { jsonRequest, requestOutput } from "@/lib/http/request-output"
import { API_CLIENT_BASE } from "@/lib/route-map"
import type { TeamMemberAccessHistory } from "@/lib/team-member-access/access-history"
import type { TeamAccessInput } from "@/lib/teams/team-access"
import type {
  DirectoryAccessSummary,
  DirectoryLink,
  TeamDirectory,
  UserCreationOutcome,
} from "@/lib/teams/team-directory"
import type { PersonData } from "@/lib/teams/team-registration"
import type {
  DirectorySession,
  ITeamDirectoryService,
  TeamAppearanceInput,
  TeamUpdateInput,
  UserUpdateInput,
} from "./ITeamDirectoryService"

function send<T>(session: DirectorySession, path: string, init: RequestInit = {}) {
  return requestOutput<T>(`${API_CLIENT_BASE}${path}`, {
    cache: "no-store",
    ...init,
    headers: { ...init.headers, "x-supabase-user-id": session.supabaseId, "x-team-id": session.teamId },
  })
}

function managerPath(session: DirectorySession, path: string): string {
  return `/manager/${session.supabaseId}${path}`
}

function sendToDirectory<T>(session: DirectorySession, path = "", init?: RequestInit) {
  return send<T>(session, managerPath(session, `/team-directory${path}`), init)
}

class TeamDirectoryService implements ITeamDirectoryService {
  getDirectory(session: DirectorySession) {
    return sendToDirectory<TeamDirectory>(session)
  }

  getAccessSummary(session: DirectorySession) {
    return sendToDirectory<DirectoryAccessSummary[]>(session, "/access-summary")
  }

  createUser(session: DirectorySession, input: { person: PersonData; access: TeamAccessInput }) {
    return sendToDirectory<UserCreationOutcome>(session, "/users", jsonRequest("POST", input))
  }

  updateUser(session: DirectorySession, userId: string, input: UserUpdateInput) {
    return sendToDirectory<null>(session, `/users/${userId}`, jsonRequest("PUT", input))
  }

  removeUser(session: DirectorySession, userId: string) {
    return sendToDirectory<null>(session, `/users/${userId}`, { method: "DELETE" })
  }

  getAccessHistory(session: DirectorySession, userId: string) {
    return send<TeamMemberAccessHistory>(session, managerPath(session, `/users/${userId}/access-history`))
  }

  resendAccess(session: DirectorySession, userId: string) {
    return send<unknown>(session, managerPath(session, `/users/${userId}/access-email`), { method: "POST" })
  }

  createTeam(session: DirectorySession, input: TeamAppearanceInput) {
    return send<{ created?: boolean; pendingActionId?: string }>(
      session,
      "/teams/payments/create",
      jsonRequest("POST", input)
    )
  }

  updateTeam(session: DirectorySession, teamId: string, input: TeamUpdateInput) {
    return sendToDirectory<null>(session, `/teams/${teamId}`, jsonRequest("PUT", input))
  }

  createLink(session: DirectorySession, teamId: string) {
    return sendToDirectory<DirectoryLink>(session, "/registration-links", jsonRequest("POST", { teamId }))
  }

  cancelLink(session: DirectorySession, linkId: string) {
    return sendToDirectory<null>(session, `/registration-links/${linkId}`, { method: "DELETE" })
  }

  approveRequest(session: DirectorySession, requestId: string, access: TeamAccessInput) {
    return sendToDirectory<UserCreationOutcome>(
      session,
      `/registration-requests/${requestId}/approve`,
      jsonRequest("POST", { access })
    )
  }

  rejectRequest(session: DirectorySession, requestId: string) {
    return sendToDirectory<null>(session, `/registration-requests/${requestId}/reject`, { method: "POST" })
  }

  cancelPayment(session: DirectorySession, paymentId: string) {
    return sendToDirectory<null>(session, `/payments/${paymentId}`, { method: "DELETE" })
  }
}

export const teamDirectoryService: ITeamDirectoryService = new TeamDirectoryService()
