"use client"

import { useMemo, useState } from "react"
import { BoardProvider } from "@/app/[supabaseId]/board/features/context/BoardContext"
import { useUserContext } from "@/app/context/UserContext"
import { SubscriptionGuard } from "@/components/subscription-guard"
import { CalendarProvider } from "../context/CalendarContext"
import { getCalendarWindowFromMonth } from "../utils/calendarHelpers"
import { CalendarContainer } from "./CalendarContainer"

export function CalendarPageContainer() {
  const [anchorDate, setAnchorDate] = useState(() => new Date())
  const calendarWindow = useMemo(
    () => getCalendarWindowFromMonth(anchorDate),
    [anchorDate]
  )
  const { hasActiveSubscription, isLoading, userRole } = useUserContext()

  return (
    <BoardProvider calendarWindow={calendarWindow}>
      <CalendarProvider
        anchorDate={anchorDate}
        onAnchorDateChange={setAnchorDate}
      >
        <SubscriptionGuard
          hasActiveSubscription={hasActiveSubscription}
          isLoading={isLoading}
          userRole={userRole ?? undefined}
        >
          <CalendarContainer />
        </SubscriptionGuard>
      </CalendarProvider>
    </BoardProvider>
  )
}
