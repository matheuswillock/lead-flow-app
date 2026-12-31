import type { Output } from "@/lib/output"

export interface ProvisionDialerAccessInput {
  readonly teamId: string
  readonly profileId: string
  readonly reason: string
  readonly actorProfileId?: string | null
}

export interface IProvisionDialerAccessUseCase {
  provisionForTeamMember(input: ProvisionDialerAccessInput): Promise<Output>
}
