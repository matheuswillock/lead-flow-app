import { describe, expect, it } from "bun:test"
import {
  sanitizeDialerErrorMessage,
  scrubDialerSensitiveText,
} from "./error-sanitizer"

describe("dialer error sanitizer", () => {
  it("removes vendor names, domains, urls and tokens", () => {
    const raw =
      "Erro na 3C Plus (empresa.3c.plus) usando token 3cs_abcdef123456 em https://empresa.3c.plus/api/v1/me"
    const scrubbed = scrubDialerSensitiveText(raw)

    expect(scrubbed).not.toMatch(/3c\s*plus|3c\.plus|3cs_|https:\/\//i)
    expect(scrubbed).toContain("discadora")
  })

  it("returns friendly neutral PT-BR messages for known HTTP statuses", () => {
    expect(sanitizeDialerErrorMessage("Unauthorized", 401)).toContain("autenticar na discadora")
    expect(sanitizeDialerErrorMessage("Not found", 404)).toContain("não encontrado na discadora")
    expect(sanitizeDialerErrorMessage("Too many requests", 429)).toContain("limite de requisições")
    expect(sanitizeDialerErrorMessage("Server down", 503)).toContain("temporariamente indisponível")
  })
})
