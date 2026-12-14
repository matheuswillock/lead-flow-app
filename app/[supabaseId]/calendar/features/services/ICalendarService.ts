import type { TaskItem } from "@/components/task-card"

export type AttendeeRole = "closer" | "sdr" | "lead" | "extra"

export type ScheduleAttendee = {
  email: string
  displayName: string | null
  role: AttendeeRole
  responseStatus: "accepted" | "declined" | "tentative" | "needsAction"
}

export type FetchTasksParams = {
  dateFrom: string
  dateTo: string
  supabaseId: string
  teamId: string
}

export type FetchAttendeesParams = {
  leadId: string
  closerEmail?: string | null
  sdrEmail?: string | null
  leadEmail?: string | null
  supabaseId: string
  teamId: string
}

export type UpdateLeadMeetingParams = {
  leadId: string
  payload: Record<string, unknown>
  supabaseId: string
  teamId: string
}

export interface ICalendarService {
  getTasks(params: FetchTasksParams): Promise<TaskItem[]>
  getMeetingAttendees(
    params: FetchAttendeesParams
  ): Promise<{ attendees: unknown[]; hasGoogleData: boolean } | null>
  updateLeadMeeting(
    params: UpdateLeadMeetingParams
  ): Promise<{ meetingHeald?: "yes" | "no"; meetingPresenceConfirmedAt?: string }>
  cancelLeadSchedule(params: {
    leadId: string
    supabaseId: string
    teamId: string
  }): Promise<{ successMessages?: string[] }>
}
