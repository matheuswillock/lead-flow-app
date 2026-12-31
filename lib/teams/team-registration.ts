import { z } from "zod"
import { isRegistrationPhone } from "@/lib/masks"

export const REGISTRATION_LINK_TTL_DAYS = 7
/** Teto de pedidos em aberto por link: um link vazado não enche a lista do gestor. */
export const MAX_PENDING_REQUESTS_PER_LINK = 100

export function registrationLinkPath(token: string): string {
  return `/cadastro/${token}`
}

export function registrationLinkExpiration(now: Date): Date {
  return new Date(now.getTime() + REGISTRATION_LINK_TTL_DAYS * 24 * 60 * 60 * 1000)
}

export function isRegistrationLinkActive(
  link: { expiresAt: Date; canceledAt: Date | null },
  now: Date
): boolean {
  return !link.canceledAt && link.expiresAt.getTime() > now.getTime()
}

export const personDataSchema = z.object({
  name: z
    .string()
    .trim()
    .max(100, "Nome muito longo.")
    .refine((name) => name.split(/\s+/).filter(Boolean).length >= 2, "Informe nome e sobrenome."),
  phone: z.string().trim().refine(isRegistrationPhone, "Informe o telefone com DDD."),
  email: z.string().trim().toLowerCase().max(254, "E-mail muito longo.").email("Informe um e-mail válido."),
})

export type PersonData = z.infer<typeof personDataSchema>
export type PersonDataErrors = Partial<Record<keyof PersonData, string>>

/** Primeiro erro de cada campo, para mostrar ao lado do campo certo. */
export function validatePersonData(data: PersonData): PersonDataErrors {
  const parsed = personDataSchema.safeParse(data)
  if (parsed.success) return {}
  const { fieldErrors } = z.flattenError(parsed.error)
  return Object.fromEntries(
    Object.entries(fieldErrors).flatMap(([field, messages]) => (messages?.[0] ? [[field, messages[0]]] : []))
  )
}
