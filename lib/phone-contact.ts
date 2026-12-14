import {
  getCountryCallingCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
  type CountryCode as Country,
} from "libphonenumber-js/min"

export type PhoneContact = {
  phone: string
  phoneCountry: Country
  phoneE164: string
}

export function isPhoneCountryCode(value: string): value is Country {
  return isSupportedCountry(value)
}

export function phoneContactFields(value: string | null | undefined, country?: Country) {
  const contact = createPhoneContact(value, country)
  return {
    phoneCountry: contact?.phoneCountry ?? country ?? null,
    phoneE164: contact?.phoneE164 ?? null,
  }
}

export function createPhoneContact(
  value: string | null | undefined,
  country?: Country,
): PhoneContact | null {
  const input = value?.trim()
  if (!input) return null

  try {
    const digits = input.replace(/\D/g, "")
    const callingCode = country ? getCountryCallingCode(country) : undefined
    const isAlreadyInternational =
      input.startsWith("+") ||
      Boolean(callingCode && digits.startsWith(callingCode) && digits.length > 11)
    const parsed = parsePhoneNumberFromString(
      isAlreadyInternational ? `+${digits}` : input,
      country,
    )

    if (!parsed?.isPossible() || !parsed.country) return null

    return {
      phone: parsed.nationalNumber,
      phoneCountry: parsed.country,
      phoneE164: parsed.number,
    }
  } catch {
    return null
  }
}
