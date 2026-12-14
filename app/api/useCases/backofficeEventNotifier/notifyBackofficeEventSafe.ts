import type {
  CriticalErrorEventInput,
  NewOpportunityEventInput,
  StudioSignupEventInput,
  WaitlistJoinedEventInput,
} from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"

export async function notifyNewOpportunitySafe(input: NewOpportunityEventInput): Promise<void> {
  try {
    const { backofficeEventNotifierUseCase } = await import(
      "@/app/api/useCases/backofficeEventNotifier/BackofficeEventNotifierUseCase"
    )
    await backofficeEventNotifierUseCase.notifyNewOpportunity(input)
  } catch (error) {
    console.error("[BackofficeEventNotifier][notifyNewOpportunitySafe]", {
      leadId: input.leadId,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}

export async function notifyStudioSignupSafe(input: StudioSignupEventInput): Promise<void> {
  try {
    const { backofficeEventNotifierUseCase } = await import(
      "@/app/api/useCases/backofficeEventNotifier/BackofficeEventNotifierUseCase"
    )
    await backofficeEventNotifierUseCase.notifyStudioSignup(input)
  } catch (error) {
    console.error("[BackofficeEventNotifier][notifyStudioSignupSafe]", {
      profileId: input.profileId,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}

export async function notifyCriticalErrorSafe(input: CriticalErrorEventInput): Promise<void> {
  try {
    const { backofficeEventNotifierUseCase } = await import(
      "@/app/api/useCases/backofficeEventNotifier/BackofficeEventNotifierUseCase"
    )
    await backofficeEventNotifierUseCase.notifyCriticalError(input)
  } catch (error) {
    console.error("[BackofficeEventNotifier][notifyCriticalErrorSafe]", {
      referenceId: input.referenceId,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}

export async function notifyWaitlistJoinedSafe(input: WaitlistJoinedEventInput): Promise<void> {
  try {
    const { backofficeEventNotifierUseCase } = await import(
      "@/app/api/useCases/backofficeEventNotifier/BackofficeEventNotifierUseCase"
    )
    await backofficeEventNotifierUseCase.notifyWaitlistJoined(input)
  } catch (error) {
    console.error("[BackofficeEventNotifier][notifyWaitlistJoinedSafe]", {
      waitlistEntryId: input.waitlistEntryId,
      featureSlug: input.featureSlug,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}
