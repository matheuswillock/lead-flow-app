import { describe, expect, it } from "bun:test"
import { getInitials } from "./initials"

describe("getInitials", () => {
  it("usa as iniciais das duas primeiras palavras, no máximo 2 letras", () => {
    expect(getInitials("Bruno SDR Avatares")).toBe("BS")
    expect(getInitials("Maria Souza")).toBe("MS")
    expect(getInitials("  ana   clara  de   lima ")).toBe("AC")
  })

  it("nome de uma palavra usa as 2 primeiras letras", () => {
    expect(getInitials("Fernanda")).toBe("FE")
    expect(getInitials("X")).toBe("X")
  })

  it("sem nome devolve o fallback", () => {
    expect(getInitials(null)).toBe("LF")
    expect(getInitials("   ", "??")).toBe("??")
    expect(getInitials(undefined)).toBe("LF")
  })
})
