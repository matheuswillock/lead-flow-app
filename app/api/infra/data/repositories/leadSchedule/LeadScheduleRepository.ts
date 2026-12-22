import { prisma } from "../../prisma";
import type {
  DayAgendaScheduleRow,
  ILeadScheduleRepository,
  CreateLeadScheduleDTO,
  ScheduleLeadForAction,
  UpdateLeadScheduleDTO,
  UpsertTransferPreScheduleDTO,
  SaveTransferPreScheduleDTO,
} from "./ILeadScheduleRepository";
import { LeadStatus, LeadsSchedule, Prisma } from "@prisma/client";
import {
  isTeamScopeVisibilityEmpty,
  type TeamScopeVisibility,
} from "@/lib/teams/teamScopeVisibility";
import { buildLeadScheduleTeamScopeWhere } from "./leadScheduleTeamScopeWhere";
import { DEFAULT_TZ, formatLocalDateValue, getDayRangeInTz, getMinutesInTz, resolveTimezone } from "@/lib/dates";
import { DEFAULT_MEETING_DURATION_MINUTES, isMeetingDurationMinutes } from "@/app/api/domain/teamScheduleSettings/meetingDuration";
import { PreScheduleSlotConflictError } from "@/app/api/domain/preSchedule/PreScheduleSlotConflictError";
import { setLeadAuditContext, withLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context";

const TRANSFER_PRE_SCHEDULE_TERMINAL_STATUSES: LeadStatus[] = [
  LeadStatus.opportunityLost,
  LeadStatus.disqualified,
  LeadStatus.operator_denied,
  LeadStatus.contract_finalized,
];

async function assertTransferPreScheduleSlotAvailable(
  transaction: Prisma.TransactionClient,
  teamId: string,
  meetingDate: Date,
  excludeLeadId: string,
): Promise<void> {
  const team = await transaction.team.findFirst({
    where: { id: teamId, deletedAt: null },
    select: { meetingDurationMinutes: true, master: { select: { timezone: true } } },
  });
  const timezone = resolveTimezone(team?.master?.timezone) || DEFAULT_TZ;
  const slotMinutes = isMeetingDurationMinutes(team?.meetingDurationMinutes)
    ? team.meetingDurationMinutes
    : DEFAULT_MEETING_DURATION_MINUTES;
  const dayKey = formatLocalDateValue(meetingDate, timezone);
  const slotMinute = Math.floor(getMinutesInTz(meetingDate, timezone) / slotMinutes) * slotMinutes;
  await transaction.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`pre-schedule:${teamId}:${dayKey}:${slotMinute}`}))`);
  const range = getDayRangeInTz(dayKey, timezone);
  const [capacity, leads] = await Promise.all([
    transaction.teamTransferRoute.count({ where: { sourceTeamId: teamId } }),
    transaction.lead.findMany({
      where: {
        teamId,
        isTransfer: true,
        status: { not: null, notIn: TRANSFER_PRE_SCHEDULE_TERMINAL_STATUSES },
        id: { not: excludeLeadId },
        closerId: null,
        meetingDate: { gte: range.start, lt: range.end },
      },
      select: { meetingDate: true },
    }),
  ]);
  const usageAtSlot = leads.filter((lead) => {
    if (!lead.meetingDate) return false;
    const minute = Math.floor(getMinutesInTz(lead.meetingDate, timezone) / slotMinutes) * slotMinutes;
    return minute === slotMinute;
  }).length;
  if (capacity <= 0 || usageAtSlot >= capacity) throw new PreScheduleSlotConflictError();
}

export class LeadScheduleRepository implements ILeadScheduleRepository {
  async upsertTransferPreSchedule(data: UpsertTransferPreScheduleDTO, audit: LeadAuditContext): Promise<void> {
    const shared = {
      date: data.date,
      meetingTitle: data.meetingTitle,
      notes: data.notes,
      meetingLink: null,
      meetingType: data.meetingType,
      ...(data.extraGuests !== undefined ? { extraGuests: data.extraGuests } : {}),
      publicShareTokenHash: null,
      publicShareExpiresAt: null,
    };

    await withLeadAuditContext(audit, (tx) => tx.leadsSchedule.upsert({
      where: { leadId: data.leadId },
      create: { leadId: data.leadId, extraGuests: data.extraGuests ?? [], ...shared },
      update: shared,
    }));
  }

  async saveTransferPreSchedule(data: SaveTransferPreScheduleDTO, audit: LeadAuditContext): Promise<LeadsSchedule> {
    return prisma.$transaction(async (tx) => {
      await setLeadAuditContext(tx, audit);
      const lead =await tx.lead.findUnique({ where: { id: data.leadId }, select: { teamId: true } });
      if (!lead?.teamId) throw new Error("Lead sem time para pré-agendamento.");
      await assertTransferPreScheduleSlotAvailable(tx, lead.teamId, data.date, data.leadId);
      const schedule = await tx.leadsSchedule.upsert({
        where: { leadId: data.leadId },
        create: {
          leadId: data.leadId,
          date: data.date,
          meetingTitle: data.meetingTitle,
          notes: data.notes,
          meetingLink: null,
          meetingType: data.meetingType,
          extraGuests: data.extraGuests ?? [],
          publicShareTokenHash: null,
          publicShareExpiresAt: null,
        },
        update: {
          date: data.date,
          meetingTitle: data.meetingTitle,
          notes: data.notes,
          meetingLink: null,
          meetingType: data.meetingType,
          ...(data.extraGuests !== undefined ? { extraGuests: data.extraGuests } : {}),
          publicShareTokenHash: null,
          publicShareExpiresAt: null,
        },
      });
      await tx.lead.update({
        where: { id: data.leadId },
        data: {
          meetingDate: data.date,
          meetingTitle: data.meetingTitle,
          meetingNotes: data.notes,
          meetingLink: null,
          meetingType: data.meetingType,
        },
      });
      return schedule;
    });
  }


  /**
   * Cria um registro de agendamento
   */
  async create(data: CreateLeadScheduleDTO, audit: LeadAuditContext): Promise<LeadsSchedule> {
    return await withLeadAuditContext(audit, (tx) => tx.leadsSchedule.create({
      data: {
        id: data.id,
        leadId: data.leadId,
        date: data.date,
        meetingTitle: data.meetingTitle,
        notes: data.notes,
        meetingLink: data.meetingLink,
        extraGuests: data.extraGuests ?? [],
        googleEventId: data.googleEventId ?? undefined,
        googleCalendarId: data.googleCalendarId ?? undefined,
        inviteDispatchStatus: data.inviteDispatchStatus ?? undefined,
        inviteDispatchFallbackUsed: data.inviteDispatchFallbackUsed ?? undefined,
        inviteDispatchLastAttemptAt: data.inviteDispatchLastAttemptAt ?? undefined,
        inviteDispatchLastError: data.inviteDispatchLastError ?? undefined,
        publicShareTokenHash: data.publicShareTokenHash ?? undefined,
        publicShareExpiresAt: data.publicShareExpiresAt ?? undefined,
        inviteDispatchLastPayload:
          data.inviteDispatchLastPayload === null
            ? Prisma.JsonNull
            : (data.inviteDispatchLastPayload ?? undefined),
      },
    }));
  }

  /**
   * Busca registros de agendamentos por leadId
   */
  async findByLeadId(leadId: string): Promise<LeadsSchedule[]> {
    return await prisma.leadsSchedule.findMany({
      where: {
        leadId,
      },
      orderBy: {
        date: 'desc',
      },
    });
  }

  /**
   * Busca o último registro de agendamento de um lead
   */
  async findLatestByLeadId(leadId: string): Promise<LeadsSchedule | null> {
    return await prisma.leadsSchedule.findFirst({
      where: {
        leadId,
      },
      orderBy: {
        date: 'desc',
      },
    });
  }

  /**
   * Busca o registro único de agendamento de um lead
   */
  async findUniqueByLeadId(leadId: string): Promise<LeadsSchedule | null> {
    return await prisma.leadsSchedule.findUnique({
      where: { leadId },
    });
  }

  /**
   * Atualiza um agendamento existente
   */
  async update(id: string, data: UpdateLeadScheduleDTO, audit: LeadAuditContext): Promise<LeadsSchedule> {
    const parsedData = {
      ...data,
      inviteDispatchLastPayload:
        data.inviteDispatchLastPayload === null
          ? Prisma.JsonNull
          : (data.inviteDispatchLastPayload ?? undefined),
    };

    return await withLeadAuditContext(audit, (tx) => tx.leadsSchedule.update({
      where: { id },
      data: parsedData,
    }));
  }

  /**
   * Atualiza ou cria um agendamento usando leadId como chave única
   */
  async upsertByLeadId(leadId: string, data: CreateLeadScheduleDTO, audit: LeadAuditContext): Promise<LeadsSchedule> {
    const parsedData = {
      date: data.date,
      meetingTitle: data.meetingTitle,
      notes: data.notes,
      meetingLink: data.meetingLink,
      extraGuests: data.extraGuests ?? [],
      googleEventId: data.googleEventId ?? undefined,
      googleCalendarId: data.googleCalendarId ?? undefined,
      inviteDispatchStatus: data.inviteDispatchStatus ?? undefined,
      inviteDispatchFallbackUsed: data.inviteDispatchFallbackUsed ?? undefined,
      inviteDispatchLastAttemptAt: data.inviteDispatchLastAttemptAt ?? undefined,
      inviteDispatchLastError: data.inviteDispatchLastError ?? undefined,
      publicShareTokenHash: data.publicShareTokenHash ?? undefined,
      publicShareExpiresAt: data.publicShareExpiresAt ?? undefined,
      inviteDispatchLastPayload:
        data.inviteDispatchLastPayload === null
          ? Prisma.JsonNull
          : (data.inviteDispatchLastPayload ?? undefined),
    };

    return await withLeadAuditContext(audit, (tx) => tx.leadsSchedule.upsert({
      where: { leadId },
      create: {
        id: data.id,
        leadId,
        ...parsedData,
      },
      update: parsedData,
    }));
  }

  /**
   * SPEC 13 (Agenda na Criação de Lead), A-E2 — mesma lógica de
   * `upsertByLeadId`, mas usando o `tx` recebido em vez do `prisma` global,
   * e cobrindo também `meetingType`/`reminder30MinSentAt` (que
   * `LeadScheduleService.createSchedule` grava desde sempre, mas que
   * `CreateLeadScheduleDTO`/`upsertByLeadId` não cobriam). Extraído para
   * `IMeetingRepository.upsertMeetingWithLeadTransition` poder gravar a
   * reunião dentro da mesma transação que atualiza o lead.
   */
  async upsertByLeadIdWithTx(
    tx: Prisma.TransactionClient,
    leadId: string,
    data: CreateLeadScheduleDTO,
    audit: LeadAuditContext
  ): Promise<LeadsSchedule> {
    // Quem chama já abriu a transação; o autor vai antes da primeira escrita dela.
    await setLeadAuditContext(tx, audit);
    const parsedData = {
      date: data.date,
      meetingTitle: data.meetingTitle,
      notes: data.notes,
      // `meetingLink` chega como `null` explícito (reunião por
      // telefone/WhatsApp) tanto quanto uma string — `?? undefined` apagaria
      // essa distinção e deixaria de zerar o link ao mudar o tipo da reunião.
      meetingLink: data.meetingLink,
      meetingType: data.meetingType ?? undefined,
      extraGuests: data.extraGuests ?? [],
      googleEventId: data.googleEventId ?? undefined,
      googleCalendarId: data.googleCalendarId ?? undefined,
      inviteDispatchStatus: data.inviteDispatchStatus ?? undefined,
      inviteDispatchFallbackUsed: data.inviteDispatchFallbackUsed ?? undefined,
      inviteDispatchLastAttemptAt: data.inviteDispatchLastAttemptAt ?? undefined,
      // Achado da revisão (R13-16): `??` transformava `null` (disparo com
      // sucesso, sem erro) em `undefined` (Prisma não mexe no campo) — um
      // erro antigo continuava gravado depois de um reagendamento
      // bem-sucedido. Mesmo motivo do `meetingLink`/`reminder30MinSentAt`
      // abaixo: `null` aqui é um valor com significado, não "não informado".
      inviteDispatchLastError: data.inviteDispatchLastError,
      publicShareTokenHash: data.publicShareTokenHash ?? undefined,
      publicShareExpiresAt: data.publicShareExpiresAt ?? undefined,
      // `??` NÃO serve aqui: precisa distinguir "não informado" (undefined,
      // não mexe no valor gravado) de "limpar o lembrete" (null explícito).
      // `createSchedule` sempre resolve um dos dois antes de chamar este
      // método — nunca deixa o campo indefinido de fato.
      reminder30MinSentAt: data.reminder30MinSentAt,
      inviteDispatchLastPayload:
        data.inviteDispatchLastPayload === null
          ? Prisma.JsonNull
          : (data.inviteDispatchLastPayload ?? undefined),
    };

    return await tx.leadsSchedule.upsert({
      where: { leadId },
      create: {
        id: data.id,
        leadId,
        ...parsedData,
      },
      update: parsedData,
    });
  }

  /**
   * Deleta um agendamento
   */
  async delete(id: string, audit: LeadAuditContext): Promise<void> {
    await withLeadAuditContext(audit, (tx) => tx.leadsSchedule.delete({
      where: { id },
    }));
  }

  async findLeadForScheduleAction(leadId: string): Promise<ScheduleLeadForAction | null> {
    return prisma.lead.findUnique({
      where: { id: leadId },
      select: {
        id: true,
        teamId: true,
        status: true,
        name: true,
        email: true,
        closer: {
          select: {
            id: true,
            supabaseId: true,
            timezone: true,
            email: true,
            fullName: true,
            googleConnectionId: true,
            googleConnection: { select: { refreshToken: true, revokedAt: true } },
          },
        },
        assignee: { select: { email: true } },
      },
    });
  }

  async clearLeadMeetingAfterCancel(
    leadId: string,
    status: Prisma.LeadUpdateInput["status"],
    audit: LeadAuditContext
  ): Promise<void> {
    await withLeadAuditContext(audit, (tx) => tx.lead.update({
      where: { id: leadId },
      data: {
        meetingDate: null,
        meetingTitle: null,
        meetingNotes: null,
        meetingLink: null,
        meetingHeald: null,
        status,
      },
    }));
  }

  async createScheduleActivity(data: Prisma.LeadActivityUncheckedCreateInput, audit: LeadAuditContext): Promise<void> {
    await withLeadAuditContext(audit, (tx) => tx.leadActivity.create({ data }));
  }

  async findDayAgendaByTeamScope(input: {
    visibility: TeamScopeVisibility;
    dayStart: Date;
    dayEnd: Date;
  }): Promise<DayAgendaScheduleRow[]> {
    if (isTeamScopeVisibilityEmpty(input.visibility)) {
      return [];
    }

    return await prisma.leadsSchedule.findMany({
      where: {
        AND: [
          buildLeadScheduleTeamScopeWhere(input.visibility),
          { date: { gte: input.dayStart, lte: input.dayEnd } },
        ],
      },
      select: {
        id: true,
        leadId: true,
        date: true,
        meetingTitle: true,
        notes: true,
        meetingLink: true,
        createdAt: true,
        updatedAt: true,
        lead: {
          select: {
            name: true,
            email: true,
            phone: true,
            meetingHeald: true,
            meetingPresenceConfirmed: true,
            assignedTo: true,
            assignee: { select: { id: true, fullName: true, email: true } },
            manager: { select: { id: true, fullName: true, email: true } },
            closer: { select: { id: true, fullName: true, email: true } },
            team: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { date: "asc" },
    });
  }
}

// Instância única para uso em toda aplicação
export const leadScheduleRepository = new LeadScheduleRepository();
