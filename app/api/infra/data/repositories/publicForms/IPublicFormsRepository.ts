import type {
  Lead,
  Prisma,
  PublicForm,
  PublicFormApprovalStatus,
  PublicFormMetricType,
  PublicFormPublication,
  PublicFormSettings,
  PublicFormStatus,
  PublicFormSubmission,
  UserRole,
} from "@prisma/client"
import type { PublicFormDraftInput, PublicFormListFilters } from "@/lib/public-forms/types"
import type { GroupedMetricEvent } from "@/lib/public-forms/metric-event-aggregation"
import type { MetricEventAggregationFilter } from "./MetricEventAggregationSql"
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context"

export const publicFormDetailSelect = {
  id: true,
  teamId: true,
  publicId: true,
  name: true,
  description: true,
  status: true,
  approvalStatus: true,
  assignedSdrId: true,
  managedByBackofficeUserId: true,
  coverTitle: true,
  coverDescription: true,
  coverBadge: true,
  coverHighlights: true,
  ctaLabel: true,
  successTitle: true,
  successDescription: true,
  successActions: true,
  thankYouPages: true,
  defaultThankYouPageId: true,
  useDefaultTheme: true,
  backgroundColor: true,
  textColor: true,
  lineColor: true,
  accentColor: true,
  buttonTextColor: true,
  inputBackgroundColor: true,
  schedulingEnabled: true,
  meetingDurationMinutes: true,
  schedulingMessage: true,
  formKind: true,
  leadCaptureDisabled: true,
  emailCampaignTrackingEnabled: true,
  reviewComment: true,
  reviewedAt: true,
  createdAt: true,
  updatedAt: true,
  assignedSdr: { select: { id: true, fullName: true, email: true } },
  eligibleClosers: {
    select: {
      profileId: true,
      profile: { select: { id: true, fullName: true, email: true } },
    },
  },
  questions: {
    where: { deletedAt: null },
    orderBy: { position: "asc" as const },
    select: {
      id: true,
      type: true,
      title: true,
      description: true,
      placeholder: true,
      required: true,
      scoreWeight: true,
      config: true,
      mappingTarget: true,
      mappingKey: true,
      options: {
        orderBy: { position: "asc" as const },
        select: { id: true, label: true, value: true, score: true, scorePolarity: true },
      },
    },
  },
  rules: {
    select: {
      id: true,
      sourceQuestionId: true,
      targetQuestionId: true,
      targetThankYouPageId: true,
      operator: true,
      comparisonValue: true,
      action: true,
      elseAction: true,
    },
  },
  scoreBands: {
    orderBy: { position: "asc" as const },
    select: {
      id: true,
      label: true,
      summary: true,
      minScore: true,
      maxScore: true,
    },
  },
  publications: {
    orderBy: { version: "desc" as const },
    take: 20,
    select: { id: true, version: true, publishedAt: true, endedAt: true },
  },
  _count: { select: { submissions: true } },
} satisfies Prisma.PublicFormSelect

export type PublicFormDetailRecord = Prisma.PublicFormGetPayload<{
  select: typeof publicFormDetailSelect
}>

export type PublicFormListItemRecord = Prisma.PublicFormGetPayload<{
  select: {
    id: true
    name: true
    publicId: true
    status: true
    approvalStatus: true
    assignedSdrId: true
    managedByBackofficeUserId: true
    emailCampaignTrackingEnabled: true
    updatedAt: true
    assignedSdr: { select: { id: true; fullName: true } }
    _count: { select: { submissions: true } }
    publications: { select: { id: true; version: true } }
  }
}>

export type PublicFormPublishedOption = Pick<PublicForm, "id" | "name" | "publicId" | "status">

/**
 * Dados mínimos para reconstruir uma entrega de submissão que foi persistida,
 * mas não obteve aceite da fila nem do outbox de publicação.
 */
export type PendingPublicFormSubmissionDispatch = {
  id: string
  publicationId: string
  eventId: string | null
  requestKey: string
  visitorSessionId: string | null
  score: number
  scoreBandLabel: string | null
  origin: Prisma.JsonValue | null
  thankYouPageId: string | null
  scheduledMeetingStartsAt: Date | null
  snapshot: Prisma.JsonValue
  answers: Array<{
    questionId: string | null
    value: Prisma.JsonValue
    questionSnapshot: Prisma.JsonValue
  }>
}

