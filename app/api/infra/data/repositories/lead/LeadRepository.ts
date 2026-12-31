import { ILeadRepository, type LeadAuthorizationSnapshot, type LeadCreateRepositoryInput, type LeadDuplicateCandidateRecord, type LeadMergeTransactionInput, type LeadRecord, type LeadScheduleContext, type LeadUpdateRepositoryInput, type TransferToTeamSanitization } from "./ILeadRepository";
import { ActivityType, Lead, LeadStatus, Prisma } from "@prisma/client";
import { prisma } from "../../prisma";
import { buildStudioActivityData } from "@/lib/studio-feed-identity";
import { normalizeLeadPhoneDigits } from "@/lib/masks";
import { phoneContactFields } from "@/lib/phone-contact";
import type { Country } from "react-phone-number-input";
import type { LeadCloserForCalendar, LeadForAttendeesRoleMap } from "@/app/api/v1/leads/[id]/schedule/attendees/ScheduleAttendeesTypes";
import {
  buildCustomFieldWhereFilter,
  compareCustomFieldSortValues,
  type CustomFieldFilterInput,
  type CustomFieldSortInput,
} from "@/lib/leadCustomFields/customFieldQuery";
import { findManyByInChunks } from "@/lib/prisma/chunked-in-query";
import { setLeadAuditContext, withLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context";

// Statuses terminais não geram eventos de lead time no calendário.
const CALENDAR_TERMINAL_STATUSES: LeadStatus[] = [
  "contract_finalized",
  "opportunityLost",
  "disqualified",
  "operator_denied",
];

// Margem para trás no statusEnteredAt: o vencimento de lead time (statusEnteredAt + regra)
// pode cair dentro da janela mesmo quando o status começou antes dela.
const CALENDAR_LEAD_TIME_LOOKBACK_DAYS = 45;

/**
 * SPEC 11, D41: e-mail e CNPJ só são únicos por time entre leads NÃO deletados que ainda estão em
 * aberto para o contato (sem status, nova oportunidade ou agendado). Espelha o predicado dos índices
 * únicos parciais `corretor_studio_leads_teamId_{email,cnpj}_open_key`
 * (supabase/migrations/20261026140200_lead-partial-unique-email-cnpj.sql). Se um mudar, o outro muda.
 */
const OPEN_UNIQUENESS_WHERE: Prisma.LeadWhereInput[] = [
  { deletedAt: null },
  { OR: [{ status: null }, { status: { in: ["new_opportunity", "scheduled"] } }] },
];

/**
 * Nomes de model do Prisma (DMMF) que têm FK declarada para `Lead` e que
 * `mergeLeadsInTransaction` MUST re-apontar do lead de origem pro lead alvo
 * antes de mandar o lead de origem para a lixeira — senão a FK apaga em silêncio
 * (`onDelete: Cascade`, a maioria) ou orfaniza (`onDelete: SetNull`:
 * `PublicFormSubmission`, `WhatsAppStudioConversation`) os dados
 * do lado de origem. `Lead` aparece na própria lista por causa da
 * auto-relação `referrerLeadId` (lead que indicou outro lead).
 *
 * Fonte de verdade comparada em
 * `LeadRepository.mergeLeadRelationsGuard.test.ts`, que enumera via
 * `Prisma.dmmf.datamodel.models` todo model com FK para `Lead` e falha se
 * ele não estiver aqui (nem na allowlist de exclusão deliberada abaixo) —
 * é o teste que impede o bug de voltar quando alguém criar a próxima FK.
 *
 * NÃO inclui `BackofficeLeadOffer` / `BackofficeAdhesion` /
 * `BackofficeLeadSchedule` — o campo `leadId` desses três aponta para
 * `BackofficeLead` (tabela do módulo Backoffice, isolada por
 * `agents.md` § Backoffice Module Isolation), não para este `Lead`. Mesclar
 * dois `Lead` do CRM não pode tocar nesses IDs — são espaços de UUID
 * diferentes.
 */
export const MERGE_TRANSFERRED_LEAD_RELATIONS = [
  "Lead",
  "LeadActivity",
  "Task",
  "LeadsSchedule",
  "LeadFinalized",
  "LeadTransfer",
  "LeadAttachment",
  "LeadRequiredDocument",
  "WhatsAppStudioConversation",
  "WhatsAppStudioConversationLead",
  "LeadPortfolio",
  "LeadProposalReview",
  "PublicFormSubmission",
  "LeadCustomFieldValue",
  "LeadTagAssignment",
  "LeadDocumentRequest",
  "TeamMeetingSlotReservation",
  "LeadRescheduleAlert",
  "PlanQuote",
  "DialerCallLog",
  "StudioMeetRoom",
] as const;

/**
 * FK para `Lead` deliberadamente NÃO transferida pelo merge — hoje vazia.
 * Existe para o caso de, no futuro, alguém decidir que um novo relation
 * (ex.: uma tabela de auditoria que deve preservar o UUID original mesmo
 * morto) não deve ser migrado; a exclusão precisa ser explícita e
 * justificada aqui, não silenciosa.
 */
export const MERGE_LEAD_RELATIONS_DELIBERATELY_EXCLUDED: readonly string[] = [];

/**
 * A mesclagem não passa pela trava de exclusão: o lead de origem vai para a lixeira na mesma
 * transação, com evento MERGE e o alvo em metadata. O contexto volta ao padrão logo depois, para
 * que as demais alterações do alvo não sejam marcadas como mesclagem.
 */
async function softDeleteMergedSource(tx: Prisma.TransactionClient, input: LeadMergeTransactionInput): Promise<void> {
  const actor = { actorProfileId: input.mergedByProfileId, source: "app" as const };
  await setLeadAuditContext(tx, {
    ...actor,
    event: "MERGE",
    metadata: { mergedIntoLeadId: input.targetLead.id },
  });
  await tx.lead.update({
    where: { id: input.sourceLead.id },
    data: { deletedAt: new Date(), deletedByProfileId: input.mergedByProfileId },
  });
  await setLeadAuditContext(tx, actor);
}

function buildLeadSearchFilter(search: string): Prisma.LeadWhereInput {
  const searchDigits = search.replace(/\D/g, "");
  const orFilters: Prisma.LeadWhereInput[] = [
    { leadCode: { contains: search, mode: "insensitive" } },
    { name: { contains: search, mode: "insensitive" } },
    { email: { contains: search, mode: "insensitive" } },
    { phone: { contains: search, mode: "insensitive" } },
    { cnpj: { contains: search, mode: "insensitive" } },
  ];
  if (searchDigits.length >= 3) {
    if (searchDigits !== search) {
      orFilters.push(
        { phone: { contains: searchDigits } },
        { cnpj: { contains: searchDigits } },
      );
    }
    if (searchDigits.length === 14) {
      const formattedCnpj = `${searchDigits.slice(0, 2)}.${searchDigits.slice(2, 5)}.${searchDigits.slice(5, 8)}/${searchDigits.slice(8, 12)}-${searchDigits.slice(12)}`;
      orFilters.push({ cnpj: { contains: formattedCnpj } });
    } else if (searchDigits.length === 11) {
      const formattedCpf = `${searchDigits.slice(0, 3)}.${searchDigits.slice(3, 6)}.${searchDigits.slice(6, 9)}-${searchDigits.slice(9)}`;
      orFilters.push({ cnpj: { contains: formattedCpf } });
    }
  }
  return { OR: orFilters };
}

function buildCalendarWindowFilter(windowStart: Date, windowEnd: Date): Prisma.LeadWhereInput {
  const leadTimeLookbackStart = new Date(
    windowStart.getTime() - CALENDAR_LEAD_TIME_LOOKBACK_DAYS * 24 * 60 * 60 * 1000
  );

  return {
    OR: [
      { meetingDate: { gte: windowStart, lte: windowEnd } },
      { status: "future_sale", followUpAt: { gte: windowStart, lte: windowEnd } },
      {
        status: { notIn: CALENDAR_TERMINAL_STATUSES },
        statusEnteredAt: { gte: leadTimeLookbackStart, lte: windowEnd },
      },
    ],
  };
}

/**
 * Ordena leads pelo valor de um custom field carregado via select condicional
 * (ver `withCustomFieldSortSelect`) e remove o campo temporário antes de
 * retornar, para não vazar `customFieldValues` no shape público de `Lead`.
 * Escolhido em memória (não `$queryRaw`) porque as listagens atuais de
 * CRM/board não paginam no banco — todos os leads do filtro já estão
 * carregados, então uma segunda query só adicionaria latência sem necessidade.
 */
function sortByCustomField<T extends { id: string; customFieldValues?: Array<{ value: Prisma.JsonValue }> }>(
  leads: T[],
  sort: CustomFieldSortInput
): T[] {
  const sorted = [...leads].sort((a, b) =>
    compareCustomFieldSortValues(
      a.customFieldValues?.[0]?.value ?? null,
      b.customFieldValues?.[0]?.value ?? null,
      sort.direction
    )
  );
  return sorted.map((lead) => {
    const { customFieldValues: _customFieldValues, ...rest } = lead;
    return rest as T;
  });
}

const CRM_LEAD_LIST_SELECT = {
  id: true,
  leadCode: true,
  managerId: true,
  teamId: true,
  assignedTo: true,
  closerId: true,
  status: true,
  name: true,
  email: true,
  phone: true,
  phoneCountry: true,
  phoneE164: true,
  cnpj: true,
  razaoSocial: true,
  age: true,
  currentHealthPlan: true,
  currentValue: true,
  referenceHospital: true,
  currentTreatment: true,
  needsReschedule: true,
  meetingDate: true,
  meetingDurationMinutes: true,
  meetingTitle: true,
  meetingNotes: true,
  meetingLink: true,
  meetingHeald: true,
  meetingPresenceConfirmed: true,
  meetingPresenceConfirmedAt: true,
  meetingType: true,
  isTransfer: true,
  followUpAt: true,
  followUpNotes: true,
  followUpSourceStatus: true,
  lossReason: true,
  lossReasonDetails: true,
  statusEnteredAt: true,
  notes: true,
  ticket: true,
  contractDueDate: true,
  soldPlan: true,
  isReferral: true,
  referrerLeadId: true,
  referrerName: true,
  referrerPhone: true,
  createdBy: true,
  updatedBy: true,
  deletedAt: true,
  purgeAfter: true,
  deletedByProfileId: true,
  createdAt: true,
  updatedAt: true,
  originChannel: true,
  originMetadata: true,
  manager: {
    select: {
      id: true,
      fullName: true,
      email: true,
    },
  },
  assignee: {
    select: {
      id: true,
      fullName: true,
      email: true,
      profileIconUrl: true,
    },
  },
  closer: {
    select: {
      id: true,
      fullName: true,
      email: true,
      profileIconUrl: true,
    },
  },
  proposalReview: {
    select: {
      status: true,
    },
  },
  _count: {
    select: {
      attachments: true,
      activities: {
        where: {
          type: {
            in: ["call", "whatsapp", "email", "meeting", "visit", "missed"],
          },
        },
      },
    },
  },
} satisfies Prisma.LeadSelect;

export class LeadRepository implements ILeadRepository {
  async create(data: LeadCreateRepositoryInput, audit: LeadAuditContext): Promise<LeadRecord> {
    const phoneFields =
      typeof data.phone === "string" || data.phone === null
        ? phoneContactFields(
            data.phone,
            typeof data.phoneCountry === "string" ? (data.phoneCountry as Country) : "BR"
          )
        : {};
    return await withLeadAuditContext(audit, (tx) => tx.lead.create({
      data: { ...data, ...phoneFields } as Prisma.LeadCreateInput,
      include: {
        manager: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignee: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        closer: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        _count: {
          select: {
            attachments: true,
          },
        },
      },
    }));
  }

  async findAuthorizationSnapshotById(id: string): Promise<LeadAuthorizationSnapshot | null> {
    return await prisma.lead.findUnique({
      where: { id },
      select: {
        id: true,
        teamId: true,
        status: true,
        closerId: true,
        assignedTo: true,
        isTransfer: true,
        meetingDate: true,
      },
    });
  }

  async findById(id: string): Promise<LeadRecord | null> {
    return await prisma.lead.findFirst({
      where: { id, deletedAt: null },
      include: {
        manager: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignee: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        closer: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        activities: {
          include: {
            author: {
              select: {
                id: true,
                fullName: true,
                email: true,
                profileIconUrl: true,
              },
            },
            reactions: {
              select: {
                emoji: true,
                emojiUnified: true,
                profileId: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
        _count: {
          select: {
            attachments: true,
          },
        },
      },
    });
  }

  async findScheduleContextById(id: string): Promise<LeadScheduleContext | null> {
    return prisma.lead.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        teamId: true,
        name: true,
        email: true,
        status: true,
        managerId: true,
        assignedTo: true,
        closerId: true,
        meetingLink: true,
        leadCode: true,
        meetingType: true,
        isTransfer: true,
        assignee: { select: { email: true } },
      },
    });
  }

  async findByLeadCode(leadCode: string): Promise<Lead | null> {
    return await prisma.lead.findFirst({
      where: { leadCode, deletedAt: null },
    });
  }

  async findLeadByPhoneInTeam(
    teamId: string,
    normalizedPhone: string
  ): Promise<Pick<Lead, "id"> | null> {
    const digits = normalizedPhone.replace(/\D/g, "")
    const leadPhone = normalizeLeadPhoneDigits(normalizedPhone)
    return prisma.lead.findFirst({
      where: {
        teamId,
        deletedAt: null,
        OR: [
          { phone: normalizedPhone },
          ...(leadPhone ? [{ phone: leadPhone }] : []),
          ...(digits ? [{ phone: { contains: digits.slice(-11) } }] : []),
        ],
      },
      select: { id: true },
      orderBy: { createdAt: "desc" },
    })
  }

  async findOrCreateLeadByPhoneInTeam(params: {
    teamId: string;
    normalizedPhone: string;
    leadCode: string;
    displayName: string;
    masterId: string;
    conversationId: string;
    /** Entrada do WhatsApp sem usuário autenticado: o autor é nulo e a origem é `whatsapp`. */
    audit: LeadAuditContext;
  }): Promise<{ id: string; created: boolean }> {
    const digits = params.normalizedPhone.replace(/\D/g, "");
    const leadPhone = normalizeLeadPhoneDigits(params.normalizedPhone);

    return prisma.$transaction(async (tx) => {
      await setLeadAuditContext(tx, params.audit);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${params.teamId} || ':' || ${params.normalizedPhone}))`;

      const existingLead = await tx.lead.findFirst({
        where: {
          teamId: params.teamId,
          deletedAt: null,
          OR: [
            { phone: params.normalizedPhone },
            ...(leadPhone ? [{ phone: leadPhone }] : []),
            ...(digits ? [{ phone: { contains: digits.slice(-11) } }] : []),
          ],
        },
        select: { id: true },
        orderBy: { createdAt: "desc" },
      });

      if (existingLead) {
        return { id: existingLead.id, created: false };
      }

      const lead = await tx.lead.create({
        data: {
          manager: { connect: { id: params.masterId } },
          team: { connect: { id: params.teamId } },
          leadCode: params.leadCode,
          name: params.displayName,
          phone: leadPhone || params.normalizedPhone,
          status: LeadStatus.new_opportunity,
          creator: { connect: { id: params.masterId } },
          updater: { connect: { id: params.masterId } },
          activities: {
            create: buildStudioActivityData({
              type: ActivityType.note,
              body: "Lead criado automaticamente via WhatsApp",
              payload: {
                kind: "lead_creation",
                channel: "whatsapp",
                provider: "evolution",
                source: "whatsapp_inbound",
                conversationId: params.conversationId,
                importedAt: new Date().toISOString(),
              },
            }),
          },
        },
        select: { id: true },
      });

      return { id: lead.id, created: true };
    });
  }

  async findByManagerId(
    managerId: string,
    options?: {
      status?: LeadStatus;
      assignedTo?: string;
      page?: number;
      limit?: number;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      onlyTransfer?: boolean;
    }
  ): Promise<{ leads: Lead[]; total: number }> {
    const {
      status,
      assignedTo,
      page = 1,
      limit = 10,
      search,
      startDate,
      endDate,
      onlyTransfer,
    } = options || {};

    const where: Prisma.LeadWhereInput = {
      managerId,
      deletedAt: null,
      ...(status && { status }),
      ...(assignedTo && { assignedTo }),
      ...(onlyTransfer && { isTransfer: true }),
      ...(search && { AND: [buildLeadSearchFilter(search)] }),
      ...(startDate && endDate && {
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
      }),
    };

    const [leads, total] = await Promise.all([
      prisma.lead.findMany({
        where,
        select: CRM_LEAD_LIST_SELECT,
        orderBy: {
          createdAt: 'desc',
        },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.lead.count({ where }),
    ]);

    return { leads, total };
  }

  async update(id: string, data: LeadUpdateRepositoryInput, audit: LeadAuditContext): Promise<LeadRecord> {
    const phone =
      typeof data.phone === "string" || data.phone === null
        ? data.phone
        : data.phoneCountry !== undefined
          ? (await prisma.lead.findUnique({ where: { id }, select: { phone: true } }))?.phone
          : undefined;
    const phoneFields =
      phone !== undefined || data.phoneCountry !== undefined
        ? phoneContactFields(
            phone,
            typeof data.phoneCountry === "string" ? (data.phoneCountry as Country) : "BR"
          )
        : {};
    return await withLeadAuditContext(audit, (tx) => tx.lead.update({
      where: { id },
      data: { ...data, ...phoneFields } as Prisma.LeadUpdateInput,
      include: {
        manager: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignee: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        closer: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        _count: {
          select: {
            attachments: true,
          },
        },
      },
    }));
  }

  async updateStatus(
    id: string,
    status: LeadStatus,
    audit: LeadAuditContext,
    extraData?: Prisma.LeadUpdateInput
  ): Promise<Lead> {
    return await withLeadAuditContext(audit, (tx) => tx.lead.update({
      where: { id },
      data: {
        status,
        ...(extraData ?? {}),
      },
      include: {
        manager: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignee: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        closer: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        _count: {
          select: {
            attachments: true,
          },
        },
      },
    }));
  }

  async assignToOperator(id: string, operatorId: string, audit: LeadAuditContext): Promise<Lead> {
    return await withLeadAuditContext(audit, (tx) => tx.lead.update({
      where: { id },
      data: { assignedTo: operatorId },
      include: {
        manager: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignee: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        closer: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        _count: {
          select: {
            attachments: true,
          },
        },
      },
    }));
  }

  async getLeadsByStatus(managerId: string, status: LeadStatus): Promise<Lead[]> {
    return await prisma.lead.findMany({
      where: {
        managerId,
        status,
        deletedAt: null,
      },
      include: {
        manager: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignee: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        closer: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        _count: {
          select: {
            attachments: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async transferToManager(id: string, newManagerId: string, audit: LeadAuditContext, reason?: string): Promise<Lead> {
    return await withLeadAuditContext(audit, (tx) => tx.lead.update({
      where: { id },
      data: {
        managerId: newManagerId,
        updatedAt: new Date(),
        activities: {
          create: {
            ...buildStudioActivityData({
              type: ActivityType.status_change,
              body: reason || "Lead transferido para novo gestor",
            }),
            createdAt: new Date(),
          },
        },
      },
      include: {
        manager: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignee: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        closer: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        activities: {
          include: {
            author: {
              select: {
                id: true,
                fullName: true,
                email: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    }));
  }

  async transferToTeam(
    id: string,
    targetTeamId: string,
    closerId: string,
    sdrId: string | null,
    audit: LeadAuditContext,
    sanitizations: TransferToTeamSanitization[] = [],
    options?: { targetManagerId?: string }
  ): Promise<Lead> {
    return await prisma.$transaction(async (tx) => {
      await setLeadAuditContext(tx, audit);
      for (const sanitization of sanitizations) {
        const sanitizeData: Prisma.LeadUpdateInput = {};
        if (sanitization.clearEmail) sanitizeData.email = null;
        if (sanitization.clearCnpj) sanitizeData.cnpj = null;
        if (Object.keys(sanitizeData).length > 0) {
          await tx.lead.update({
            where: { id: sanitization.leadId },
            data: sanitizeData,
          });
        }
      }

      return await tx.lead.update({
        where: { id },
        data: {
          teamId: targetTeamId,
          closerId,
          assignedTo: sdrId ?? null,
          ...(options?.targetManagerId ? { managerId: options.targetManagerId } : {}),
          updatedAt: new Date(),
          activities: {
            create: {
              type: "status_change",
              body: "Lead transferido para outro time",
              createdAt: new Date(),
            },
          },
        },
        include: {
          manager: { select: { id: true, fullName: true, email: true } },
          assignee: { select: { id: true, fullName: true, email: true, profileIconUrl: true } },
          closer: { select: { id: true, fullName: true, email: true, profileIconUrl: true } },
        },
      });
    });
  }

  async findAllByManagerId(
    managerId: string,
    options?: {
      status?: LeadStatus;
      assignedTo?: string;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      onlyTransfer?: boolean;
    }
  ): Promise<{ leads: Lead[] }> {
    const {
      status,
      assignedTo,
      search,
      startDate,
      endDate,
      onlyTransfer,
    } = options || {};

    const where: any = {
      managerId,
      deletedAt: null,
      ...(status && { status }),
      ...(assignedTo && { assignedTo }),
      ...(onlyTransfer && { isTransfer: true }),
      ...(search && { AND: [buildLeadSearchFilter(search)] }),
      ...(startDate && endDate && {
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
      }),
    };

    const leads = await prisma.lead.findMany({
      where,
      select: CRM_LEAD_LIST_SELECT,
      orderBy: {
        createdAt: 'desc',
      },
    });

    return { leads: leads as unknown as Lead[] };
  }

  // C6 EXPLAIN (5k leads/team, 50/50 value split on customFieldFilters): Postgres correctly
  // picks a seq scan + hash join over lead_custom_field_values_definition_value_idx
  // (definitionId, value) at this selectivity — the index exists and would kick in for a
  // rarer filter value; no additional index proven necessary for this access pattern.
  async findAllByTeamId(
    teamId: string,
    options?: {
      status?: LeadStatus;
      assignedTo?: string;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      onlyTransfer?: boolean;
      calendarWindowStart?: Date;
      calendarWindowEnd?: Date;
      customFieldFilters?: CustomFieldFilterInput[];
      customFieldSort?: CustomFieldSortInput;
      limit?: number;
    }
  ): Promise<{ leads: Lead[]; total: number }> {
    const {
      status,
      assignedTo,
      search,
      startDate,
      endDate,
      onlyTransfer,
      calendarWindowStart,
      calendarWindowEnd,
      customFieldFilters,
      customFieldSort,
      limit,
    } = options || {};

    const take = limit !== undefined ? Math.min(limit, 1000) : undefined;

    const andClauses: Prisma.LeadWhereInput[] = [];
    if (search) {
      andClauses.push(buildLeadSearchFilter(search));
    }
    if (calendarWindowStart && calendarWindowEnd) {
      andClauses.push(buildCalendarWindowFilter(calendarWindowStart, calendarWindowEnd));
    }
    for (const filter of customFieldFilters ?? []) {
      andClauses.push(buildCustomFieldWhereFilter(filter));
    }

    const where: any = {
      teamId,
      deletedAt: null,
      ...(status && { status }),
      ...(assignedTo && { assignedTo }),
      ...(onlyTransfer && { isTransfer: true }),
      ...(startDate && endDate && {
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
      }),
      ...(andClauses.length > 0 && { AND: andClauses }),
    };

    const select = customFieldSort
      ? {
          ...CRM_LEAD_LIST_SELECT,
          customFieldValues: {
            where: { definitionId: customFieldSort.definitionId },
            select: { value: true },
          },
        }
      : CRM_LEAD_LIST_SELECT;

    // When customFieldSort is active the in-memory sort must run over the full
    // matching set, so skip the take to avoid returning a mis-ordered subset.
    const effectiveTake = customFieldSort ? undefined : take;

    const [rawLeads, total] = await prisma.$transaction([
      prisma.lead.findMany({ where, select, orderBy: { createdAt: 'desc' }, take: effectiveTake }),
      prisma.lead.count({ where }),
    ]);

    const leads = customFieldSort ? sortByCustomField(rawLeads, customFieldSort) : rawLeads;

    return { leads: leads as unknown as Lead[], total };
  }

  async findAllByOperatorId(
    operatorId: string,
    options?: {
      status?: LeadStatus;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      onlyTransfer?: boolean;
    }
  ): Promise<{ leads: Lead[] }> {
    const {
      status,
      search,
      startDate,
      endDate,
      onlyTransfer,
    } = options || {};

    const where: Prisma.LeadWhereInput = {
      deletedAt: null,
      OR: [
        { assignedTo: operatorId }, // Leads atribuídos ao operator
        { createdBy: operatorId },   // Leads criados pelo operator
      ],
      ...(status && { status }),
      ...(onlyTransfer && { isTransfer: true }),
      ...(search && { AND: [buildLeadSearchFilter(search)] }),
      ...(startDate && endDate && {
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
      }),
    };

    const leads = await prisma.lead.findMany({
      where,
      include: {
        manager: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignee: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileIconUrl: true,
          },
        },
        _count: {
          select: {
            attachments: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return { leads };
  }

  // C6 EXPLAIN: same custom-field-filter access pattern and conclusion as findAllByTeamId above.
  async findAllByOperatorIdInTeam(
    operatorId: string,
    teamId: string,
    options?: {
      status?: LeadStatus;
      assignedTo?: string;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      onlyTransfer?: boolean;
      calendarWindowStart?: Date;
      calendarWindowEnd?: Date;
      customFieldFilters?: CustomFieldFilterInput[];
      customFieldSort?: CustomFieldSortInput;
      limit?: number;
    }
  ): Promise<{ leads: Lead[]; total: number }> {
    const {
      status,
      assignedTo,
      search,
      startDate,
      endDate,
      onlyTransfer,
      calendarWindowStart,
      calendarWindowEnd,
      customFieldFilters,
      customFieldSort,
      limit,
    } = options || {};

    const filters: Prisma.LeadWhereInput[] = [];

    if (calendarWindowStart && calendarWindowEnd) {
      filters.push(buildCalendarWindowFilter(calendarWindowStart, calendarWindowEnd));
    }

    if (status) {
      filters.push({ status });
    }

    if (assignedTo) {
      filters.push({ assignedTo });
    }

    if (onlyTransfer) {
      filters.push({ isTransfer: true });
    }

    if (search) {
      filters.push(buildLeadSearchFilter(search));
    }

    if (startDate && endDate) {
      filters.push({
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
      });
    }

    for (const filter of customFieldFilters ?? []) {
      filters.push(buildCustomFieldWhereFilter(filter));
    }

    const visibilityFilter: Prisma.LeadWhereInput = {
      OR: [
        {
          AND: [{ assignedTo: null }, { closerId: null }],
        },
        { assignedTo: operatorId },
        { closerId: operatorId },
      ],
    };

    const where: Prisma.LeadWhereInput = {
      teamId,
      deletedAt: null,
      AND: [visibilityFilter, ...filters],
    };

    const take = limit !== undefined ? Math.min(limit, 1000) : undefined;

    const select = customFieldSort
      ? {
          ...CRM_LEAD_LIST_SELECT,
          customFieldValues: {
            where: { definitionId: customFieldSort.definitionId },
            select: { value: true },
          },
        }
      : CRM_LEAD_LIST_SELECT;

    // When customFieldSort is active the in-memory sort must run over the full
    // matching set, so skip the take to avoid returning a mis-ordered subset.
    const effectiveTake = customFieldSort ? undefined : take;

    const [rawLeads, total] = await prisma.$transaction([
      prisma.lead.findMany({ where, select, orderBy: { createdAt: 'desc' }, take: effectiveTake }),
      prisma.lead.count({ where }),
    ]);

    const leads = customFieldSort ? sortByCustomField(rawLeads, customFieldSort) : rawLeads;

    return { leads: leads as unknown as Lead[], total };
  }

  async reassignLeadsToMaster(deletedUserId: string, masterId: string, audit: LeadAuditContext): Promise<number> {
    return withLeadAuditContext(
      audit,
      async (tx) => {
        // Atualizar todos os leads onde o usuário deletado é o assignedTo
        const resultAssigned = await tx.lead.updateMany({
          where: {
            assignedTo: deletedUserId,
          },
          data: {
            assignedTo: masterId,
          },
        });

        // Atualizar todos os leads onde o usuário deletado é o createdBy
        // (não mudamos o createdBy, mas reatribuímos o assignedTo se estiver null ou for o próprio deletado)
        const resultCreated = await tx.lead.updateMany({
          where: {
            createdBy: deletedUserId,
            OR: [
              { assignedTo: null },
              { assignedTo: deletedUserId },
            ],
          },
          data: {
            assignedTo: masterId,
          },
        });

        return resultAssigned.count + resultCreated.count;
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
  }

  async findCloserForCalendar(leadId: string): Promise<LeadCloserForCalendar | null> {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      select: {
        closer: {
          select: {
            id: true,
            supabaseId: true,
            fullName: true,
            email: true,
            googleConnection: {
              select: {
                accessToken: true,
                refreshToken: true,
                tokenExpiresAt: true,
                revokedAt: true,
              },
            },
          },
        },
      },
    });

    const c = lead?.closer;
    if (!c?.supabaseId) return null;
    return {
      id: c.id,
      supabaseId: c.supabaseId,
      fullName: c.fullName,
      email: c.email,
      googleCalendarConnected: !!c.googleConnection?.refreshToken && !c.googleConnection?.revokedAt,
      googleRefreshToken: c.googleConnection?.refreshToken ?? null,
      googleAccessToken: c.googleConnection?.accessToken ?? null,
      googleTokenExpiresAt: c.googleConnection?.tokenExpiresAt ?? null,
    };
  }

  async findForAttendeesRoleMap(leadId: string): Promise<LeadForAttendeesRoleMap | null> {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      select: {
        teamId: true,
        email: true,
        closer: {
          select: {
            id: true,
            supabaseId: true,
            fullName: true,
            email: true,
            googleConnection: {
              select: {
                accessToken: true,
                refreshToken: true,
                tokenExpiresAt: true,
                revokedAt: true,
              },
            },
          },
        },
        assignee: {
          select: { email: true },
        },
      },
    });

    if (!lead) return null;

    const c = lead.closer;
    return {
      teamId: lead.teamId,
      email: lead.email,
      closer: c?.supabaseId
        ? {
            id: c.id,
            supabaseId: c.supabaseId,
            fullName: c.fullName,
            email: c.email,
            googleCalendarConnected: !!c.googleConnection?.refreshToken && !c.googleConnection?.revokedAt,
            googleRefreshToken: c.googleConnection?.refreshToken ?? null,
            googleAccessToken: c.googleConnection?.accessToken ?? null,
            googleTokenExpiresAt: c.googleConnection?.tokenExpiresAt ?? null,
          }
        : null,
      assignee: lead.assignee,
    };
  }

  async findImportConflicts(
    teamId: string,
    emails: string[],
    cnpjs: string[]
  ): Promise<Array<{ id: string; email: string | null; cnpj: string | null; status: LeadStatus | null }>> {
    const uniqueEmails = [...new Set(emails.filter(Boolean))];
    const uniqueCnpjs = [...new Set(cnpjs.filter(Boolean))];
    if (uniqueEmails.length === 0 && uniqueCnpjs.length === 0) return [];

    const select = {
      id: true,
      email: true,
      cnpj: true,
      status: true,
    } as const;
    const byId = new Map<
      string,
      { id: string; email: string | null; cnpj: string | null; status: LeadStatus | null }
    >();

    const mergeRows = (
      rows: Array<{ id: string; email: string | null; cnpj: string | null; status: LeadStatus | null }>
    ) => {
      for (const row of rows) byId.set(row.id, row);
    };

    if (uniqueEmails.length > 0) {
      mergeRows(
        await findManyByInChunks(uniqueEmails, (chunk) =>
          prisma.lead.findMany({
            where: { teamId, deletedAt: null, email: { in: chunk } },
            select,
          })
        )
      );
    }

    if (uniqueCnpjs.length > 0) {
      mergeRows(
        await findManyByInChunks(uniqueCnpjs, (chunk) =>
          prisma.lead.findMany({
            where: { teamId, deletedAt: null, cnpj: { in: chunk } },
            select,
          })
        )
      );
    }

    return [...byId.values()];
  }

  private readonly duplicateCandidateSelect = {
    id: true,
    leadCode: true,
    name: true,
    phone: true,
    email: true,
    status: true,
    createdAt: true,
  } as const;

  async findDuplicateDirectMatches(
    teamId: string,
    input: { phone?: string; email?: string; excludeLeadId?: string; limit?: number }
  ): Promise<LeadDuplicateCandidateRecord[]> {
    const orConditions: Prisma.LeadWhereInput[] = [];
    if (input.phone) orConditions.push({ phone: input.phone });
    if (input.email) orConditions.push({ email: input.email });
    if (!orConditions.length) return [];

    return prisma.lead.findMany({
      where: {
        teamId,
        deletedAt: null,
        ...(input.excludeLeadId ? { id: { not: input.excludeLeadId } } : {}),
        OR: orConditions,
      },
      select: this.duplicateCandidateSelect,
      take: input.limit ?? 5,
      orderBy: { createdAt: "desc" },
    });
  }

  async findDuplicateScanCandidates(
    teamId: string,
    input: { hasPhone: boolean; hasEmail: boolean; excludeLeadId?: string; limit?: number }
  ): Promise<LeadDuplicateCandidateRecord[]> {
    const orConditions: Prisma.LeadWhereInput[] = [];
    if (input.hasPhone) orConditions.push({ phone: { not: null } });
    if (input.hasEmail) orConditions.push({ email: { not: null } });
    if (!orConditions.length) return [];

    return prisma.lead.findMany({
      where: {
        teamId,
        deletedAt: null,
        ...(input.excludeLeadId ? { id: { not: input.excludeLeadId } } : {}),
        OR: orConditions,
      },
      select: this.duplicateCandidateSelect,
      take: input.limit ?? 200,
      orderBy: { createdAt: "desc" },
    });
  }

  async getMergeRelationSnapshot(targetLeadId: string, sourceLeadId: string) {
    const [
      targetPortfolio,
      sourcePortfolio,
      targetProposalReview,
      sourceProposalReview,
      targetSchedule,
      sourceSchedule,
    ] = await Promise.all([
      prisma.leadPortfolio.findUnique({ where: { leadId: targetLeadId }, select: { id: true } }),
      prisma.leadPortfolio.findUnique({ where: { leadId: sourceLeadId }, select: { id: true } }),
      prisma.leadProposalReview.findUnique({ where: { leadId: targetLeadId }, select: { id: true } }),
      prisma.leadProposalReview.findUnique({ where: { leadId: sourceLeadId }, select: { id: true } }),
      prisma.leadsSchedule.findUnique({ where: { leadId: targetLeadId }, select: { id: true } }),
      prisma.leadsSchedule.findUnique({ where: { leadId: sourceLeadId }, select: { id: true } }),
    ]);

    return {
      targetPortfolio: Boolean(targetPortfolio),
      sourcePortfolio: Boolean(sourcePortfolio),
      targetProposalReview: Boolean(targetProposalReview),
      sourceProposalReview: Boolean(sourceProposalReview),
      targetSchedule: Boolean(targetSchedule),
      sourceSchedule: Boolean(sourceSchedule),
    };
  }

  async mergeLeadsInTransaction(input: LeadMergeTransactionInput): Promise<void> {
    const { targetLead, sourceLead, fillPatch, mergedByProfileId, migratePortfolio, migrateProposalReview } =
      input;

    await prisma.$transaction(async (tx) => {
      // Antes da primeira escrita: as transferências de tarefas, anexos etc. também são auditadas.
      await setLeadAuditContext(tx, { actorProfileId: mergedByProfileId, source: "app" });
      await tx.leadActivity.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      await tx.task.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      await tx.leadsSchedule.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      await tx.leadFinalized.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      await tx.leadTransfer.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      await tx.leadAttachment.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      await tx.leadRequiredDocument.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      await tx.whatsAppStudioConversation.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      await tx.studioMeetRoom.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      // Vínculos N:N: a conversa que já tinha o destino fica com uma linha só (skipDuplicates).
      const sourceConversationLinks = await tx.whatsAppStudioConversationLead.findMany({
        where: { leadId: sourceLead.id },
        select: { conversationId: true, teamId: true },
      });
      await tx.whatsAppStudioConversationLead.createMany({
        data: sourceConversationLinks.map((link) => ({
          conversationId: link.conversationId,
          leadId: targetLead.id,
          teamId: link.teamId,
        })),
        skipDuplicates: true,
      });
      await tx.whatsAppStudioConversationLead.deleteMany({
        where: { leadId: sourceLead.id },
      });
      // SetNull na FK: sem este updateMany, o delete do lead de origem zera
      // leadId e a aba Formulários do lead sobrevivente nunca mais mostra a
      // resposta (caso real: submissão 36a72372, ML SERVICOS 02/09).
      await tx.publicFormSubmission.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      await tx.leadDocumentRequest.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      // SetNull na FK: sem este updateMany, o delete do lead de origem zera
      // leadId e a reserva do slot bloqueado perde o vínculo com o lead
      // sobrevivente (mesma classe do bug da submissão pública acima).
      await tx.teamMeetingSlotReservation.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      // SPEC 11 (DA9): o alerta "remarcar urgente" acompanha o lead sobrevivente. O flag
      // `needsReschedule` do alvo passa a refletir os alertas ainda abertos que ele herdou.
      // SetNull na FK: sem este updateMany, o delete do lead de origem zera
      // leadId e a cotação perde o vínculo com o lead sobrevivente.
      await tx.planQuote.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      await tx.leadRescheduleAlert.updateMany({
        where: { leadId: sourceLead.id },
        data: { leadId: targetLead.id },
      });
      const openRescheduleAlerts = await tx.leadRescheduleAlert.count({
        where: { leadId: targetLead.id, resolvedAt: null },
      });
      await tx.lead.update({
        where: { id: targetLead.id },
        data: { needsReschedule: openRescheduleAlerts > 0 },
      });

      // `@@unique([leadId, tagId])`: transferir a tag de origem para o alvo
      // quebraria a constraint quando o alvo já tem a mesma tag. Regra: o
      // alvo vence — só migra as tags exclusivas do lead de origem; as
      // repetidas ficam no registro de origem, que vai para a lixeira.
      const targetTagIds = (
        await tx.leadTagAssignment.findMany({
          where: { leadId: targetLead.id },
          select: { tagId: true },
        })
      ).map((assignment) => assignment.tagId);
      await tx.leadTagAssignment.updateMany({
        where: { leadId: sourceLead.id, tagId: { notIn: targetTagIds } },
        data: { leadId: targetLead.id },
      });

      // Mesmo raciocínio para `@@unique([leadId, definitionId])`: o valor do
      // alvo vence quando os dois leads têm o mesmo custom field preenchido;
      // só o exclusivo do lead de origem é transferido.
      const targetCustomFieldDefinitionIds = (
        await tx.leadCustomFieldValue.findMany({
          where: { leadId: targetLead.id },
          select: { definitionId: true },
        })
      ).map((value) => value.definitionId);
      await tx.leadCustomFieldValue.updateMany({
        where: {
          leadId: sourceLead.id,
          definitionId: { notIn: targetCustomFieldDefinitionIds },
        },
        data: { leadId: targetLead.id },
      });

      // `TeamAutomationRunLog.leadId` não tem FK declarada para `Lead` (é uma
      // referência solta usada só para dedupe de execução de automação) —
      // por isso não entra em MERGE_TRANSFERRED_LEAD_RELATIONS nem no guard
      // estrutural. Ainda assim precisa ser tratado aqui: sem FK, o delete do
      // lead de origem NÃO limpa essas linhas sozinho, e elas ficariam
      // apontando pra um UUID morto para sempre. `@@unique([ruleId, leadId,
      // dedupeKey])`: quando o alvo já rodou a mesma regra com a mesma
      // dedupeKey, a linha de origem é redundante (o alvo já é a fonte de
      // verdade do dedupe) — apaga em vez de tentar reapontar e violar a
      // constraint.
      const targetRunLogKeys = new Set(
        (
          await tx.teamAutomationRunLog.findMany({
            where: { leadId: targetLead.id },
            select: { ruleId: true, dedupeKey: true },
          })
        ).map((log) => `${log.ruleId}::${log.dedupeKey}`)
      );
      const sourceRunLogs = await tx.teamAutomationRunLog.findMany({
        where: { leadId: sourceLead.id },
        select: { id: true, ruleId: true, dedupeKey: true },
      });
      const transferableRunLogIds: string[] = [];
      const redundantRunLogIds: string[] = [];
      for (const log of sourceRunLogs) {
        if (targetRunLogKeys.has(`${log.ruleId}::${log.dedupeKey}`)) {
          redundantRunLogIds.push(log.id);
        } else {
          transferableRunLogIds.push(log.id);
        }
      }
      if (transferableRunLogIds.length > 0) {
        await tx.teamAutomationRunLog.updateMany({
          where: { id: { in: transferableRunLogIds } },
          data: { leadId: targetLead.id },
        });
      }
      if (redundantRunLogIds.length > 0) {
        await tx.teamAutomationRunLog.deleteMany({
          where: { id: { in: redundantRunLogIds } },
        });
      }

      await tx.lead.updateMany({
        where: { referrerLeadId: sourceLead.id },
        data: { referrerLeadId: targetLead.id },
      });

      if (migratePortfolio) {
        await tx.leadPortfolio.update({
          where: { leadId: sourceLead.id },
          data: { leadId: targetLead.id },
        });
      }

      if (migrateProposalReview) {
        await tx.leadProposalReview.update({
          where: { leadId: sourceLead.id },
          data: { leadId: targetLead.id },
        });
      }

      // Antes do fillPatch: o e-mail/CNPJ do alvo pode vir da origem, e os índices únicos
      // parciais só deixam de ver a origem depois que ela sai dos leads abertos.
      await softDeleteMergedSource(tx, input);

      if (Object.keys(fillPatch).length > 0) {
        await tx.lead.update({
          where: { id: targetLead.id },
          data: fillPatch,
        });
      }

      await tx.leadActivity.create({
        data: {
          leadId: targetLead.id,
          type: ActivityType.note,
          body: `Lead ${sourceLead.leadCode} mesclado neste registro`,
          createdBy: mergedByProfileId,
          payload: {
            mergedLeadId: sourceLead.id,
            mergedLeadCode: sourceLead.leadCode,
            mergedBy: mergedByProfileId,
          },
        },
      });
    });
  }

  async findCnpjConflictInTeam(input: { teamId: string; cnpj: string; excludeLeadId?: string }) {
    return await prisma.lead.findFirst({
      where: {
        teamId: input.teamId,
        cnpj: input.cnpj,
        AND: OPEN_UNIQUENESS_WHERE,
        ...(input.excludeLeadId && { NOT: { id: input.excludeLeadId } }),
      },
      select: { id: true, leadCode: true, name: true },
    });
  }

  /**
   * SPEC 40 R40-17: mesmo escopo do índice único `@@unique([teamId, email])`.
   * Não usar `findDuplicateByManagerAndEmail` (escopo `managerId`) para achar
   * o lead que gerou a corrida de unicidade de um time especifico — um master
   * com dois times pode ter lead com o mesmo e-mail em ambos, e o findFirst
   * por managerId pode devolver o lead do time errado.
   */
  async findEmailConflictInTeam(input: { teamId: string; email: string; excludeLeadId?: string }) {
    return await prisma.lead.findFirst({
      where: {
        teamId: input.teamId,
        email: input.email,
        AND: OPEN_UNIQUENESS_WHERE,
        ...(input.excludeLeadId && { NOT: { id: input.excludeLeadId } }),
      },
      select: { id: true, leadCode: true, name: true },
    });
  }

  async findTransferConflictsInTeam(input: {
    targetTeamId: string;
    excludeLeadId: string;
    filters: Prisma.LeadWhereInput[];
  }) {
    return await prisma.lead.findMany({
      where: {
        teamId: input.targetTeamId,
        NOT: { id: input.excludeLeadId },
        OR: input.filters,
      },
      select: { id: true, email: true, cnpj: true, leadCode: true, name: true, status: true },
    });
  }

  async findDuplicateByManagerAndEmail(managerId: string, email: string) {
    return await prisma.lead.findFirst({
      where: { managerId, email },
      select: { id: true, teamId: true, leadCode: true, name: true, email: true },
    });
  }

  async clearTransferFlag(id: string, audit: LeadAuditContext): Promise<LeadRecord> {
    return await withLeadAuditContext(audit, (tx) => tx.lead.update({
      where: { id },
      data: { isTransfer: false },
      include: {
        manager: { select: { id: true, fullName: true, email: true } },
        assignee: { select: { id: true, fullName: true, email: true, profileIconUrl: true } },
        closer: { select: { id: true, fullName: true, email: true, profileIconUrl: true } },
        _count: { select: { attachments: true } },
      },
    }));
  }
}

// Singleton export
export const leadRepository = new LeadRepository();
