import { provisionDialerAccessUseCase } from "./ProvisionDialerAccessUseCase"

export async function autoProvisionDialerSeatSafe(input: {
  readonly teamId: string
  readonly profileId: string
  readonly reason: string
  readonly actorProfileId?: string | null
}): Promise<void> {
  try {
    await provisionDialerAccessUseCase.provisionForTeamMember(input)
  } catch (error) {
    console.warn("[autoProvisionDialerSeatSafe] non-blocking failure", {
      teamId: input.teamId,
      profileId: input.profileId,
      reason: input.reason,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}
