import type {
  DialerOperatorCallHistoryItem,
  DialerOperatorScheduleItem,
  DialerOperatorWorkBreakInterval,
} from "./DialerOperatorTypes"

function extractArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>
    if (Array.isArray(obj.data)) return obj.data
    if (Array.isArray(obj.items)) return obj.items
  }
  return []
}

function asStr(value: unknown): string {
  return typeof value === "string" ? value : typeof value === "number" ? String(value) : ""
}

function asNum(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

export function mapWorkBreakIntervals(raw: unknown): DialerOperatorWorkBreakInterval[] {
  return extractArray(raw)
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null
      const r = entry as Record<string, unknown>
      const id = asNum(r.id)
      if (!id) return null
      return {
        id,
        name: asStr(r.name) || `Intervalo #${id}`,
        minutes: asNum(r.minutes),
      }
    })
    .filter((item): item is DialerOperatorWorkBreakInterval => item !== null)
}

export function mapAgentSchedules(raw: unknown): DialerOperatorScheduleItem[] {
  return extractArray(raw)
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null
      const r = entry as Record<string, unknown>
      const mailing = (r.mailing as Record<string, unknown> | undefined) ?? {}
      const mailingData = (mailing.data as Record<string, unknown> | undefined) ?? {}
      const phone = asStr(r.phone) || asStr(r.number) || asStr(mailing.phone)
      return {
        id: (r.id as string | number) ?? `${phone}-${asStr(r.date)}`,
        scheduledAt:
          asStr(r.date) || asStr(r.scheduled_to) || asStr(r.schedule_date) || asStr(r.datetime),
        contactName:
          asStr(mailingData.nome) ||
          asStr(mailingData.name) ||
          asStr(r.name) ||
          asStr(mailing.identifier) ||
          asStr(r.identifier) ||
          "Contato",
        phone,
        note: asStr(r.note) || asStr(r.observation) || null,
      }
    })
    .filter((item): item is DialerOperatorScheduleItem => item !== null)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
}

export function mapAgentCalls(raw: unknown): DialerOperatorCallHistoryItem[] {
  return extractArray(raw)
    .map((entry, idx) => {
      if (!entry || typeof entry !== "object") return null
      const r = entry as Record<string, unknown>
      const qual =
        r.qualification && typeof r.qualification === "object"
          ? (r.qualification as Record<string, unknown>)
          : null
      const qualName = qual ? asStr(qual.name) : asStr(r.qualification) || null
      const mailingData =
        r.mailing_data && typeof r.mailing_data === "object"
          ? (r.mailing_data as Record<string, unknown>)
          : null
      const innerData =
        mailingData?.data && typeof mailingData.data === "object"
          ? (mailingData.data as Record<string, unknown>)
          : null

      const isConversion =
        qual?.conversion === true ||
        /reuni[aã]o agendada|agendou reuni/i.test(qualName ?? "")
      const isDmc =
        qual?.dmc === true ||
        qual?.is_dmc === true ||
        r.dmc === true ||
        (Boolean(qualName) &&
          !/caixa postal|n[aã]o atend|ocupad|inv[aá]lid|inexist|errad|sil[eê]ncio|mudo/i.test(
            qualName ?? "",
          ))

      return {
        id: asStr(r.id) || asStr(r.telephony_id) || `call-${idx}`,
        phone: asStr(r.number) || asStr(r.phone),
        identifier:
          asStr(mailingData?.identifier) ||
          asStr(r.identifier) ||
          asStr(innerData?.nome) ||
          null,
        protocol: asStr(r.telephony_id) || asStr(r.protocol) || asStr(r.id) || null,
        qualificationName: qualName || null,
        qualificationColor: qual ? asStr(qual.color) || null : null,
        isDmc,
        isConversion,
        speakingSeconds: asNum(r.speaking_time ?? r.speaking_with_agent_time ?? r.speakingSeconds),
        occurredAt: asStr(r.call_date) || asStr(r.created_at) || asStr(r.date),
      }
    })
    .filter((item): item is DialerOperatorCallHistoryItem => item !== null)
}
