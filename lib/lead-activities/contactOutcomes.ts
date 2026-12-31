export type ContactType = "call" | "whatsapp" | "email" | "meeting" | "visit" | "missed"

export type ContactOutcome = { value: string; label: string }

const MEETING_OUTCOMES: ContactOutcome[] = [
  { value: "attended", label: "Compareceu" },
  { value: "no_show", label: "Faltou" },
  { value: "rescheduled", label: "Remarcou" },
]

export const OUTCOMES_BY_TYPE: Record<ContactType, ContactOutcome[]> = {
  call: [
    { value: "answered", label: "Atendeu" },
    { value: "no_answer", label: "Não atendeu" },
    { value: "voicemail", label: "Caixa postal" },
    { value: "callback", label: "Ligará de volta" },
  ],
  whatsapp: [
    { value: "replied", label: "Respondeu" },
    { value: "seen_no_reply", label: "Viu sem responder" },
    { value: "not_delivered", label: "Não entregue" },
  ],
  email: [
    { value: "opened", label: "Abriu" },
    { value: "not_opened", label: "Não abriu" },
    { value: "replied", label: "Respondeu" },
  ],
  meeting: MEETING_OUTCOMES,
  visit: MEETING_OUTCOMES,
  missed: [],
}

export function outcomeLabel(type: string, outcome: string | null | undefined): string | null {
  if (!outcome) return null
  const options = OUTCOMES_BY_TYPE[type as ContactType] ?? []
  return options.find((option) => option.value === outcome)?.label ?? outcome
}
