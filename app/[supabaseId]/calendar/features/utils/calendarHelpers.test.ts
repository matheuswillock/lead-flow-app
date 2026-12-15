import { describe, expect, test } from "bun:test"
import { parseDateKeyAndTimeToUtc } from "@/lib/dates"
import {
  getCalendarWindowFromMonth,
  getMonthGridDays,
  getWeekGridDays,
  getWeekOfMonthNumber,
} from "./calendarHelpers"

describe("calendarHelpers", () => {
  const tz = "America/Sao_Paulo"

  test("getMonthGridDays gera grade completa de domingo a sábado para novembro 2026", () => {
    const anchor = new Date("2026-11-15T12:00:00.000Z")
    const days = getMonthGridDays(anchor, tz)

    // Nov 1, 2026 is Sunday -> 30 days fit in 5 rows (35 days)
    expect(days).toHaveLength(35)
    expect(days[0].dateKey).toBe("2026-11-01")
    expect(days[0].isCurrentMonth).toBe(true)
    expect(days[29].dateKey).toBe("2026-11-30")
    expect(days[29].isCurrentMonth).toBe(true)
    expect(days[30].dateKey).toBe("2026-12-01")
    expect(days[30].isCurrentMonth).toBe(false)
  })

  test("getWeekGridDays gera 7 dias de domingo a sábado contendo a data âncora", () => {
    const anchor = new Date("2026-11-30T15:00:00.000Z") // Monday Nov 30
    const days = getWeekGridDays(anchor, tz)

    expect(days).toHaveLength(7)
    expect(days[0].dateKey).toBe("2026-11-29")
    expect(days[1].dateKey).toBe("2026-11-30")
    expect(days[6].dateKey).toBe("2026-12-05")
  })

  test("getWeekOfMonthNumber calcula a semana correta do mês", () => {
    const nov30 = new Date("2026-11-30T15:00:00.000Z")
    expect(getWeekOfMonthNumber(nov30, tz)).toBe(5)
  })

  test("getCalendarWindowFromMonth mantém o mês exibido em fusos a leste de UTC", () => {
    const tokyoTz = "Asia/Tokyo"
    const nov1Noon = parseDateKeyAndTimeToUtc("2026-11-01", "12:00", tokyoTz)
    const { start, end } = getCalendarWindowFromMonth(nov1Noon, tokyoTz)

    expect(start.toISOString().slice(0, 10)).toBe("2026-10-24")
    expect(end.toISOString().slice(0, 10)).toBe("2026-12-07")
  })
})
