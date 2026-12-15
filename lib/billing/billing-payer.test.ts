import { describe, expect, it } from "bun:test"
import { firstInvalidBillingPayerField, parseBillingPayer, validateBillingPayer } from "./billing-payer"

const payer = {
  name: "Master E2E",
  email: "master@example.com",
  cellphone: "11999998888",
  taxId: "12345678909",
}

describe("dados do pagador", () => {
  it("aceita CPF válido e rejeita documento ausente ou inválido", () => {
    expect(validateBillingPayer(payer)).toEqual({})
    expect(validateBillingPayer({ ...payer, taxId: "" }).taxId).toBe("Informe um CPF ou CNPJ válido.")
    expect(validateBillingPayer({ ...payer, taxId: "11111111111" }).taxId).toBe(
      "Informe um CPF ou CNPJ válido.",
    )
    expect(firstInvalidBillingPayerField(validateBillingPayer({ ...payer, taxId: "" }))).toBe("taxId")
  })

  it("aceita CNPJ válido", () => {
    expect(validateBillingPayer({ ...payer, taxId: "11222333000181" })).toEqual({})
  })

  it("rejeita nome, e-mail e telefone incompletos", () => {
    expect(validateBillingPayer({ ...payer, name: " ", email: "inválido", cellphone: "123" })).toEqual({
      name: "Informe o nome completo.",
      email: "Informe um e-mail válido.",
      cellphone: "Informe um telefone válido.",
    })
  })

  it("normaliza payloads não confiáveis sem lançar erro", () => {
    expect(parseBillingPayer(null)).toEqual({ name: "", email: "", taxId: "", cellphone: "" })
    expect(parseBillingPayer({ name: "Conta", email: 7 })).toEqual({
      name: "Conta",
      email: "",
      taxId: "",
      cellphone: "",
    })
  })
})
