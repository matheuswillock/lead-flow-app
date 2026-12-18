import { scheduleShareRepository } from "@/app/api/infra/data/repositories/scheduleShare/ScheduleShareRepository";
import { DEFAULT_TZ } from "@/lib/dates";
import { buildGoogleCalendarEventUrl } from "@/lib/google/calendar-event-url";
import {
  generateOpaqueScheduleShareToken,
  getPublicMeetingJoinAvailableAt,
  getPublicMeetingExpiry,
  hashScheduleShareToken,
  isOpaqueScheduleShareToken,
  isScheduleShareExpired,
  parseScheduleShareToken,
} from "@/lib/schedule-share";
import { getFullUrl } from "@/lib/utils/app-url";
import type {
  IScheduleShareService,
  PublicScheduleShareResult,
  ScheduleShareSummary,
} from "./IScheduleShareService";

const ONLINE_MEETING_TYPE = "online";

export class ScheduleShareService implements IScheduleShareService {
  async createPublicShare(input: {
    leadId: string;
    teamId: string;
  }): Promise<{
    publicUrl: string;
    expiresAt: string;
    summary: ScheduleShareSummary;
  }> {
    const lead = await scheduleShareRepository.findLeadForShare(input.leadId);

    if (!lead || lead.teamId !== input.teamId) {
      throw new Error("Lead não encontrado ou sem permissão no seu time.");
    }

    if (lead.isTransfer === true) {
      throw new Error("Compartilhamento público disponível apenas após concluir a transferência.");
    }

    const schedule = await scheduleShareRepository.findScheduleByLeadId(input.leadId);

    if (!schedule) {
      throw new Error("Agendamento não encontrado.");
    }

    const resolvedMeetingType = schedule.meetingType ?? lead.meetingType ?? ONLINE_MEETING_TYPE;
    if (resolvedMeetingType !== ONLINE_MEETING_TYPE) {
      throw new Error("Compartilhamento público disponível apenas para agendamentos online.");
    }

    const resolvedMeetingDate = schedule.date ?? lead.meetingDate;
    if (!resolvedMeetingDate) {
      throw new Error("Agendamento sem data válida para compartilhamento.");
    }

    const resolvedMeetingTitle =
      schedule.meetingTitle?.trim() || lead.meetingTitle?.trim() || `Reunião com ${lead.name}`;

    const shareExpiresAt = getPublicMeetingExpiry(resolvedMeetingDate);
    const shareToken = generateOpaqueScheduleShareToken(schedule.id);
    const shareTokenHash = hashScheduleShareToken(shareToken);

    await scheduleShareRepository.updateScheduleShare(schedule.id, {
      publicShareTokenHash: shareTokenHash,
      publicShareExpiresAt: shareExpiresAt,
    });

    return {
      publicUrl: getFullUrl(`/meet/${shareToken}/${slugifyLeadName(lead.name)}`),
      expiresAt: shareExpiresAt.toISOString(),
      summary: {
        leadId: lead.id,
        leadName: lead.name,
        meetingTitle: resolvedMeetingTitle,
        meetingDate: resolvedMeetingDate.toISOString(),
        meetingType: resolvedMeetingType,
        expiresAt: shareExpiresAt.toISOString(),
        timezone: lead.closerTimezone ?? DEFAULT_TZ,
        isPreSchedule: false,
      },
    };
  }

  async getPublicShare(token: string): Promise<PublicScheduleShareResult> {
    const tokenHash = hashScheduleShareToken(token);
    const isOpaqueToken = isOpaqueScheduleShareToken(token);
    const legacyToken = isOpaqueToken ? null : parseScheduleShareToken(token);
    const schedule = isOpaqueToken
      ? await scheduleShareRepository.findPublicScheduleByTokenHash(tokenHash)
      : await scheduleShareRepository.findPublicScheduleById(legacyToken!.scheduleId);

    if (!schedule) {
      throw new Error("Link de agendamento inválido.");
    }

    if (
      (!isOpaqueToken && schedule.publicShareTokenHash !== tokenHash) ||
      isScheduleShareExpired(schedule.publicShareExpiresAt) ||
      (legacyToken && isScheduleShareExpired(legacyToken.expiresAt))
    ) {
      throw new Error("Link de agendamento expirado.");
    }

    if (schedule.leadIsTransfer === true) {
      throw new Error("Este agendamento ainda não está disponível para acesso público.");
    }

    const resolvedMeetingType = schedule.meetingType ?? schedule.leadMeetingType ?? ONLINE_MEETING_TYPE;
    if (resolvedMeetingType !== ONLINE_MEETING_TYPE) {
      throw new Error("Este agendamento não está disponível para acesso público.");
    }

    const resolvedMeetingDate = schedule.date;
    const resolvedMeetingLink = schedule.meetingLink?.trim() || schedule.leadMeetingLink?.trim() || null;

    const availableAt = getPublicMeetingJoinAvailableAt(resolvedMeetingDate);
    const joinAllowed = !!resolvedMeetingLink && new Date().getTime() >= availableAt.getTime();

    return {
      leadName: schedule.leadName,
      meetingTitle:
        schedule.meetingTitle?.trim() ||
        schedule.leadMeetingTitle?.trim() ||
        `Reunião com ${schedule.leadName}`,
      meetingDate: resolvedMeetingDate.toISOString(),
      meetingType: resolvedMeetingType,
      expiresAt: schedule.publicShareExpiresAt!.toISOString(),
      availableAt: availableAt.toISOString(),
      calendarEventUrl: buildGoogleCalendarEventUrl(schedule.googleEventId, schedule.googleCalendarId),
      timezone: schedule.closerTimezone ?? DEFAULT_TZ,
      joinAllowed,
      meetingLink: joinAllowed ? resolvedMeetingLink : null,
      isPreSchedule: false,
    };
  }
}

export const scheduleShareService = new ScheduleShareService();

function slugifyLeadName(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "reuniao";
}
