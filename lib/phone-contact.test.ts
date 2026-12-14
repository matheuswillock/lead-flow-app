import { describe, expect, it } from "bun:test"
import { createPhoneContact, isPhoneCountryCode, phoneContactFields } from "./phone-contact"

describe("createPhoneContact", () => {
  it("accepts supported ISO country codes only", () => {
    expect(isPhoneCountryCode("US")).toBe(true)
    expect(isPhoneCountryCode("ZZ")).toBe(false)
  })

  it("keeps the local number and adds Brazilian country and E.164 values", () => {
    expect(createPhoneContact("(11) 98765-4321", "BR")).toEqual({
      phone: "11987654321",
      phoneCountry: "BR",
      phoneE164: "+5511987654321",
    })
  })

  it("does not duplicate the country calling code", () => {
    expect(createPhoneContact("+55 11 98765 4321", "BR")).toEqual({
      phone: "11987654321",
      phoneCountry: "BR",
      phoneE164: "+5511987654321",
    })
  })

  it("detects the country from an international number", () => {
    expect(createPhoneContact("+1 202-555-0123")).toEqual({
      phone: "2025550123",
      phoneCountry: "US",
      phoneE164: "+12025550123",
    })
  })

  it("returns null when the number cannot be parsed for the selected country", () => {
    expect(createPhoneContact("123", "BR")).toBeNull()
  })

  it("keeps the selected country while leaving E.164 empty for an incomplete number", () => {
    expect(phoneContactFields("123", "BR")).toEqual({
      phoneCountry: "BR",
      phoneE164: null,
    })
  })
})
