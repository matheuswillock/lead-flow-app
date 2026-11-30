"use client"

import * as React from "react"
import { calendarService } from "../services/CalendarService"
import { useCalendarHook } from "./CalendarHook"
import type { ICalendarContext } from "./CalendarTypes"

const CalendarContext = React.createContext<ICalendarContext | undefined>(
  undefined
)

export function CalendarProvider({
  children,
  anchorDate,
  onAnchorDateChange,
}: {
  children: React.ReactNode
  anchorDate: Date
  onAnchorDateChange: (nextDate: Date) => void
}) {
  const value = useCalendarHook(calendarService, anchorDate, onAnchorDateChange)

  return (
    <CalendarContext.Provider value={value}>
      {children}
    </CalendarContext.Provider>
  )
}

export function useCalendarContext(): ICalendarContext {
  const ctx = React.useContext(CalendarContext)
  if (!ctx) {
    throw new Error("useCalendarContext must be used within CalendarProvider")
  }
  return ctx
}
