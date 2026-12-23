import { Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type { DeletedLeadHistory, DeletedLeadHistorySchedule } from "./ILeadDeletionRepository"

const PERSON_SELECT = { select: { fullName: true, email: true } } as const

type PersonLike = { fullName: string | null; email: string | null } | null | undefined

function nameOf(person: PersonLike): string | null {
  return person?.fullName?.trim() || person?.email || null
}

/**
 * O que existe no próprio lead e a auditoria não cobre: a criação de atividades (o trigger só grava edição
 * e exclusão delas) e tudo que é anterior à auditoria, como a criação do lead e o agendamento.
 */
export async function getDeletedLeadHistory(input: {
  leadId: string
  teamId: string | null
}): Promise<DeletedLeadHistory | null> {
  const lead = await prisma.lead.findFirst({
    where: { id: input.leadId, deletedAt: { not: null }, ...(input.teamId ? { teamId: input.teamId } : {}) },
    select: {
      createdAt: true,
      creator: PERSON_SELECT,
      LeadsSchedule: true,
      activities: {
        orderBy: { createdAt: "desc" },
        select: { id: true, type: true, body: true, payload: true, createdAt: true, author: PERSON_SELECT },
      },
    },
  })
  if (lead) {
    return {
      createdAt: lead.createdAt,
      creatorName: nameOf(lead.creator),
      schedules: lead.LeadsSchedule.map(toHistorySchedule),
      activities: lead.activities.map((activity) => ({
        id: activity.id,
        type: historyActivityType(activity),
        body: activity.body,
        createdAt: activity.createdAt,
        authorName: nameOf(activity.author),
      })),
    }
  }
  return input.teamId ? null : getBackofficeHistory(input.leadId)
}

async function getBackofficeHistory(leadId: string): Promise<DeletedLeadHistory | null> {
  const lead = await prisma.backofficeLead.findFirst({
    where: { id: leadId, deletedAt: { not: null }, purgeAfter: { not: null } },
    select: { createdAt: true, creator: PERSON_SELECT, schedules: true },
  })
  if (!lead) return null
  return {
    createdAt: lead.createdAt,
    creatorName: nameOf(lead.creator),
    schedules: lead.schedules.map(toHistorySchedule),
    activities: [],
  }
}

const SCHEDULE_NOTE = /^(Agendamento|Reagendamento)/

/** O CRM registra agendar e reagendar como comentário; a marca é `payload.kind` ou, nos antigos, o início do texto. */
function historyActivityType(activity: { type: string; body: string | null; payload: unknown }): string {
  const { type, body, payload } = activity
  const kind = typeof payload === "object" && payload !== null ? (payload as { kind?: unknown }).kind : null
  const isSchedule = type === "note" && (kind === "schedule" || SCHEDULE_NOTE.test(body ?? ""))
  return isSchedule ? "schedule" : type
}

function toHistorySchedule(schedule: DeletedLeadHistorySchedule): DeletedLeadHistorySchedule {
  const { id, date, meetingTitle, meetingLink, meetingType, notes, extraGuests, createdAt } = schedule
  return { id, date, meetingTitle, meetingLink, meetingType, notes, extraGuests, createdAt }
}

/** Nome de pessoas, times e tags citados na trilha. Id sem nome (já apagado) fica fora do mapa. */
export async function findAuditReferenceNames(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  const list = Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))
  const rows = await prisma.$queryRaw<Array<{ id: string; name: string | null }>>`
    SELECT p.id::text AS id, COALESCE(p."fullName", p.email) AS name
      FROM corretor_studio_profiles p WHERE p.id IN (${list})
    UNION ALL
    SELECT u.id::text, COALESCE(p."fullName", p.email)
      FROM backoffice_users u JOIN corretor_studio_profiles p ON p.id = u."profileId" WHERE u.id IN (${list})
    UNION ALL
    SELECT t.id::text, t.name FROM corretor_studio_teams t WHERE t.id IN (${list})
    UNION ALL
    SELECT g.id::text, g.name FROM corretor_studio_lead_tags g WHERE g.id IN (${list})`
  return new Map(rows.flatMap((row) => (row.name ? [[row.id, row.name] as const] : [])))
}
