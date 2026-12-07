"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import { toast } from "@/components/smoothui/toast"
import useBoardContext from "@/app/[supabaseId]/board/features/context/BoardHook"
import type { Lead } from "@/app/[supabaseId]/board/features/context/BoardTypes"
import { useTeamContext } from "@/app/context/TeamContext"
import { useTimezone } from "@/app/context/TimezoneContext"
import type { TaskItem } from "@/components/task-card"
import {
  addDaysInTz,
  addMonthsInTz,
  formatIntimezone,
  formatLocalDateValue,
  getMinutesInTz,
  nowInTz,
  parseDateKeyAndTimeToUtc,
} from "@/lib/dates"
import {
  canConfirmMeetingPresence,
  canMarkMeetingHeld,
  isMeetingFollowUpOverdue,
  isMeetingPresenceConfirmationDue,
} from "@/lib/lead-meeting"
import { isManagerLikeRole } from "@/lib/roles"
import { leadStatusTransitionClient } from "@/lib/services/leadStatusTransitionClient"
import { toastUserError, toUserToastMessage } from "@/lib/ui/to-user-toast-message"
import type { ICalendarService } from "../services/ICalendarService"
import {
  buildFallbackAttendees,
  getCalendarWindowFromMonth,
  mergeAttendeesWithFallback,
} from "../utils/calendarHelpers"
import type {
  AttendeesByLead,
  CalendarDisplayItem,
  CalendarEventItem,
  CalendarEventType,
  CalendarEventVariant,
  CalendarMeetingStatusFilterValue,
  CalendarPriorityFilterValue,
  CalendarSourceFilterValue,
  CalendarViewMode,
  ICalendarContext,
} from "./CalendarTypes"

function getEventPriority(type: CalendarEventType): number {
  if (type === "meeting") return 0
  if (type === "future_sale") return 1
  return 2
}

function resolveMeetingVariant(params: {
  lead: Lead
  isOverdue: boolean
  isPresenceConfirmationDue: boolean
}): CalendarEventVariant {
  if (params.lead.status === "no_show") return "neutral"
  if (params.lead.meetingHeald === "yes") return "success"
  if (params.isOverdue) return "danger"
  if (params.isPresenceConfirmationDue) return "warning"
  if (params.lead.meetingPresenceConfirmed) return "info"
  return "primary"
}

