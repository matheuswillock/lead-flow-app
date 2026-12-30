import { jsonRequest, requestOutput } from "@/lib/http/request-output"
import { API_CLIENT_BASE } from "@/lib/route-map"
import type { PersonData } from "@/lib/teams/team-registration"
import type { ITeamRegistrationService } from "./ITeamRegistrationService"

function linkUrl(token: string): string {
  return `${API_CLIENT_BASE}/team-registration/${encodeURIComponent(token)}`
}

class TeamRegistrationService implements ITeamRegistrationService {
  getLink(token: string) {
    return requestOutput<{ accountName: string }>(linkUrl(token))
  }

  submit(token: string, person: PersonData) {
    return requestOutput<null>(linkUrl(token), jsonRequest("POST", person))
  }
}

export const teamRegistrationService: ITeamRegistrationService = new TeamRegistrationService()
