import type { OutputResponse } from "@/lib/http/request-output"
import type { PersonData } from "@/lib/teams/team-registration"

export interface ITeamRegistrationService {
  getLink(token: string): Promise<OutputResponse<{ accountName: string }>>
  submit(token: string, person: PersonData): Promise<OutputResponse<null>>
}