export function useCalendarHook(
  service: ICalendarService,
  anchorDate: Date,
  onAnchorDateChange: (nextDate: Date) => void
): ICalendarContext {
  const { tz } = useTimezone()
  const params = useParams()
  const supabaseId = params.supabaseId as string | undefined
  const { activeTeamId, activeFunctions, isTeamMaster, activeRole } =
    useTeamContext()
  const { data, isLoading, user, refreshLeads, patchLead } = useBoardContext()

  const todayKey = React.useMemo(() => formatLocalDateValue(nowInTz(tz), tz), [tz])
  const [viewMode, setViewMode] = React.useState<CalendarViewMode>("month")
  const [selectedDateKey, setSelectedDateKey] = React.useState<string>(() =>
    formatLocalDateValue(nowInTz(tz), tz)
  )

  const [leadSearchFilter, setLeadSearchFilter] = React.useState("")
  const [closerFilter, setCloserFilter] = React.useState<string[]>([])
  const [sourceFilter, setSourceFilter] = React.useState<
    CalendarSourceFilterValue[]
  >(["meetings", "tasks"])
  const [priorityFilter, setPriorityFilter] = React.useState<
    CalendarPriorityFilterValue[]
  >([])
  const [meetingStatusFilter, setMeetingStatusFilter] = React.useState<
    CalendarMeetingStatusFilterValue[]
  >([])

  const [tasks, setTasks] = React.useState<TaskItem[]>([])
  const [tasksLoading, setTasksLoading] = React.useState(false)
  const [attendeesByLead, setAttendeesByLead] = React.useState<AttendeesByLead>({})
  const [attendeesLoading, setAttendeesLoading] = React.useState(false)
  const [meetingHealdSavingId, setMeetingHealdSavingId] = React.useState<
    string | null
  >(null)
  const [meetingPresenceConfirmSavingId, setMeetingPresenceConfirmSavingId] =
    React.useState<string | null>(null)

  const canToggleMeetingHeald = React.useMemo(
    () =>
      canMarkMeetingHeld({
        isTeamMaster,
        isManagerLike: isManagerLikeRole(activeRole),
        isAssignedCloser: activeFunctions.includes("CLOSER"),
      }),
    [isTeamMaster, activeRole, activeFunctions]
  )

  const isRestrictedToOwnEvents =
    !isTeamMaster && activeRole !== "manager" && activeRole !== "backoffice"

  const allLeads = React.useMemo(() => Object.values(data).flat(), [data])

  const leadById = React.useMemo(
    () => new Map(allLeads.map((lead) => [lead.id, lead] as const)),
    [allLeads]
  )

  const closers = React.useMemo(() => {
    const list = user?.usersAssociated ?? []
    return list.filter((closer) => (closer.functions || []).includes("CLOSER"))
  }, [user])

  const closersById = React.useMemo(
    () => new Map(closers.map((closer) => [closer.id, closer.name])),
    [closers]
  )

  const closerOptions = React.useMemo(
    () =>
      closers.map((closer) => ({
        value: closer.id,
        label: closer.name || closer.email || "Sem nome",
      })),
    [closers]
  )

  const nowReference = React.useMemo(() => nowInTz(tz), [tz])

  const isMeetingOverdue = React.useCallback(
    (lead: Lead, meetingDate: Date) =>
      isMeetingFollowUpOverdue({
        status: lead.status,
        meetingDate,
        meetingHeald: lead.meetingHeald,
        now: nowReference,
      }),
    [nowReference]
  )

  const getMeetingStatuses = React.useCallback(
    (lead: Lead, meetingDate: Date): CalendarMeetingStatusFilterValue[] => {
      const isCompleted = lead.meetingHeald === "yes"
      const isCanceled = lead.status === "no_show"
      const isOverdue = isMeetingOverdue(lead, meetingDate)
      const isScheduled =
        lead.status === "scheduled" && !isCompleted && !isOverdue

      const statuses: CalendarMeetingStatusFilterValue[] = []
      if (isScheduled) statuses.push("scheduled")
      if (isCompleted) statuses.push("completed")
      if (isCanceled) statuses.push("canceled")
      if (isOverdue) statuses.push("overdue")
      return statuses
    },
    [isMeetingOverdue]
  )

  const matchesPriority = React.useCallback(
    (isUrgent: boolean, isOverdue: boolean) => {
      if (priorityFilter.length === 0) return true
      return (
        (priorityFilter.includes("urgent") && isUrgent) ||
        (priorityFilter.includes("overdue") && isOverdue)
      )
    },
    [priorityFilter]
  )

  const windowRange = React.useMemo(
    () => getCalendarWindowFromMonth(anchorDate, tz),
    [anchorDate, tz]
  )

  const tasksRequestIdRef = React.useRef(0)

  const refreshTasks = React.useCallback(async () => {
    const requestId = ++tasksRequestIdRef.current
    if (!supabaseId || !activeTeamId) {
      setTasks([])
      setTasksLoading(false)
      return
    }
    setTasksLoading(true)
    try {
      const result = await service.getTasks({
        dateFrom: windowRange.start.toISOString(),
        dateTo: windowRange.end.toISOString(),
        supabaseId,
        teamId: activeTeamId,
      })
      if (requestId !== tasksRequestIdRef.current) return
      setTasks(result)
    } catch {
      if (requestId !== tasksRequestIdRef.current) return
      setTasks([])
    } finally {
      if (requestId === tasksRequestIdRef.current) {
        setTasksLoading(false)
      }
    }
  }, [service, windowRange.start, windowRange.end, supabaseId, activeTeamId])

  const tasksFetchKey = `${supabaseId ?? ""}|${activeTeamId ?? ""}|${windowRange.start.toISOString()}|${windowRange.end.toISOString()}`
  const lastTasksFetchKeyRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    if (!supabaseId || !activeTeamId) return
    if (lastTasksFetchKeyRef.current === tasksFetchKey) return
    lastTasksFetchKeyRef.current = tasksFetchKey
    void refreshTasks()
  }, [tasksFetchKey, supabaseId, activeTeamId, refreshTasks])

  const fetchAttendeesForLead = React.useCallback(
    async (lead: Lead) => {
      if (!supabaseId || !activeTeamId) return
      if (attendeesByLead[lead.id]) return

      const fallbackEntry = {
        attendees: buildFallbackAttendees(lead),
        hasGoogleData: false,
      }

      setAttendeesLoading(true)
      try {
        const res = await service.getMeetingAttendees({
          leadId: lead.id,
          closerEmail: lead.closer?.email,
          sdrEmail: lead.assignee?.email,
          leadEmail: lead.email,
          supabaseId,
          teamId: activeTeamId,
        })

        if (!res) {
          setAttendeesByLead((prev) => ({ ...prev, [lead.id]: fallbackEntry }))
          return
        }

        setAttendeesByLead((prev) => ({
          ...prev,
          [lead.id]: {
            attendees: mergeAttendeesWithFallback(lead, res.attendees),
            hasGoogleData: res.hasGoogleData,
          },
        }))
      } catch {
        setAttendeesByLead((prev) => ({ ...prev, [lead.id]: fallbackEntry }))
      } finally {
        setAttendeesLoading(false)
      }
    },
    [service, supabaseId, activeTeamId, attendeesByLead]
  )

  const canConfirmPresenceForLead = React.useCallback(
    (lead: Lead) => {
      if (!user?.id) return false
      if (
        !canConfirmMeetingPresence({
          status: lead.status,
          meetingDate: lead.meetingDate,
          isTransfer: lead.isTransfer,
        })
      ) {
        return false
      }
      const isAssignedSdr = lead.assignedTo === user.id
      const isAssignedCloser = lead.closerId === user.id
      return (
        isTeamMaster ||
        activeRole === "manager" ||
        activeRole === "backoffice" ||
        isAssignedSdr ||
        (activeFunctions.includes("CLOSER") && isAssignedCloser) ||
        (activeFunctions.includes("SDR") && isAssignedSdr)
      )
    },
    [user?.id, isTeamMaster, activeRole, activeFunctions]
  )

  const handleToggleMeetingHeald = React.useCallback(
    async (lead: Lead, checked: boolean) => {
      if (!supabaseId || !activeTeamId) return
      if (lead.status !== "scheduled" || !canToggleMeetingHeald) return

      const previous = (lead.meetingHeald ?? "no") as "yes" | "no"
      const next = checked ? ("yes" as const) : ("no" as const)

      setMeetingHealdSavingId(lead.id)
      patchLead?.(lead.id, { meetingHeald: next })

      try {
        const updated = await service.updateLeadMeeting({
          leadId: lead.id,
          payload: { meetingHeald: next },
          supabaseId,
          teamId: activeTeamId,
        })
        patchLead?.(lead.id, {
          meetingHeald: updated.meetingHeald ?? next,
        })
      } catch (err) {
        patchLead?.(lead.id, { meetingHeald: previous })
        toast.warning(toUserToastMessage(err))
      } finally {
        setMeetingHealdSavingId(null)
      }
    },
    [service, supabaseId, activeTeamId, canToggleMeetingHeald, patchLead]
  )

  const handleConfirmMeetingPresence = React.useCallback(
    async (lead: Lead) => {
      if (!supabaseId || !activeTeamId) return
      if (!canConfirmPresenceForLead(lead) || lead.meetingPresenceConfirmed) {
        return
      }

      setMeetingPresenceConfirmSavingId(lead.id)
      patchLead?.(lead.id, { meetingPresenceConfirmed: true })

      try {
        const updated = await service.updateLeadMeeting({
          leadId: lead.id,
          payload: { meetingPresenceConfirmed: true },
          supabaseId,
          teamId: activeTeamId,
        })
        patchLead?.(lead.id, {
          meetingPresenceConfirmed: true,
          meetingPresenceConfirmedAt:
            updated.meetingPresenceConfirmedAt ?? new Date().toISOString(),
        })
        toast.success("Agenda confirmada com o lead")
      } catch (err) {
        patchLead?.(lead.id, { meetingPresenceConfirmed: false })
        toast.warning(toUserToastMessage(err))
      } finally {
        setMeetingPresenceConfirmSavingId(null)
      }
    },
    [service, supabaseId, activeTeamId, canConfirmPresenceForLead, patchLead]
  )

  const handleMarkNoShow = React.useCallback(
    async (lead: Lead) => {
      if (!supabaseId || !activeTeamId) return
      try {
        await service.updateLeadMeeting({
          leadId: lead.id,
          payload: { status: "no_show" },
          supabaseId,
          teamId: activeTeamId,
        })
        toast.success("Agenda marcada como no-show.")
        await refreshLeads()
      } catch (error) {
        toastUserError(error)
      }
    },
    [service, supabaseId, activeTeamId, refreshLeads]
  )

  const handleCancelSchedule = React.useCallback(
    async (lead: Lead): Promise<boolean> => {
      try {
        if (!supabaseId || !activeTeamId) {
          throw new Error("Usuário ou time não identificado")
        }

        const transitionValidation =
          await leadStatusTransitionClient.validateStatusTransition({
            leadId: lead.id,
            targetStatus: "new_opportunity",
            supabaseId,
            teamId: activeTeamId,
          })

        if (
          !transitionValidation.transition.allowed ||
          !transitionValidation.output.isValid
        ) {
          throw new Error(
            transitionValidation.output.errorMessages?.join(", ") ||
              "Transição de status inválida para cancelar agenda."
          )
        }

        const result = await service.cancelLeadSchedule({
          leadId: lead.id,
          supabaseId,
          teamId: activeTeamId,
        })

        await refreshLeads()
        const successMessage =
          result.successMessages?.[0] || "Agenda cancelada com sucesso"
        const warningMessage =
          result.successMessages && result.successMessages.length > 1
            ? result.successMessages.slice(1).join(" ")
            : undefined
        toast.success(successMessage)
        if (warningMessage) {
          toast.info(warningMessage)
        }
        return true
      } catch (error) {
        toast.error(toUserToastMessage(error))
        return false
      }
    },
    [service, supabaseId, activeTeamId, refreshLeads]
  )

  const findLeadForTask = React.useCallback(
    (task: TaskItem): Lead | null => {
      const leadFromTask = allLeads.find((lead) => lead.id === task.leadId)
      if (leadFromTask) return leadFromTask

      const isFromAnotherTeam =
        !!task.lead.teamId && task.lead.teamId !== activeTeamId
      toast.error(
        isFromAnotherTeam
          ? "Este agendamento é de outro time. Troque o time ativo para abrir o lead."
          : "Lead da tarefa não encontrado."
      )
      return null
    },
    [allLeads, activeTeamId]
  )

  const calendarEvents = React.useMemo(() => {
    const events: CalendarEventItem[] = []
    allLeads.forEach((lead) => {
      if (lead.meetingDate) {
        const meetingDate = new Date(lead.meetingDate)
        if (!Number.isNaN(meetingDate.getTime())) {
          events.push({ type: "meeting", lead, date: meetingDate })
        }
      }

      if (lead.status === "future_sale" && lead.followUpAt) {
        const followUpDate = new Date(lead.followUpAt)
        if (!Number.isNaN(followUpDate.getTime())) {
          events.push({ type: "future_sale", lead, date: followUpDate })
        }
      }

      if (lead.isLeadTimeBreached && lead.leadTimeDueAt) {
        const leadTimeDueDate = new Date(lead.leadTimeDueAt)
        if (!Number.isNaN(leadTimeDueDate.getTime())) {
          events.push({ type: "lead_time", lead, date: leadTimeDueDate })
        }
      }
    })
    return events
  }, [allLeads])

  const visibleCalendarEvents = React.useMemo(() => {
    if (!isRestrictedToOwnEvents || !user?.id) return calendarEvents
    return calendarEvents.filter(
      (event) =>
        event.lead.closerId === user.id || event.lead.assignee?.id === user.id
    )
  }, [calendarEvents, isRestrictedToOwnEvents, user?.id])

  const displayItems = React.useMemo(() => {
    const query = leadSearchFilter.trim().toLowerCase()
    const showMeetings = sourceFilter.includes("meetings")
    const showTasks = sourceFilter.includes("tasks")
    const items: CalendarDisplayItem[] = []

    if (showMeetings) {
      visibleCalendarEvents.forEach((event) => {
        const { lead, date: eventDate } = event
        const leadEmail = (lead.email || "").toLowerCase()
        const attendees = attendeesByLead[lead.id]?.attendees || []
        const attendeeEmails = attendees.map((a) => a.email.toLowerCase())
        const attendeeNames = attendees.map((a) =>
          (a.displayName || "").toLowerCase()
        )

        const matchesSearch =
          !query ||
          lead.name.toLowerCase().includes(query) ||
          lead.leadCode.toLowerCase().includes(query) ||
          lead.id.toLowerCase().includes(query) ||
          leadEmail.includes(query) ||
          attendeeEmails.some((email) => email.includes(query)) ||
          attendeeNames.some((name) => name.includes(query))

        const matchesCloser =
          closerFilter.length === 0 ||
          (lead.closerId ? closerFilter.includes(lead.closerId) : false)

        const matchesMeetingStatus =
          meetingStatusFilter.length === 0
            ? true
            : event.type === "meeting"
              ? getMeetingStatuses(lead, eventDate).some((s) =>
                  meetingStatusFilter.includes(s)
                )
              : false

        const isUrgent = event.type === "lead_time"
        const isOverdue =
          event.type === "meeting"
            ? isMeetingOverdue(lead, eventDate)
            : eventDate.getTime() < nowReference.getTime()
        const priorityMatch = matchesPriority(isUrgent, isOverdue)

        if (
          !matchesSearch ||
          !matchesCloser ||
          !matchesMeetingStatus ||
          !priorityMatch
        ) {
          return
        }

        const startMinutes = getMinutesInTz(eventDate, tz)
        const endMinutes = Math.min(startMinutes + 30, 24 * 60)
        const timeLabel = formatIntimezone(eventDate, "HH:mm", tz)
        const dateKey = formatLocalDateValue(eventDate, tz)

        let title = lead.name
        let variant: CalendarEventVariant = "primary"

        if (event.type === "meeting") {
          title = lead.meetingTitle || lead.name
          const isPresenceConfirmationDue =
            !lead.isTransfer &&
            isMeetingPresenceConfirmationDue({
              status: lead.status,
              meetingDate: eventDate,
              meetingPresenceConfirmed: lead.meetingPresenceConfirmed,
              isTransfer: lead.isTransfer,
            })
          variant = resolveMeetingVariant({
            lead,
            isOverdue,
            isPresenceConfirmationDue,
          })
        } else if (event.type === "future_sale") {
          title = `Follow-up: ${lead.name}`
          variant = "warning"
        } else {
          title = `Lead time: ${lead.name}`
          variant = "danger"
        }

        items.push({
          kind: "lead-event",
          id: `${event.type}:${lead.id}:${eventDate.toISOString()}`,
          dateKey,
          startMinutes,
          endMinutes,
          title,
          timeLabel,
          variant,
          isCanceled: event.type === "meeting" && lead.status === "no_show",
          event,
        })
      })
    }

    if (showTasks) {
      tasks.forEach((task) => {
        const relatedLead = leadById.get(task.leadId)
        const leadEmail = (relatedLead?.email || "").toLowerCase()
        const assigneeEmails = task.assignees.map((a) =>
          a.profile.email.toLowerCase()
        )

        const matchesSearch =
          !query ||
          task.title.toLowerCase().includes(query) ||
          task.lead.name.toLowerCase().includes(query) ||
          task.lead.leadCode.toLowerCase().includes(query) ||
          task.leadId.toLowerCase().includes(query) ||
          leadEmail.includes(query) ||
          assigneeEmails.some((email) => email.includes(query))

        const matchesCloser =
          closerFilter.length === 0 ||
          (!!relatedLead?.closerId &&
            closerFilter.includes(relatedLead.closerId))

        const taskEndAt = task.endAt ? new Date(task.endAt) : null
        const isOverdue =
          task.assignees.some((a) => a.status === "OVERDUE") ||
          (!!taskEndAt && taskEndAt.getTime() < nowReference.getTime())
        const priorityMatch = matchesPriority(task.isUrgent, isOverdue)

        if (!matchesSearch || !matchesCloser || !priorityMatch) {
          return
        }

        const rawStart = task.startAt || task.endAt || task.createdAt
        const startDate = new Date(rawStart)
        if (Number.isNaN(startDate.getTime())) return

        const startMinutes = getMinutesInTz(startDate, tz)
        const endDate = task.endAt ? new Date(task.endAt) : null
        const rawEndMinutes =
          endDate && !Number.isNaN(endDate.getTime())
            ? getMinutesInTz(endDate, tz)
            : startMinutes + 30
        const endMinutes = Math.max(
          startMinutes + 30,
          Math.min(rawEndMinutes, 24 * 60)
        )

        const allCompleted =
          task.assignees.length > 0 &&
          task.assignees.every((a) => a.status === "DONE")

        const variant: CalendarEventVariant = allCompleted
          ? "success"
          : isOverdue
            ? "danger"
            : task.isUrgent
              ? "warning"
              : "info"

        items.push({
          kind: "task",
          id: `task:${task.id}`,
          dateKey: formatLocalDateValue(startDate, tz),
          startMinutes,
          endMinutes,
          title: task.title || task.lead.name,
          timeLabel: formatIntimezone(startDate, "HH:mm", tz),
          variant,
          task,
        })
      })
    }

    return items.sort((a, b) => {
      if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey)
      if (a.startMinutes !== b.startMinutes) {
        return a.startMinutes - b.startMinutes
      }
      const priorityA =
        a.kind === "lead-event" ? getEventPriority(a.event.type) : 3
      const priorityB =
        b.kind === "lead-event" ? getEventPriority(b.event.type) : 3
      return priorityA - priorityB
    })
  }, [
    leadSearchFilter,
    sourceFilter,
    visibleCalendarEvents,
    attendeesByLead,
    closerFilter,
    meetingStatusFilter,
    getMeetingStatuses,
    isMeetingOverdue,
    nowReference,
    matchesPriority,
    tz,
    tasks,
    leadById,
  ])

  const itemsByDateKey = React.useMemo(() => {
    const map = new Map<string, CalendarDisplayItem[]>()
    for (const item of displayItems) {
      const list = map.get(item.dateKey)
      if (list) {
        list.push(item)
      } else {
        map.set(item.dateKey, [item])
      }
    }
    return map
  }, [displayItems])

  const goToToday = React.useCallback(() => {
    const now = nowInTz(tz)
    onAnchorDateChange(now)
    setSelectedDateKey(formatLocalDateValue(now, tz))
  }, [tz, onAnchorDateChange])

  const goToPrevious = React.useCallback(() => {
    if (viewMode === "month") {
      onAnchorDateChange(addMonthsInTz(anchorDate, -1, tz))
      return
    }
    const delta = viewMode === "week" ? -7 : -1
    const next = addDaysInTz(anchorDate, delta, tz)
    onAnchorDateChange(next)
    setSelectedDateKey(formatLocalDateValue(next, tz))
  }, [viewMode, anchorDate, tz, onAnchorDateChange])

  const goToNext = React.useCallback(() => {
    if (viewMode === "month") {
      onAnchorDateChange(addMonthsInTz(anchorDate, 1, tz))
      return
    }
    const delta = viewMode === "week" ? 7 : 1
    const next = addDaysInTz(anchorDate, delta, tz)
    onAnchorDateChange(next)
    setSelectedDateKey(formatLocalDateValue(next, tz))
  }, [viewMode, anchorDate, tz, onAnchorDateChange])

  const handleSetSelectedDateKey = React.useCallback(
    (dateKey: string) => {
      setSelectedDateKey(dateKey)
      // Use local noon so anchorDate stays on the selected calendar day/month in all timezones.
      const parsed = parseDateKeyAndTimeToUtc(dateKey, "12:00", tz)
      if (!Number.isNaN(parsed.getTime())) {
        onAnchorDateChange(parsed)
      }
    },
    [tz, onAnchorDateChange]
  )

  const clearFilters = React.useCallback(() => {
    setLeadSearchFilter("")
    setCloserFilter([])
    setSourceFilter(["meetings", "tasks"])
    setPriorityFilter([])
    setMeetingStatusFilter([])
  }, [])

  return {
    viewMode,
    anchorDate,
    selectedDateKey,
    todayKey,
    tz,
    isLoading,
    tasksLoading,
    attendeesLoading,
    leadSearchFilter,
    closerFilter,
    sourceFilter,
    priorityFilter,
    meetingStatusFilter,
    closerOptions,
    closersById,
    displayItems,
    itemsByDateKey,
    attendeesByLead,
    meetingHealdSavingId,
    meetingPresenceConfirmSavingId,
    canToggleMeetingHeald,
    setViewMode,
    setAnchorDate: onAnchorDateChange,
    setSelectedDateKey: handleSetSelectedDateKey,
    goToToday,
    goToPrevious,
    goToNext,
    setLeadSearchFilter,
    setCloserFilter,
    setSourceFilter,
    setPriorityFilter,
    setMeetingStatusFilter,
    clearFilters,
    refreshTasks,
    fetchAttendeesForLead,
    canConfirmPresenceForLead,
    handleToggleMeetingHeald,
    handleConfirmMeetingPresence,
    handleMarkNoShow,
    handleCancelSchedule,
    findLeadForTask,
  }
}
