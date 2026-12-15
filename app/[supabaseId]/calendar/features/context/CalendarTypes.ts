import type { Lead } from "@/app/[supabaseId]/board/features/context/BoardTypes"
import type { TaskItem } from "@/components/task-card"
import type { ScheduleAttendee } from "../services/ICalendarService"

export type CalendarViewMode = "month" | "week" | "day"

export type CalendarEventType = "meeting" | "future_sale" | "lead_time"

export type CalendarEventItem = {
  type: CalendarEventType
  lead: Lead
  date: Date
}

export type CalendarSourceFilterValue = "meetings" | "tasks"
export type CalendarPriorityFilterValue = "urgent" | "overdue"
export type CalendarMeetingStatusFilterValue =
  | "scheduled"
  | "completed"
  | "canceled"
  | "overdue"

export type CalendarEventVariant =
  | "primary"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "neutral"

export type AttendeesByLead = Record<
  string,
  { attendees: ScheduleAttendee[]; hasGoogleData: boolean }
>

export type CalendarDisplayItem =
  | {
      kind: "lead-event"
      id: string
      dateKey: string
      startMinutes: number
      endMinutes: number
      title: string
      timeLabel: string
      variant: CalendarEventVariant
      isCanceled?: boolean
      event: CalendarEventItem
    }
  | {
      kind: "task"
      id: string
      dateKey: string
      startMinutes: number
      endMinutes: number
      title: string
      timeLabel: string
      variant: CalendarEventVariant
      isCanceled?: boolean
      task: TaskItem
    }

export type CloserFilterOption = {
  label: string
  value: string
}

export interface ICalendarState {
  viewMode: CalendarViewMode
  anchorDate: Date
  selectedDateKey: string
  todayKey: string
  tz: string
  isLoading: boolean
  tasksLoading: boolean
  attendeesLoading: boolean
  leadSearchFilter: string
  closerFilter: string[]
  sourceFilter: CalendarSourceFilterValue[]
  priorityFilter: CalendarPriorityFilterValue[]
  meetingStatusFilter: CalendarMeetingStatusFilterValue[]
  closerOptions: CloserFilterOption[]
  closersById: Map<string, string>
  displayItems: CalendarDisplayItem[]
  itemsByDateKey: Map<string, CalendarDisplayItem[]>
  attendeesByLead: AttendeesByLead
  meetingHealdSavingId: string | null
  meetingPresenceConfirmSavingId: string | null
  canToggleMeetingHeald: boolean
}

export interface ICalendarActions {
  setViewMode: (mode: CalendarViewMode) => void
  setAnchorDate: (date: Date) => void
  setSelectedDateKey: (dateKey: string) => void
  goToToday: () => void
  goToPrevious: () => void
  goToNext: () => void
  setLeadSearchFilter: (value: string) => void
  setCloserFilter: (values: string[]) => void
  setSourceFilter: (values: CalendarSourceFilterValue[]) => void
  setPriorityFilter: (values: CalendarPriorityFilterValue[]) => void
  setMeetingStatusFilter: (values: CalendarMeetingStatusFilterValue[]) => void
  clearFilters: () => void
  refreshTasks: () => Promise<void>
  fetchAttendeesForLead: (lead: Lead) => Promise<void>
  canConfirmPresenceForLead: (lead: Lead) => boolean
  handleToggleMeetingHeald: (lead: Lead, checked: boolean) => Promise<void>
  handleConfirmMeetingPresence: (lead: Lead) => Promise<void>
  handleMarkNoShow: (lead: Lead) => Promise<void>
  handleCancelSchedule: (lead: Lead) => Promise<boolean>
  findLeadForTask: (task: TaskItem) => Lead | null
}

export type ICalendarContext = ICalendarState & ICalendarActions
