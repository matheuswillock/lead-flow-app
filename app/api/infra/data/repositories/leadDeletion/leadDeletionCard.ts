import { prisma } from "@/app/api/infra/data/prisma"
import type { DeletedLeadCard, DeletedLeadCardFields } from "@/lib/leads/deleted-lead-card"
import {
  questionTitle,
  toCardActivityPayload,
  toCardAnswerText,
  toCardCustomFieldValue,
  toCardPerson,
  toCardQuoteSummary,
} from "./deletedLeadCardMapper"

const PERSON_SELECT = { select: { fullName: true, email: true, profileIconUrl: true } } as const

type CardInput = { leadId: string; teamId: string | null }

/**
 * Card completo de um lead que está na lixeira. Com `teamId`, só lead desse time; sem ele (backoffice),
 * lead de qualquer time ou do próprio backoffice. Lead ativo não é devolvido por aqui.
 */
export async function getDeletedLeadCard(input: CardInput): Promise<DeletedLeadCard | null> {
  const studio = await getStudioCard(input)
  if (studio || input.teamId) return studio
  return getBackofficeCard(input.leadId)
}

async function findStudioLead({ leadId, teamId }: CardInput) {
  return prisma.lead.findFirst({
    where: { id: leadId, deletedAt: { not: null }, ...(teamId ? { teamId } : {}) },
    select: {
      id: true,
      leadCode: true,
      name: true,
      status: true,
      originChannel: true,
      createdAt: true,
      meetingHeald: true,
      meetingPresenceConfirmed: true,
      isTransfer: true,
      meetingDate: true,
      meetingTitle: true,
      meetingNotes: true,
      meetingLink: true,
      meetingType: true,
      meetingDurationMinutes: true,
      phone: true,
      email: true,
      cnpj: true,
      razaoSocial: true,
      age: true,
      isReferral: true,
      referrerName: true,
      referrerPhone: true,
      currentHealthPlan: true,
      currentValue: true,
      referenceHospital: true,
      currentTreatment: true,
      notes: true,
      followUpAt: true,
      followUpNotes: true,
      lossReason: true,
      lossReasonDetails: true,
      ticket: true,
      contractDueDate: true,
      soldPlan: true,
      assignee: PERSON_SELECT,
      closer: PERSON_SELECT,
      LeadsSchedule: {
        orderBy: { date: "desc" },
        select: {
          id: true,
          date: true,
          meetingTitle: true,
          notes: true,
          meetingLink: true,
          meetingType: true,
          meetingDurationMinutes: true,
          extraGuests: true,
          noShowCount: true,
        },
      },
      LeadFinalized: {
        orderBy: { finalizedDateAt: "desc" },
        select: {
          id: true,
          finalizedDateAt: true,
          startDateAt: true,
          amount: true,
          operadora: true,
          productName: true,
          notes: true,
        },
      },
      tagAssignments: { select: { tag: { select: { id: true, name: true, color: true, sortOrder: true } } } },
      attachments: {
        orderBy: { uploadedAt: "desc" },
        select: { id: true, fileName: true, fileType: true, fileSize: true, fileUrl: true, uploadedAt: true },
      },
      customFieldValues: { select: { value: true, definition: { select: { label: true, displayOrder: true } } } },
      documentRequests: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          message: true,
          createdAt: true,
          items: { orderBy: { createdAt: "asc" }, select: { id: true, name: true, isRequired: true, uploadedAt: true } },
        },
      },
      planQuotes: { orderBy: { createdAt: "desc" }, select: { id: true, nome: true, resumo: true, createdAt: true } },
      publicFormSubmissions: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          createdAt: true,
          submittedAt: true,
          form: { select: { name: true } },
          answers: { orderBy: { createdAt: "asc" }, select: { id: true, value: true, questionSnapshot: true } },
        },
      },
      activities: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          type: true,
          body: true,
          payload: true,
          createdAt: true,
          outcome: true,
          duration: true,
          contactDate: true,
          contactTime: true,
          author: PERSON_SELECT,
        },
      },
    },
  })
}

type StudioLead = NonNullable<Awaited<ReturnType<typeof findStudioLead>>>

