import { isValidCNPJ, isValidCPF } from "@/lib/masks"

export type BillingPayer = {
  name: string
  email: string
  taxId: string
  cellphone: string
}

export type BillingPayerErrors = Partial<Record<keyof BillingPayer, string>>

export function parseBillingPayer(value: unknown): BillingPayer {
  if (!value || typeof value !== "object") return { name: "", email: "", taxId: "", cellphone: "" }
  const candidate = value as Record<string, unknown>
  return {
    name: typeof candidate.name === "string" ? candidate.name : "",
    email: typeof candidate.email === "string" ? candidate.email : "",
    taxId: typeof candidate.taxId === "string" ? candidate.taxId : "",
    cellphone: typeof candidate.cellphone === "string" ? candidate.cellphone : "",
  }
}

export function validateBillingPayer(payer: BillingPayer): BillingPayerErrors {
  const errors: BillingPayerErrors = {}
  const taxId = payer.taxId.replace(/\D/g, "")
  const phone = payer.cellphone.replace(/\D/g, "")

  if (payer.name.trim().length < 2) errors.name = "Informe o nome completo."
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payer.email.trim())) errors.email = "Informe um e-mail válido."
  if (phone.length < 10 || phone.length > 11) errors.cellphone = "Informe um telefone válido."
  if (!(taxId.length === 11 ? isValidCPF(taxId) : taxId.length === 14 && isValidCNPJ(taxId))) {
    errors.taxId = "Informe um CPF ou CNPJ válido."
  }

  return errors
}

export function firstInvalidBillingPayerField(errors: BillingPayerErrors): keyof BillingPayer | null {
  return (["name", "email", "cellphone", "taxId"] as const).find((field) => errors[field]) ?? null
}
