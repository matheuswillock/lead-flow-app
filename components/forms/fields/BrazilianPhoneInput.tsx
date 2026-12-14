"use client"

import { PhoneInput } from "@/components/reui/phone-input"
import {
  getCountryCallingCode,
  type CountryCode,
} from "libphonenumber-js/min"
import { createPhoneContact, type PhoneContact } from "@/lib/phone-contact"

type BrazilianPhoneInputProps = Omit<
  React.ComponentProps<typeof PhoneInput>,
  "value" | "onChange" | "defaultCountry" | "countries" | "onCountryChange"
> & {
  value?: string | null
  country?: CountryCode
  onChange: (digits: string) => void
  onCountryChange?: (country: CountryCode) => void
  onPhoneContactChange?: (contact: PhoneContact | null) => void
  inputRef?: React.Ref<HTMLInputElement>
}

export function BrazilianPhoneInput({
  value,
  country = "BR",
  onChange,
  onCountryChange,
  onPhoneContactChange,
  ...props
}: BrazilianPhoneInputProps) {
  const callingCode = getCountryCallingCode(country)
  const contact = createPhoneContact(value, country)
  const digits = value?.replace(/\D/g, "")

  return (
    <PhoneInput
      {...props}
      defaultCountry={country}
      initialValueFormat="national"
      limitMaxLength
      value={
        contact?.phoneE164 ??
        (value?.trim().startsWith("+")
          ? value
          : digits
            ? `+${callingCode}${digits}`
            : undefined)
      }
      onCountryChange={(nextCountry) => {
        if (nextCountry) onCountryChange?.(nextCountry)
      }}
      onChange={(phone) => {
        const nextContact = createPhoneContact(phone, country)
        const phoneDigits = phone?.replace(/\D/g, "") ?? ""
        onChange(
          nextContact?.phone ??
            (phoneDigits.startsWith(callingCode)
              ? phoneDigits.slice(callingCode.length)
              : phoneDigits),
        )
        onPhoneContactChange?.(nextContact)
      }}
    />
  )
}