async function getStudioCard(input: CardInput): Promise<DeletedLeadCard | null> {
  const lead = await findStudioLead(input)
  if (!lead) return null
  const interview = await prisma.leadAdministratorInterview.findUnique({ where: { leadId: lead.id } })
  const canOpenFiles = input.teamId !== null

  return {
    id: lead.id,
    kind: "studio",
    leadCode: lead.leadCode,
    name: lead.name,
    status: lead.status,
    origin: lead.originChannel,
    createdAt: lead.createdAt.toISOString(),
    sdr: toCardPerson(lead.assignee),
    closer: toCardPerson(lead.closer),
    fields: studioFields(lead),
    customFields: [...lead.customFieldValues]
      .sort((a, b) => a.definition.displayOrder - b.definition.displayOrder)
      .map((field) => ({ label: field.definition.label, value: toCardCustomFieldValue(field.value) })),
    meeting: {
      held: lead.meetingHeald,
      presenceConfirmed: lead.meetingPresenceConfirmed,
      isPreSchedule: lead.isTransfer,
    },
    schedules: studioSchedules(lead),
    tags: lead.tagAssignments
      .map(({ tag }) => tag)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ id, name, color }) => ({ id, name, color })),
    attachments: lead.attachments.map((file) => ({
      id: file.id,
      fileName: file.fileName,
      fileType: file.fileType,
      fileSize: file.fileSize,
      uploadedAt: file.uploadedAt.toISOString(),
      url: canOpenFiles ? file.fileUrl : null,
    })),
    documentRequests: lead.documentRequests.map((request) => ({
      id: request.id,
      message: request.message,
      createdAt: request.createdAt.toISOString(),
      items: request.items.map((item) => ({
        id: item.id,
        name: item.name,
        isRequired: item.isRequired,
        received: item.uploadedAt !== null,
      })),
    })),
    interview: interview
      ? {
          scheduledAt: interview.scheduledAt.toISOString(),
          administratorName: interview.administratorName,
          notes: interview.notes,
        }
      : null,
    contracts: lead.LeadFinalized.map((contract) => ({
      id: contract.id,
      finalizedAt: contract.finalizedDateAt.toISOString(),
      startsAt: contract.startDateAt.toISOString(),
      amount: Number(contract.amount),
      operator: contract.operadora,
      productName: contract.productName,
      notes: contract.notes,
    })),
    quotes: lead.planQuotes.map((quote) => ({
      id: quote.id,
      name: quote.nome,
      createdAt: quote.createdAt.toISOString(),
      ...toCardQuoteSummary(quote.resumo),
    })),
    forms: lead.publicFormSubmissions.map((submission) => ({
      id: submission.id,
      name: submission.form.name,
      sentAt: (submission.submittedAt ?? submission.createdAt).toISOString(),
      answers: submission.answers.map((answer) => ({
        id: answer.id,
        question: questionTitle(answer.questionSnapshot),
        value: toCardAnswerText(answer.value),
      })),
    })),
    activities: lead.activities.map((activity) => ({
      id: activity.id,
      type: activity.type,
      body: activity.body,
      payload: toCardActivityPayload(activity.payload),
      createdAt: activity.createdAt.toISOString(),
      outcome: activity.outcome,
      durationMinutes: activity.duration,
      contactDate: activity.contactDate?.toISOString().slice(0, 10) ?? null,
      contactTime: activity.contactTime,
      author: toCardPerson(activity.author),
    })),
  }
}

function studioFields(lead: StudioLead): DeletedLeadCardFields {
  return {
    phone: lead.phone,
    email: lead.email,
    document: lead.cnpj,
    companyName: lead.razaoSocial,
    ages: lead.age,
    isReferral: lead.isReferral === true,
    referrerName: lead.referrerName,
    referrerPhone: lead.referrerPhone,
    currentHealthPlan: lead.currentHealthPlan,
    currentValue: lead.currentValue === null ? null : Number(lead.currentValue),
    referenceHospital: lead.referenceHospital,
    currentTreatment: lead.currentTreatment,
    notes: lead.notes,
    followUpAt: lead.followUpAt?.toISOString() ?? null,
    followUpNotes: lead.followUpNotes,
    lossReason: lead.lossReason,
    lossReasonDetails: lead.lossReasonDetails,
    ticket: lead.ticket === null ? null : Number(lead.ticket),
    contractDueDate: lead.contractDueDate?.toISOString() ?? null,
    soldPlan: lead.soldPlan,
  }
}

