/** Card completo de um lead excluído, só para leitura. Mesmo formato para lead de estúdio e do backoffice. */

export type DeletedLeadCardPerson = { name: string; avatarUrl: string | null }

/** Dados do lead. Valor ausente é `null`; a tela mostra "—". */
export type DeletedLeadCardFields = {
  phone: string | null
  email: string | null
  document: string | null
  companyName: string | null
  ages: string | null
  isReferral: boolean
  referrerName: string | null
  referrerPhone: string | null
  currentHealthPlan: string | null
  currentValue: number | null
  referenceHospital: string | null
  currentTreatment: string | null
  notes: string | null
  followUpAt: string | null
  followUpNotes: string | null
  lossReason: string | null
  lossReasonDetails: string | null
  ticket: number | null
  contractDueDate: string | null
  soldPlan: string | null
}

export type DeletedLeadCardCustomField = { label: string; value: string | number | boolean | string[] | null }

export type DeletedLeadCardSchedule = {
  id: string
  date: string
  title: string | null
  notes: string | null
  link: string | null
  type: string | null
  durationMinutes: number | null
  extraGuests: string[]
  noShowCount: number
  canceled: boolean
  cancelReason: string | null
}

export type DeletedLeadCardMeeting = { held: "yes" | "no" | null; presenceConfirmed: boolean; isPreSchedule: boolean }

export type DeletedLeadCardAttachment = {
  id: string
  fileName: string
  fileType: string
  fileSize: number
  uploadedAt: string
  /** Só para quem é do time. No backoffice vem `null`: o suporte vê que o arquivo existe, sem abrir. */
  url: string | null
}

export type DeletedLeadCardDocumentRequest = {
  id: string
  message: string | null
  createdAt: string
  items: Array<{ id: string; name: string; isRequired: boolean; received: boolean }>
}

export type DeletedLeadCardInterview = { scheduledAt: string; administratorName: string | null; notes: string | null }

export type DeletedLeadCardContract = {
  id: string
  finalizedAt: string
  startsAt: string
  amount: number
  operator: string | null
  productName: string | null
  notes: string | null
}

export type DeletedLeadCardQuote = { id: string; name: string; createdAt: string; minPrice: number | null; lives: number | null }

export type DeletedLeadCardForm = {
  id: string
  name: string
  sentAt: string
  answers: Array<{ id: string; question: string; value: string }>
}

export type DeletedLeadCardActivity = {
  id: string
  type: string
  body: string | null
  payload: Record<string, unknown> | null
  createdAt: string
  outcome: string | null
  durationMinutes: number | null
  contactDate: string | null
  contactTime: string | null
  author: DeletedLeadCardPerson | null
}

export type DeletedLeadCard = {
  id: string
  kind: "studio" | "backoffice"
  leadCode: string | null
  name: string
  status: string | null
  origin: string | null
  createdAt: string
  sdr: DeletedLeadCardPerson | null
  closer: DeletedLeadCardPerson | null
  fields: DeletedLeadCardFields
  customFields: DeletedLeadCardCustomField[]
  meeting: DeletedLeadCardMeeting
  schedules: DeletedLeadCardSchedule[]
  tags: Array<{ id: string; name: string; color: string }>
  attachments: DeletedLeadCardAttachment[]
  documentRequests: DeletedLeadCardDocumentRequest[]
  interview: DeletedLeadCardInterview | null
  contracts: DeletedLeadCardContract[]
  quotes: DeletedLeadCardQuote[]
  forms: DeletedLeadCardForm[]
  activities: DeletedLeadCardActivity[]
}
