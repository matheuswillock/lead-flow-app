import type { DeletedLeadCardCustomField, DeletedLeadCardPerson } from "@/lib/leads/deleted-lead-card"

/** Chaves do payload de atividade que o card mostra. Token, link público e id de conversa ficam de fora. */
const ACTIVITY_PAYLOAD_KEYS = [
  "kind",
  "action",
  "quoteName",
  "uf",
  "vidas",
  "selecionados",
  "minPrice",
  "from",
  "to",
  "fromLabel",
  "toLabel",
  "title",
  "status",
  "isUrgent",
  "subject",
  "campaignName",
  "preview",
] as const

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

export function toCardActivityPayload(payload: unknown): Record<string, unknown> | null {
  const source = asRecord(payload)
  if (!source) return null
  const safe: Record<string, unknown> = {}
  for (const key of ACTIVITY_PAYLOAD_KEYS) {
    const value = source[key]
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") safe[key] = value
  }
  if (Array.isArray(source.assigneeMentions)) {
    safe.assigneeMentions = source.assigneeMentions
      .map((mention) => asRecord(mention)?.label)
      .filter((label): label is string => typeof label === "string")
      .map((label) => ({ label }))
  }
  return safe
}

type ProfileLike = { fullName: string | null; email: string | null; profileIconUrl: string | null }

export function toCardPerson(profile: ProfileLike | null | undefined): DeletedLeadCardPerson | null {
  if (!profile) return null
  return { name: profile.fullName?.trim() || profile.email || "Usuário", avatarUrl: profile.profileIconUrl }
}

/** Resposta de formulário em texto. Objeto sem forma conhecida vira a lista dos seus valores, nunca JSON cru. */
export function toCardAnswerText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—"
  if (typeof value === "boolean") return value ? "Sim" : "Não"
  if (Array.isArray(value)) return value.map(toCardAnswerText).join(", ") || "—"
  const record = asRecord(value)
  if (record) return toCardAnswerText(Object.values(record).filter((item) => item !== null && item !== ""))
  return String(value)
}

export function toCardCustomFieldValue(value: unknown): DeletedLeadCardCustomField["value"] {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string")
  return null
}

/** Resumo salvo da cotação: menor preço e número de vidas, quando existem. */
export function toCardQuoteSummary(summary: unknown): { minPrice: number | null; lives: number | null } {
  const record = asRecord(summary)
  return {
    minPrice: typeof record?.min === "number" ? record.min : null,
    lives: typeof record?.vidas === "number" ? record.vidas : null,
  }
}

export function questionTitle(snapshot: unknown): string {
  const title = asRecord(snapshot)?.title
  return typeof title === "string" && title.trim() ? title : "Pergunta"
}
