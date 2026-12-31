import { describe, expect, it } from "bun:test"
import { isPauseActive, latestPause, msUntilPauseEnds } from "./pauseState"

const UNTIL = "2026-12-22T15:10:00.000Z"
const BEFORE = Date.parse("2026-12-22T15:09:00.000Z")
const AT = Date.parse(UNTIL)
const AFTER = Date.parse("2026-12-22T15:11:00.000Z")

describe("isPauseActive", () => {
  it("vale até o horário de liberação e deixa de valer depois", () => {
    expect(isPauseActive(UNTIL, BEFORE)).toBe(true)
    expect(isPauseActive(UNTIL, AT)).toBe(false)
    expect(isPauseActive(UNTIL, AFTER)).toBe(false)
  })

  it("sem pausa nunca vale", () => {
    expect(isPauseActive(null, BEFORE)).toBe(false)
  })
})

describe("msUntilPauseEnds", () => {
  it("tempo restante até a liberação", () => {
    expect(msUntilPauseEnds(UNTIL, BEFORE)).toBe(60_000)
  })

  it("já passou: zero, nunca negativo", () => {
    expect(msUntilPauseEnds(UNTIL, AFTER)).toBe(0)
  })
})

describe("latestPause", () => {
  it("fica com a pausa que termina mais tarde (lista e resposta 429)", () => {
    const later = "2026-12-22T15:20:00.000Z"
    expect(latestPause(UNTIL, later)).toBe(later)
    expect(latestPause(later, UNTIL)).toBe(later)
  })

  it("aceita ausência de um dos lados", () => {
    expect(latestPause(null, UNTIL)).toBe(UNTIL)
    expect(latestPause(UNTIL, null)).toBe(UNTIL)
    expect(latestPause(null, null)).toBeNull()
  })
})
