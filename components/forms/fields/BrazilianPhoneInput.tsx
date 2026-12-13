"use client"

import { PhoneInput } from "@/components/reui/phone-input"
import {
  fromBrazilianPhoneInputValue,
  toBrazilianPhoneInputValue,
} from "@/lib/brazilian-phone-input"

type BrazilianPhoneInputProps = Omit<
  React.ComponentProps<typeof PhoneInput>,
  "value" | "onChange" | "defaultCountry" | "countries"
> & {
  value?: string | null
  onChange: (digits: string) => void
  inputRef?: React.Ref<HTMLInputElement>
}

export function BrazilianPhoneInput({ value, onChange, ...props }: BrazilianPhoneInputProps) {
  return (
    <PhoneInput
      {...props}
      defaultCountry="BR"
      countries={["BR"]}
      value={toBrazilianPhoneInputValue(value)}
      onChange={(phone) => onChange(fromBrazilianPhoneInputValue(phone))}
    />
  )
}
