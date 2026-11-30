import type { TaskItem } from "@/components/task-card"
import { API_CLIENT_BASE } from "@/lib/route-map"
import type {
  FetchAttendeesParams,
  FetchTasksParams,
  ICalendarService,
  UpdateLeadMeetingParams,
} from "./ICalendarService"

const TASKS_TEAM_SCOPE = "active"

class CalendarService implements ICalendarService {
  async getTasks({
    dateFrom,
    dateTo,
    supabaseId,
    teamId,
  }: FetchTasksParams): Promise<TaskItem[]> {
    const url = `${API_CLIENT_BASE}/tasks?dateFrom=${encodeURIComponent(dateFrom)}&dateTo=${encodeURIComponent(dateTo)}&teamScope=${TASKS_TEAM_SCOPE}`
    const response = await fetch(url, {
      headers: {
        "x-supabase-user-id": supabaseId,
        "x-team-id": teamId,
      },
    })

    if (!response.ok) {
      return []
    }

    const json = await response.json().catch(() => null)
    return Array.isArray(json?.result) ? (json.result as TaskItem[]) : []
  }

  async getMeetingAttendees({
    leadId,
    closerEmail,
    sdrEmail,
    leadEmail,
    supabaseId,
    teamId,
  }: FetchAttendeesParams): Promise<{ attendees: unknown[]; hasGoogleData: boolean } | null> {
    const params = new URLSearchParams()
    if (closerEmail) params.set("closerEmail", closerEmail)
    if (sdrEmail) params.set("sdrEmail", sdrEmail)
    if (leadEmail) params.set("leadEmail", leadEmail)

    const response = await fetch(
      `${API_CLIENT_BASE}/leads/${leadId}/schedule/attendees?${params}`,
      {
        headers: {
          "x-supabase-user-id": supabaseId,
          "x-team-id": teamId,
        },
      }
    )

    if (!response.ok) {
      return null
    }

    const json = await response.json().catch(() => null)
    if (!json?.isValid || !json?.result) {
      return null
    }

    return {
      attendees: Array.isArray(json.result.attendees) ? json.result.attendees : [],
      hasGoogleData: Boolean(json.result.hasGoogleData),
    }
  }

  async updateLeadMeeting({
    leadId,
    payload,
    supabaseId,
    teamId,
  }: UpdateLeadMeetingParams): Promise<{
    meetingHeald?: "yes" | "no"
    meetingPresenceConfirmedAt?: string
  }> {
    const response = await fetch(`${API_CLIENT_BASE}/leads/${leadId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-supabase-user-id": supabaseId,
        "x-team-id": teamId,
      },
      body: JSON.stringify(payload),
    })

    const result = await response.json().catch(() => null)
    if (!response.ok || !result?.isValid) {
      throw new Error(
        result?.errorMessages?.join(", ") || "Não foi possível atualizar a reunião."
      )
    }

    return (result.result ?? {}) as {
      meetingHeald?: "yes" | "no"
      meetingPresenceConfirmedAt?: string
    }
  }

  async cancelLeadSchedule({
    leadId,
    supabaseId,
    teamId,
  }: {
    leadId: string
    supabaseId: string
    teamId: string
  }): Promise<{ successMessages?: string[] }> {
    const response = await fetch(
      `${API_CLIENT_BASE}/leads/${leadId}/schedule/cancel`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-supabase-user-id": supabaseId,
          "x-team-id": teamId,
        },
      }
    )

    const result = await response.json().catch(() => null)
    if (!response.ok || !result?.isValid) {
      throw new Error(
        result?.errorMessages?.join(", ") || "Erro ao cancelar agenda"
      )
    }

    return {
      successMessages: Array.isArray(result?.successMessages)
        ? (result.successMessages as string[])
        : undefined,
    }
  }
}

export const calendarService: ICalendarService = new CalendarService()