export type PublicFormPublishedSnapshot = {
  publicationId: string
  version: number
  snapshot: Prisma.JsonValue
  teamId?: string
}

export type PublicFormSubmissionContext = {
  id: string
  name: string
  publicId: string
  teamId: string
  assignedSdrId: string | null
  emailCampaignTrackingEnabled: boolean
  assignedSdr: { email: string | null } | null
  team: { master: { id: string; supabaseId: string | null; timezone: string | null } }
}

export type PublicFormCompletedMetricEvent = {
  formId: string
  publicationId: string
  questionId?: string | null
  questionSnapshot?: Prisma.InputJsonValue | null
  visitorSessionId: string
  eventType: PublicFormMetricType
  eventKey: string
  eventId?: string | null
  schemaVersion?: number | null
  occurredAt?: Date | null
  origin: Prisma.InputJsonValue
}

export type PublicFormCompleteSubmissionInput<
  TMetricEvent extends PublicFormCompletedMetricEvent = PublicFormCompletedMetricEvent,
> = {
  submissionId: string
  leadId?: string | null
  processingAlerts?: string | null
  answers: Array<{
    questionId: string
    value: Prisma.InputJsonValue
    questionSnapshot: Prisma.InputJsonValue
  }>
  activityBody?: string
  activityPayload?: Prisma.InputJsonValue
  metricEvents: TMetricEvent[]
}

