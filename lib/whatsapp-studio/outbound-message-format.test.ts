import { describe, expect, it } from "bun:test"
import {
  extractOperatorFirstName,
  formatOutboundOperatorText,
} from "./outbound-message-format"

describe("outbound-message-format", () => {
  it("extracts only the first name of the operator", () => {
    expect(extractOperatorFirstName("Guilherme Silva")).toBe("Guilherme")
    expect(extractOperatorFirstName("  Maria   Eduarda  ")).toBe("Maria")
    expect(extractOperatorFirstName("")).toBeNull()
    expect(extractOperatorFirstName(null)).toBeNull()
  })

  it("prepends WhatsApp bold first-name prefix without duplicating it", () => {
    expect(formatOutboundOperatorText("Olá, tudo bem?", "Guilherme Silva")).toBe(
      "*Guilherme:*\nOlá, tudo bem?",
    )
    expect(formatOutboundOperatorText("*Guilherme:*\nOlá", "Guilherme Silva")).toBe(
      "*Guilherme:*\nOlá",
    )
    expect(formatOutboundOperatorText("Olá", null)).toBe("Olá")
  })
})
