import { describe, expect, it } from "bun:test"
import { normalizePhone, normalizePhoneToE164 } from "./normalize-phone"

describe("normalizePhone", () => {
  it("adds Brazil's country code to a local phone", () => {
    expect(normalizePhone("(11) 98765-4321")).toBe("5511987654321")
  })

  it("preserves an explicit international country code", () => {
    expect(normalizePhone("+1 202-555-0101")).toBe("12025550101")
  })

  it("returns E.164 for a Brazilian local number", () => {
    expect(normalizePhoneToE164("(11) 98765-4321")).toBe("+5511987654321")
  })

  it("preserves explicit international numbers and rejects invalid values", () => {
    expect(normalizePhoneToE164("+1 202-555-0101")).toBe("+12025550101")
    expect(normalizePhoneToE164("not a phone")).toBeNull()
  })
})