export interface IPublicFormsRepository {
  listPublishedOptions(teamId: string): Promise<PublicFormPublishedOption[]>
  /**
   * publicIds (dentre os informados) cujo formulário pertence ao time —
   * usado pela troca de host dos links de formulário no disparo (Frente C).
   */
  findPublicIdsOwnedByTeam(teamId: string, publicIds: string[]): Promise<string[]>
  list(
    teamId: string,
    filters: PublicFormListFilters,
  ): Promise<{
    items: PublicFormListItemRecord[]
    total: number
    page: number
    pageSize: number
    totalPages: number
  }>
  findDetailByTeamAndId(teamId: string, id: string): Promise<PublicFormDetailRecord | null>
  findIdByTeamAndId(teamId: string, id: string): Promise<{ id: string } | null>
  findTeamMembersForAssignees(
    teamId: string,
    profileIds: string[],
  ): Promise<Array<{ profileId: string; functions: import("@prisma/client").UserFunction[] }>>
  createWithDraft(
    teamId: string,
    createdById: string,
    input: PublicFormDraftInput,
  ): Promise<PublicFormDetailRecord>
  updateWithDraft(id: string, input: PublicFormDraftInput): Promise<PublicFormDetailRecord>
  transition(
    id: string,
    input: {
      status?: PublicFormStatus
      approvalStatus?: PublicFormApprovalStatus
      reviewedById?: string
      reviewComment?: string | null
    },
  ): Promise<PublicForm>
  publish(
    formId: string,
    publishedById: string,
    version: number,
    snapshot: Prisma.InputJsonValue,
  ): Promise<PublicFormPublication>
  getSettings(teamId: string): Promise<PublicFormSettings>
  updateSettings(
    teamId: string,
    input: {
      approvalRequired: boolean
      approverRoles: UserRole[]
      defaultBackgroundColor: string
      defaultTextColor: string
      defaultLineColor: string
      defaultAccentColor: string
      defaultButtonTextColor: string
      defaultInputBackgroundColor: string
    },
  ): Promise<PublicFormSettings>
  findPublishedByPublicId(publicId: string): Promise<PublicFormPublishedSnapshot | null>
  /** Acesso master do time dono do formulário: controlador exibido na política de privacidade. */
  findFormController(
    teamId: string,
  ): Promise<{ fullName: string | null; cpfCnpj: string | null; email: string } | null>
  findPublicationById(id: string): Promise<PublicFormPublishedSnapshot | null>
  findTeamIdByPublicId(publicId: string): Promise<string | null>
  /**
   * Publicações do form (versão desc, inclusive `endedAt` preenchido).
   * Primeira cujo snapshot.questions[].id contém o questionId.
   */
  findPublicationContainingQuestion(
    formId: string,
    questionId: string,
  ): Promise<PublicFormPublishedSnapshot | null>
  /**
   * Mesma ideia para o conjunto de respostas (todas as ids ⊆ snapshot).
   * Prefere a mais nova que cubra o conjunto — se o vigente cobrir, usa o vigente.
   */
  findPublicationContainingQuestions(
    formId: string,
    questionIds: string[],
  ): Promise<PublicFormPublishedSnapshot | null>
  findLatestSessionSubmissionOnForm(
    formId: string,
    visitorSessionId: string,
  ): Promise<PublicFormSubmission | null>
  findLatestSessionSubmissionForPublication(
    publicationId: string,
    visitorSessionId: string,
  ): Promise<PublicFormSubmission | null>
  attachLeadIdToSessionSubmission(
    formId: string,
    visitorSessionId: string,
    leadId: string,
  ): Promise<PublicFormSubmission | null>
  findAvailabilityTeamContext(formId: string): Promise<{
    teamId: string
    team: { master: { timezone: string | null } }
  } | null>
  /**
   * Checagem contra a tabela viva `PublicFormQuestion` — o snapshot congelado
   * da publicação (usado para validar `matchedQuestion` em `recordMetric`)
   * pode conter um `questionId` que já foi apagado/substituído depois que o
   * form foi editado, mesmo com a publicação vigente ainda sendo a mesma.
   * Usado para evitar depender só do catch de P2003 em `upsertMetricEvent`
   * como rede de segurança.
   */
  questionExists(id: string): Promise<boolean>
  upsertMetricEvent(input: {
    formId: string
    publicationId: string
    questionId?: string | null
    /**
     * Cópia congelada da pergunta (do `snapshot` da publicação vigente no
     * momento do evento), mesmo padrão de `PublicFormAnswer.questionSnapshot`.
     * Preserva a rastreabilidade do evento mesmo se a pergunta viva
     * (`PublicFormQuestion`) for editada/removida depois — `questionId` é só
     * um FK best-effort para join em analytics "ao vivo".
     */
    questionSnapshot?: Prisma.InputJsonValue | null
    visitorSessionId: string
    eventType: PublicFormMetricType
    eventKey: string
    origin: Prisma.InputJsonValue
  }): Promise<void>
  findAnalyticsPublications(
    teamId: string,
    id: string,
  ): Promise<Array<{
    id: string
    version: number
    publishedAt: Date
    endedAt: Date | null
    snapshot: Prisma.JsonValue
  }> | null>
  /** Agregado no Postgres: cada linha já é contagem de sessões únicas. */
  groupMetricEvents(filter: MetricEventAggregationFilter): Promise<GroupedMetricEvent[]>
  countDistinctSessionsByEventType(
    filter: MetricEventAggregationFilter,
  ): Promise<Record<string, number>>
  countDistinctCompletedLeads(
    formId: string,
    options?: { publicationId?: string; from?: Date; to?: Date },
  ): Promise<number>
  /** SPEC 40 E2/DA2: descartes por motivo, em sessões distintas. */
  countDiscardedLeadsByReason(
    formId: string,
    where?: Prisma.PublicFormMetricEventWhereInput,
  ): Promise<Record<string, number>>
  listFormViewOrigins(
    where: Prisma.PublicFormMetricEventWhereInput,
  ): Promise<Array<{ origin: Prisma.JsonValue | null; visitorSessionId: string }>>
  listFormConversionTotals(
    teamId: string,
    options?: { from?: Date; to?: Date },
  ): Promise<Array<{ formId: string; name: string; viewed: number; completed: number }>>
  listLeadSubmissions(teamId: string, leadId: string): Promise<unknown[]>
  copyLeadSubmissionsOnTeamTransfer(params: {
    leadId: string
    sourceTeamId: string
    targetTeamId: string
  }): Promise<{ copied: number; skipped: number }>
  findSubmissionByRequestKey(requestKey: string): Promise<PublicFormSubmission | null>
  findLeadForSubmission(submissionId: string): Promise<Lead | null>
  /**
   * Relógio do aceite da submissão. O processamento em background pode rodar
   * horas ou dias depois (fila travada); é este par que datam os eventos de
   * conversão, nunca o `new Date()` do worker.
   */
  findSubmissionAcceptedAt(
    submissionId: string,
  ): Promise<{ createdAt: Date; dispatchAcceptedAt: Date | null } | null>
  /**
   * SPEC 40 E2 × modo radar (review #1058). Grava `lead_discarded` **se, e
   * somente se**, a sessão continuar sem lead — verificação e escrita na mesma
   * transação, com `FOR UPDATE` sobre as submissões da sessão.
   *
   * Existe porque a compensação por `deleteMany` no gate C sozinha não fecha a
   * corrida — ela apaga o que já está gravado, mas nada impede a gravação de
   * chegar **depois**, e a mensagem da fila ainda pode estar em voo. Verificar
   * antes e gravar depois, em chamadas separadas, só encurta a janela.
   *
   * Devolve `false` quando a sessão já converteu e o evento foi descartado.
   */
  upsertDiscardMetricEventWhenSessionHasNoLead(input: {
    formId: string
    publicationId: string
    visitorSessionId: string
    eventKey: string
    eventId?: string | null
    schemaVersion?: number | null
    occurredAt?: Date | null
    origin: Prisma.InputJsonValue
  }): Promise<boolean>
  findCompletedSubmissionBySession(
    publicationId: string,
    visitorSessionId: string,
  ): Promise<PublicFormSubmission | null>
  findProgressSubmission(
    publicationId: string,
    visitorSessionId: string,
  ): Promise<PublicFormSubmission | null>
  listSubmissionAnswers(submissionId: string): Promise<Array<{ questionId: string; value: unknown }>>
  findFormsByIdsForTeam(
    teamId: string,
    formIds: string[],
  ): Promise<Array<{ id: string; name: string; publicId: string }>>
  createSubmission(data: {
    formId: string
    publicationId: string
    requestKey: string
    eventId?: string | null
    visitorSessionId?: string | null
    score?: number
    scoreBandLabel?: string | null
    origin: Prisma.InputJsonValue
    completionStatus?: import("@prisma/client").PublicFormCompletionStatus
    thankYouPageId?: string | null
    scheduledMeetingStartsAt?: Date | null
    meetingSlotReservationId?: string | null
    scheduledCloserId?: string | null
    scheduledDurationMinutes?: number | null
    submitRequestedAt: Date
  }): Promise<PublicFormSubmission>
  upsertProgressSubmission(data: {
    formId: string
    publicationId: string
    visitorSessionId: string
    requestKey: string
    origin: Prisma.InputJsonValue
    completionStatus: import("@prisma/client").PublicFormCompletionStatus
    leadId?: string | null
    answers: Array<{
      questionId: string
      value: Prisma.InputJsonValue
      questionSnapshot: Prisma.InputJsonValue
      answeredAt?: Date | null
      sourceEventId?: string | null
      mappingKey?: string | null
    }>
  }): Promise<PublicFormSubmission>
  findFormSubmissionContext(formId: string): Promise<PublicFormSubmissionContext>
  findCloserGoogleConnection(closerId: string): Promise<{
    googleConnection: {
      accessToken: string | null
      refreshToken: string | null
      tokenExpiresAt: Date | null
      revokedAt: Date | null
    } | null
  } | null>
  /**
   * Claim atômico do create de lead por submissão (SPEC 40 — corrida do
   * `/progress`, ver `lib/public-forms/lead-sync-claim.ts`). `true` quando
   * este processamento reivindicou a submissão (nenhum outro havia
   * reivindicado ainda); `false` quando outro processamento concorrente já
   * reivindicou primeiro.
   */
  claimSubmissionForLeadSync(submissionId: string): Promise<boolean>
  /** Só leads vivos — casar com a lixeira vaza conversão (SPEC 40 E5/DA3). */
  findLeadCandidates(
    teamId: string,
    email: string,
    phone: string,
    normalizedPhone: string,
  ): Promise<Lead[]>
  /** Só a lixeira: a unique `Lead(teamId, email)` inclui soft-deletados. */
  findDeletedLeadCandidates(
    teamId: string,
    email: string,
    phone: string,
    normalizedPhone: string,
  ): Promise<Lead[]>
  updateLead(leadId: string, data: Prisma.LeadUncheckedUpdateInput, audit: LeadAuditContext): Promise<Lead>
  findCustomFieldDefinitionId(teamId: string, key: string): Promise<string | null>
  upsertLeadCustomFieldValue(
    leadId: string,
    definitionId: string,
    value: Prisma.InputJsonValue,
    audit: LeadAuditContext,
  ): Promise<void>
  finalizeProgressSubmission(
    submissionId: string,
    data: {
      requestKey: string
      eventId?: string | null
      score: number
      scoreBandLabel?: string | null
      origin: Prisma.InputJsonValue
      visitorSessionId?: string | null
      thankYouPageId?: string | null
      scheduledMeetingStartsAt?: Date | null
      meetingSlotReservationId?: string | null
      scheduledCloserId?: string | null
      scheduledDurationMinutes?: number | null
      submitRequestedAt: Date
    },
  ): Promise<{ id: string; eventId: string | null }>
  attachMeetingSlotReservation(input: {
    submissionId: string
    reservationId: string
    closerId: string
    durationMinutes: number
    startsAt: Date
  }): Promise<void>
  /**
   * Devolve os eventos que **de fato** foram persistidos (review #1058). O lote
   * de entrada pode encolher: se o gate C anexou o lead no meio da corrida, o
   * `lead_discarded` cai aqui dentro. Quem chama precisa enfileirar este
   * retorno, não o lote original — publicar um evento que a transação recusou
   * faria o consumer regravá-lo por fora.
   *
   * Genérico porque são os **mesmos objetos**, só que menos: quem passa um
   * evento com campos a mais (`radarOrigin`, por exemplo) recebe de volta com
   * eles intactos, sem precisar recasar por `eventKey`.
   */
  completeSubmission<TMetricEvent extends PublicFormCompletedMetricEvent>(
    input: PublicFormCompleteSubmissionInput<TMetricEvent>,
    audit: LeadAuditContext,
  ): Promise<TMetricEvent[]>
  persistSubmissionAnswers(
    submissionId: string,
    answers: Array<{
      questionId: string
      value: Prisma.InputJsonValue
      questionSnapshot: Prisma.InputJsonValue
    }>,
  ): Promise<void>
  markSubmissionFailed(submissionId: string, errorMessage: string): Promise<void>
  /**
   * Claim atômico para retry de background: só falhas ou `processing` stale.
   * Retorna true se este caller ficou com o claim.
   */
  claimSubmissionForRetry(input: {
    submissionId: string
    publicationId: string
    staleBefore: Date
    submitRequestedAt: Date
  }): Promise<boolean>
  markSubmissionDispatchAccepted(submissionId: string): Promise<void>
  markSubmissionDispatchDeferred(submissionId: string, errorMessage: string): Promise<void>
  claimPendingSubmissionDispatches(input: {
    limit: number
    leaseUntil: Date
  }): Promise<PendingPublicFormSubmissionDispatch[]>
  findCampaignContactListIds(teamId: string, campaignId: string): Promise<string[]>
  findEmailContactCustomFields(
    email: string,
    listIds: string[],
  ): Promise<Prisma.JsonValue | null>
  findRadarPhoneByEmail(teamId: string, normalizedEmail: string): Promise<string | null>
  findLeadActivityByEmailLogAttribution(input: {
    leadId: string
    body: string
    emailLogId: string
  }): Promise<{ id: string } | null>
  createLeadActivityNote(input: {
    leadId: string
    body: string
    payload: Prisma.InputJsonValue
  }, audit: LeadAuditContext): Promise<void>
  findCompletedSubmissionsWithAnswersByLeadId(input: {
    teamId: string
    leadId: string
    take?: number
  }): Promise<
    Array<{
      id: string
      formId: string
      score: number
      scoreBandLabel: string | null
      submittedAt: Date | null
      createdAt: Date
      form: { name: string }
      answers: Array<{ value: Prisma.JsonValue; questionSnapshot: Prisma.JsonValue }>
    }>
  >
  listTemplatesForTeam(teamId: string): Promise<PublicFormTemplateListItem[]>
  findTemplateForTeam(
    teamId: string,
    slug: string,
  ): Promise<PublicFormTemplateDetailRecord | null>
}

export type PublicFormTemplateListItem = {
  id: string
  slug: string
  name: string
  description: string | null
  formKind: string
  sortOrder: number
}

export type PublicFormTemplateDetailRecord = PublicFormTemplateListItem & {
  draft: Prisma.JsonValue
}
