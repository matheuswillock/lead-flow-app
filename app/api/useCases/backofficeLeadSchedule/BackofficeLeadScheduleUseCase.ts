import { BackofficeLeadStatus } from "@prisma/client"
import { Output } from "@/lib/output"
import type {
  BackofficeLeadSchedulePayload,
  IBackofficeLeadScheduleUseCase,
} from "./IBackofficeLeadScheduleUseCase"
import type { IBackofficeLeadUseCase } from "@/app/api/useCases/backofficeLead/IBackofficeLeadUseCase"
import { backofficeLeadUseCase } from "@/app/api/useCases/backofficeLead/BackofficeLeadUseCase"
import type { IBackofficeLeadScheduleService } from "@/app/api/services/Backoffice/backofficeLeadSchedule/IBackofficeLeadScheduleService"
import { backofficeLeadScheduleService } from "./backofficeLeadScheduleService"

function stringArray(value: unknown): string[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === "string")
}

export class BackofficeLeadScheduleUseCase implements IBackofficeLeadScheduleUseCase {
  constructor(
    private readonly leadUseCase: IBackofficeLeadUseCase,
    private readonly scheduleService: IBackofficeLeadScheduleService
  ) {}

  async listSchedules(leadId: string): Promise<Output> {
    return this.scheduleService.listSchedules(leadId)
  }

  async scheduleLead(params: { leadId: string; payload: BackofficeLeadSchedulePayload; actorProfileId: string }) {
    const body = params.payload ?? {}
    const leadEmail =
      typeof (body as { leadEmail?: unknown }).leadEmail === "string"
        ? ((body as { leadEmail: string }).leadEmail.trim() || null)
        : null

    if (leadEmail) {
      const emailUpdate = await this.leadUseCase.updateLead(params.leadId, { email: leadEmail }, params.actorProfileId)
      if (!emailUpdate.isValid) return emailUpdate
    }

    return this.leadUseCase.updateLeadStatus(params.leadId, BackofficeLeadStatus.scheduled, {
      closerBackofficeUserId: (body as any)?.closerBackofficeUserId ?? null,
      meetingDate: (body as any)?.meetingDate ?? null,
      meetingTitle: (body as any)?.meetingTitle ?? null,
      meetingNotes: (body as any)?.meetingNotes ?? null,
      meetingLink: (body as any)?.meetingLink ?? null,
      meetingType: (body as any)?.meetingType ?? null,
      meetingExtraGuests: stringArray((body as any)?.meetingExtraGuests) ??
        stringArray((body as any)?.extraGuests),
    }, params.actorProfileId)
  }

  async cancelSchedule(params: {
    leadId: string
    canceledByProfileId: string
    reason: unknown
  }): Promise<Output> {
    const cancelOutput = await this.scheduleService.cancelSchedule({
      leadId: params.leadId,
      canceledByProfileId: params.canceledByProfileId,
      reason: typeof params.reason === "string" ? params.reason : null,
      audit: { actorProfileId: params.canceledByProfileId, source: "backoffice" },
    })

    if (!cancelOutput.isValid) return cancelOutput

    const leadOutput = await this.leadUseCase.updateLeadStatus(
      params.leadId,
      BackofficeLeadStatus.new_opportunity,
      {
        closerBackofficeUserId: null,
        meetingDate: null,
        meetingTitle: null,
        meetingNotes: null,
        meetingLink: null,
        meetingType: null,
        meetingExtraGuests: [],
      },
      params.canceledByProfileId
    )

    if (!leadOutput.isValid) return leadOutput

    return new Output(true, cancelOutput.successMessages, [], {
      cancel: cancelOutput.result,
      lead: leadOutput.result,
    })
  }

  async getAttendees(leadId: string): Promise<Output> {
    return this.scheduleService.getAttendees({ leadId })
  }

  async resendInvite(params: {
    leadId: string
    target: "all" | "single" | "new"
    email?: string
    emails?: string[]
    actorProfileId: string
  }): Promise<Output> {
    return this.scheduleService.resendInvite({
      leadId: params.leadId,
      target: params.target,
      email: params.email,
      emails: params.emails,
      audit: { actorProfileId: params.actorProfileId, source: "backoffice" },
    })
  }
}

export const backofficeLeadScheduleUseCase = new BackofficeLeadScheduleUseCase(
  backofficeLeadUseCase,
  backofficeLeadScheduleService
)
