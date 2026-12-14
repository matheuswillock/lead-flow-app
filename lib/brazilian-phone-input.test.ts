import { describe, expect, it } from "bun:test"
import { fromBrazilianPhoneInputValue, toBrazilianPhoneInputValue } from "./brazilian-phone-input"

describe("BrazilianPhoneInput values", () => {
  it("keeps the original local digits when rendering and editing", () => {
    expect(toBrazilianPhoneInputValue("(11) 99999-8888")).toBe("+5511999998888")
    expect(fromBrazilianPhoneInputValue("+5511999998888")).toBe("11999998888")
    expect(fromBrazilianPhoneInputValue("+55119999988887")).toBe("11999998888")
    expect(fromBrazilianPhoneInputValue("+551")).toBe("1")
    expect(fromBrazilianPhoneInputValue("+55")).toBe("")
    expect(toBrazilianPhoneInputValue("")).toBeUndefined()
  })
})
