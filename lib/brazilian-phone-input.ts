import { normalizeLeadPhoneDigits } from "@/lib/masks"

export function toBrazilianPhoneInputValue(value: string | null | undefined): string | undefined {
  const digits = normalizeLeadPhoneDigits(value ?? "")
  return digits ? `+55${digits}` : undefined
}

export function fromBrazilianPhoneInputValue(value: string | undefined): string {
  return (value?.startsWith("+55") ? value.slice(3) : value ?? "").replace(/\D/g, "").slice(0, 11)
}