/** O pré-agendamento fica só no lead, sem linha de agendamento: também precisa aparecer. */
function studioSchedules(lead: StudioLead): DeletedLeadCard["schedules"] {
  if (lead.LeadsSchedule.length === 0 && lead.meetingDate) {
    return [
      {
        id: `${lead.id}-meeting`,
        date: lead.meetingDate.toISOString(),
        title: lead.meetingTitle,
        notes: lead.meetingNotes,
        link: lead.meetingLink,
        type: lead.meetingType,
        durationMinutes: lead.meetingDurationMinutes,
        extraGuests: [],
        noShowCount: 0,
        canceled: false,
        cancelReason: null,
      },
    ]
  }
  return lead.LeadsSchedule.map((schedule) => ({
    id: schedule.id,
    date: schedule.date.toISOString(),
    title: schedule.meetingTitle,
    notes: schedule.notes,
    link: schedule.meetingLink,
    type: schedule.meetingType,
    durationMinutes: schedule.meetingDurationMinutes,
    extraGuests: schedule.extraGuests,
    noShowCount: schedule.noShowCount,
    canceled: false,
    cancelReason: null,
  }))
}

const NO_STUDIO_FIELDS: DeletedLeadCardFields = {
  phone: null,
  email: null,
  document: null,
  companyName: null,
  ages: null,
  isReferral: false,
  referrerName: null,
  referrerPhone: null,
  currentHealthPlan: null,
  currentValue: null,
  referenceHospital: null,
  currentTreatment: null,
  notes: null,
  followUpAt: null,
  followUpNotes: null,
  lossReason: null,
  lossReasonDetails: null,
  ticket: null,
  contractDueDate: null,
  soldPlan: null,
}

/** Lead do backoffice. Sem `purgeAfter` ele já foi anonimizado e não existe mais na lixeira. */
async function getBackofficeCard(leadId: string): Promise<DeletedLeadCard | null> {
  const lead = await prisma.backofficeLead.findFirst({
    where: { id: leadId, deletedAt: { not: null }, purgeAfter: { not: null } },
    select: {
      id: true,
      name: true,
      status: true,
      origin: true,
      createdAt: true,
      phone: true,
      email: true,
      cpfCnpj: true,
      notes: true,
      qualificationLeadOrganization: true,
      qualificationAvgUsers: true,
      qualificationProfileFit: true,
      sdrBackofficeUser: { select: { profile: PERSON_SELECT } },
      closerBackofficeUser: { select: { profile: PERSON_SELECT } },
      schedules: {
        orderBy: { date: "desc" },
        select: {
          id: true,
          date: true,
          meetingTitle: true,
          notes: true,
          meetingLink: true,
          meetingType: true,
          extraGuests: true,
          isCanceled: true,
          cancelReason: true,
        },
      },
    },
  })
  if (!lead) return null

  return {
    id: lead.id,
    kind: "backoffice",
    leadCode: null,
    name: lead.name,
    status: lead.status,
    origin: lead.origin,
    createdAt: lead.createdAt.toISOString(),
    sdr: toCardPerson(lead.sdrBackofficeUser?.profile),
    closer: toCardPerson(lead.closerBackofficeUser?.profile),
    fields: {
      ...NO_STUDIO_FIELDS,
      phone: lead.phone,
      email: lead.email,
      document: lead.cpfCnpj,
      companyName: lead.qualificationLeadOrganization,
      notes: lead.notes,
    },
    customFields: [
      { label: "Quantidade de usuários", value: lead.qualificationAvgUsers },
      { label: "Perfil", value: lead.qualificationProfileFit },
    ].filter((field) => field.value !== null),
    meeting: { held: null, presenceConfirmed: false, isPreSchedule: false },
    schedules: lead.schedules.map((schedule) => ({
      id: schedule.id,
      date: schedule.date.toISOString(),
      title: schedule.meetingTitle,
      notes: schedule.notes,
      link: schedule.meetingLink,
      type: schedule.meetingType,
      durationMinutes: null,
      extraGuests: schedule.extraGuests,
      noShowCount: 0,
      canceled: schedule.isCanceled,
      cancelReason: schedule.cancelReason,
    })),
    tags: [],
    attachments: [],
    documentRequests: [],
    interview: null,
    contracts: [],
    quotes: [],
    forms: [],
    activities: [],
  }
}
