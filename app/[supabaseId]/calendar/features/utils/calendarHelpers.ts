import type { Lead } from "@/app/[supabaseId]/board/features/context/BoardTypes"
import {
  addDaysInTz,
  endOfMonthInTz,
  formatIntimezone,
  formatLocalDateValue,
  parseDateKeyToUtc,
  startOfMonthInTz,
} from "@/lib/dates"
import type { CalendarEventVariant } from "../context/CalendarTypes"
import type { AttendeeRole, ScheduleAttendee } from "../services/ICalendarService"

const ROLE_ORDER: AttendeeRole[] = ["closer", "sdr", "lead", "extra"]

export function getCalendarWindowFromMonth(
  month: Date,
  tz?: string
): { start: Date; end: Date } {
  const monthStart = tz
    ? startOfMonthInTz(month, tz)
    : new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1, 0, 0, 0, 0))
  const monthEnd = tz
    ? endOfMonthInTz(month, tz)
    : new Date(
        Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0, 23, 59, 59, 999)
      )
  const start = new Date(monthStart)
  start.setUTCDate(start.getUTCDate() - 7)
  const end = new Date(monthEnd)
  end.setUTCDate(end.getUTCDate() + 7)
  return { start, end }
}

export function getCalendarDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`
}

export type CalendarDayCell = {
  date: Date
  dateKey: string
  dayNumber: number
  isCurrentMonth: boolean
}

function getWeekdayIndexSun0(date: Date, tz: string): number {
  // date-fns/format "e" returns 1..7 starting on Monday or Sunday depending on locale,
  // so use Intl.DateTimeFormat weekday in English short to guarantee 0=Sun..6=Sat.
  const short = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "short",
  }).format(date)
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  }
  return map[short] ?? 0
}

export function getMonthGridDays(anchorDate: Date, tz: string): CalendarDayCell[] {
  const monthStart = startOfMonthInTz(anchorDate, tz)
  const targetMonthKey = formatIntimezone(monthStart, "yyyy-MM", tz)
  const firstWeekday = getWeekdayIndexSun0(monthStart, tz)
  const gridStart = addDaysInTz(monthStart, -firstWeekday, tz)

  // Determine if we need 5 weeks (35 days) or 6 weeks (42 days)
  const daysIn35 = addDaysInTz(gridStart, 35, tz)
  const needsSixWeeks = formatIntimezone(daysIn35, "yyyy-MM", tz) === targetMonthKey
  const totalCells = needsSixWeeks ? 42 : 35

  const cells: CalendarDayCell[] = []
  for (let i = 0; i < totalCells; i++) {
    const cellDate = addDaysInTz(gridStart, i, tz)
    const dateKey = formatLocalDateValue(cellDate, tz)
    const cellMonthKey = formatIntimezone(cellDate, "yyyy-MM", tz)
    const dayNumber = Number(formatIntimezone(cellDate, "d", tz))
    cells.push({
      date: cellDate,
      dateKey,
      dayNumber,
      isCurrentMonth: cellMonthKey === targetMonthKey,
    })
  }
  return cells
}

export function getWeekGridDays(anchorDate: Date, tz: string): CalendarDayCell[] {
  const anchorKey = formatLocalDateValue(anchorDate, tz)
  const anchorNoon = parseDateKeyToUtc(anchorKey, tz)
  const weekday = getWeekdayIndexSun0(anchorNoon, tz)
  const weekStart = addDaysInTz(anchorNoon, -weekday, tz)
  const anchorMonthKey = formatIntimezone(anchorNoon, "yyyy-MM", tz)

  const cells: CalendarDayCell[] = []
  for (let i = 0; i < 7; i++) {
    const cellDate = addDaysInTz(weekStart, i, tz)
    const dateKey = formatLocalDateValue(cellDate, tz)
    const cellMonthKey = formatIntimezone(cellDate, "yyyy-MM", tz)
    const dayNumber = Number(formatIntimezone(cellDate, "d", tz))
    cells.push({
      date: cellDate,
      dateKey,
      dayNumber,
      isCurrentMonth: cellMonthKey === anchorMonthKey,
    })
  }
  return cells
}

export function getWeekOfMonthNumber(date: Date, tz: string): number {
  const dayOfMonth = Number(formatIntimezone(date, "d", tz))
  const monthStart = startOfMonthInTz(date, tz)
  const firstWeekday = getWeekdayIndexSun0(monthStart, tz)
  return Math.ceil((dayOfMonth + firstWeekday) / 7)
}

export function getCloserLabel(lead: Lead, closersById: Map<string, string>) {
  return (
    lead.closer?.fullName ||
    lead.closer?.email ||
    (lead.closerId ? closersById.get(lead.closerId) : undefined) ||
    "Sem closer"
  )
}

export const EVENT_VARIANT_CLASSES: Record<
  CalendarEventVariant,
  { pill: string; dot: string; block: string }
> = {
  primary: {
    pill: "border-primary/35 bg-primary/10 text-foreground hover:bg-primary/15",
    dot: "bg-primary",
    block: "border-primary/40 bg-primary/10 text-foreground hover:bg-primary/15",
  },
  info: {
    pill: "border-semantic-info-border bg-semantic-info-surface text-foreground hover:opacity-90",
    dot: "bg-semantic-info",
    block: "border-semantic-info-border bg-semantic-info-surface text-foreground hover:opacity-95",
  },
  success: {
    pill: "border-semantic-success-border bg-semantic-success-surface text-foreground hover:opacity-90",
    dot: "bg-semantic-success",
    block: "border-semantic-success-border bg-semantic-success-surface text-foreground hover:opacity-95",
  },
  warning: {
    pill: "border-semantic-warning-border bg-semantic-warning-surface text-foreground hover:opacity-90",
    dot: "bg-semantic-warning",
    block: "border-semantic-warning-border bg-semantic-warning-surface text-foreground hover:opacity-95",
  },
  danger: {
    pill: "border-semantic-danger-border bg-semantic-danger-surface text-foreground hover:opacity-90",
    dot: "bg-semantic-danger",
    block: "border-semantic-danger-border bg-semantic-danger-surface text-foreground hover:opacity-95",
  },
  neutral: {
    pill: "border-border bg-muted text-muted-foreground hover:bg-muted/80",
    dot: "bg-muted-foreground",
    block: "border-border bg-muted/80 text-muted-foreground hover:bg-muted",
  },
}

const normalizeEmail = (value?: string | null) => value?.toLowerCase().trim() ?? ""

const toSafeResponseStatus = (
  status: unknown
): ScheduleAttendee["responseStatus"] => {
  if (status === "accepted") return "accepted"
  if (status === "declined") return "declined"
  if (status === "tentative") return "tentative"
  return "needsAction"
}

export const buildFallbackAttendees = (lead: Lead): ScheduleAttendee[] => {
  const roleMap = new Map<string, AttendeeRole>()

  const closerEmail = normalizeEmail(lead.closer?.email)
  const sdrEmail = normalizeEmail(lead.assignee?.email)
  const leadEmail = normalizeEmail(lead.email)

  if (closerEmail) roleMap.set(closerEmail, "closer")
  if (sdrEmail && sdrEmail !== closerEmail) roleMap.set(sdrEmail, "sdr")
  if (leadEmail) roleMap.set(leadEmail, "lead")

  return Array.from(roleMap.entries()).map(([email, role]) => ({
    email,
    displayName: null,
    role,
    responseStatus: "needsAction",
  }))
}

export const mergeAttendeesWithFallback = (
  lead: Lead,
  attendeesFromApi: unknown
): ScheduleAttendee[] => {
  const merged = new Map<string, ScheduleAttendee>()

  for (const attendee of buildFallbackAttendees(lead)) {
    merged.set(attendee.email, attendee)
  }

  if (Array.isArray(attendeesFromApi)) {
    for (const rawAttendee of attendeesFromApi) {
      const attendee = rawAttendee as Partial<ScheduleAttendee>
      const email = normalizeEmail(attendee.email)
      if (!email) continue

      const existing = merged.get(email)
      const role = attendee.role ?? existing?.role ?? "extra"

      merged.set(email, {
        email,
        displayName: attendee.displayName ?? existing?.displayName ?? null,
        role,
        responseStatus: toSafeResponseStatus(attendee.responseStatus),
      })
    }
  }

  return Array.from(merged.values()).sort(
    (a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)
  )
}
