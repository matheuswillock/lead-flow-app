import { scheduleShareRepository } from "@/app/api/infra/data/repositories/scheduleShare/ScheduleShareRepository";
import type { GoogleOAuthConnection } from "@prisma/client";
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
import {
  generatePublicRsvpToken,
  hashPublicRsvpToken,
  isPublicRsvpResponse,
  toGoogleCalendarResponseStatus,
} from "@/lib/schedule-share-rsvp";
import { computeWebhookOutboxNextAttemptAt } from "@/lib/webhooks/webhookOutboxBackoff";
import type {
  IScheduleShareService,
  PublicScheduleShareResult,
  ScheduleShareSummary,
} from "./IScheduleShareService";

const ONLINE_MEETING_TYPE = "online";

export type ScheduleRsvpEmailInput = {
  to: string;
  leadName: string;
  meetingTitle: string;
  meetingDate: Date;
  rsvpUrl: string;
  timezone?: string | null;
  teamId: string;
  sourceId: string;
  idempotencyKey: string;
};

type ScheduleRsvpEmailSender = (
  input: ScheduleRsvpEmailInput,
) => Promise<{ success: boolean; error?: string }>;

type ScheduleCalendarOrganizer = {
  profileId: string;
  supabaseId: string | null;
  timezone: string;
  connection: GoogleOAuthConnection;
};

type ScheduleCalendarAttendee = {
  email: string;
  displayName?: string | null;
  organizer?: boolean;
  self?: boolean;
};

type ScheduleShareDependencies = {
  sendRsvpEmail: ScheduleRsvpEmailSender;
  getCalendarEventAttendees: (input: {
    organizer: ScheduleCalendarOrganizer;
    eventId: string;
    calendarId: string;
  }) => Promise<ScheduleCalendarAttendee[]>;
  updateCalendarAttendeeResponse: (input: {
    organizer: ScheduleCalendarOrganizer;
    eventId: string;
    calendarId: string;
    attendeeEmail: string;
    responseStatus: "accepted" | "tentative" | "declined";
  }) => Promise<void>;
};

export class ScheduleShareService implements IScheduleShareService {
  constructor(private readonly dependencies: ScheduleShareDependencies) {}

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
    if (schedule.googleEventId) {
      await this.sendIndividualRsvpLinks({
        lead,
        schedule,
        expiresAt: shareExpiresAt,
        meetingTitle: resolvedMeetingTitle,
      });
    }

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
    const rsvpTokenHash = hashPublicRsvpToken(token);
    const isOpaqueToken = isOpaqueScheduleShareToken(token);
    const legacyToken = isOpaqueToken ? null : parseScheduleShareToken(token);
    const schedule = isOpaqueToken
      ? await scheduleShareRepository.findPublicScheduleByTokenHash(tokenHash, rsvpTokenHash)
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
      canRespondToRsvp: schedule.rsvpLink !== null,
      rsvpStatus: getPublicRsvpResponse(schedule.rsvpLink?.responseStatus ?? null),
      isPreSchedule: false,
    };
  }

  async recordPublicInteraction(input: {
    token: string;
    eventType: "open" | "click";
    idempotencyKey: string;
  }): Promise<void> {
    if (!["open", "click"].includes(input.eventType)) {
      throw new Error("Tipo de interação pública inválido.");
    }
    if (!input.idempotencyKey.trim() || input.idempotencyKey.length > 255) {
      throw new Error("Chave de idempotência inválida.");
    }

    const tokenHash = hashScheduleShareToken(input.token);
    const schedule = await scheduleShareRepository.findPublicScheduleByTokenHash(tokenHash);
    if (!schedule) throw new Error("Link de agendamento inválido.");
    await this.getPublicShare(input.token);
    await scheduleShareRepository.recordPublicInteraction({
      scheduleId: schedule.id,
      eventType: input.eventType,
      idempotencyKey: input.idempotencyKey,
    });
  }

  async recordPublicRsvp(input: {
    token: string;
    response: "yes" | "maybe" | "no";
    idempotencyKey: string;
  }): Promise<void> {
    if (!["yes", "maybe", "no"].includes(input.response)) {
      throw new Error("Resposta de RSVP inválida.");
    }
    if (!input.idempotencyKey.trim() || input.idempotencyKey.length > 255) {
      throw new Error("Chave de idempotência inválida.");
    }

    const tokenHash = hashPublicRsvpToken(input.token);
    const schedule = await scheduleShareRepository.findPublicScheduleByTokenHash(tokenHash);
    if (!schedule?.rsvpLink) throw new Error("Link individual de RSVP inválido ou expirado.");
    await this.getPublicShare(input.token);
    await scheduleShareRepository.recordRsvp({
      scheduleId: schedule.id,
      rsvpLinkId: schedule.rsvpLink.id,
      response: input.response,
      idempotencyKey: input.idempotencyKey,
    });
  }

  async processPendingRsvpEvents(): Promise<{ processed: number; retried: number }> {
    const events = await scheduleShareRepository.claimPendingRsvpEvents(20);
    let processed = 0;
    let retried = 0;
    for (const event of events) {
      try {
        const response = (event.payload as { response?: unknown } | null)?.response;
        const responseStatus =
          typeof response === "string" ? toGoogleCalendarResponseStatus(response) : null;
        const schedule = event.rsvpLink?.schedule;
        const closer = schedule?.lead.closer;
        if (!responseStatus || !schedule?.googleEventId || !closer?.googleConnection || !closer.supabaseId) {
          throw new Error("Dados insuficientes para sincronizar o RSVP com o Google Calendar.");
        }

        await this.dependencies.updateCalendarAttendeeResponse({
          organizer: {
            profileId: closer.id,
            supabaseId: closer.supabaseId,
            timezone: closer.timezone ?? DEFAULT_TZ,
            connection: closer.googleConnection,
          },
          eventId: schedule.googleEventId,
          calendarId: schedule.googleCalendarId ?? "primary",
          attendeeEmail: event.rsvpLink!.attendeeEmail,
          responseStatus,
        });
        await scheduleShareRepository.finishPublicEvent(event.id);
        processed += 1;
      } catch (error) {
        const nextAttemptAt = computeWebhookOutboxNextAttemptAt(event.attemptCount + 1);
        await scheduleShareRepository.retryPublicEvent(
          event.id,
          error instanceof Error ? error.message : String(error),
          nextAttemptAt ?? new Date(),
          nextAttemptAt === null,
        );
        retried += 1;
      }
    }
    return { processed, retried };
  }

  private async sendIndividualRsvpLinks(input: {
    lead: Awaited<ReturnType<typeof scheduleShareRepository.findLeadForShare>> & {};
    schedule: Awaited<ReturnType<typeof scheduleShareRepository.findScheduleByLeadId>> & {};
    expiresAt: Date;
    meetingTitle: string;
  }): Promise<void> {
    if (!input.lead || !input.schedule) return;
    const teamId = input.lead.teamId;
    if (!teamId) return;
    const recipients = await this.resolveAttendees(input.lead, input.schedule);
    await Promise.all(recipients.map(async (attendee) => {
      const token = generatePublicRsvpToken();
      const created = await scheduleShareRepository.createOrReplaceRsvpLink({
        scheduleId: input.schedule.id,
        attendeeEmail: attendee.email,
        attendeeName: attendee.name,
        tokenHash: hashPublicRsvpToken(token),
        expiresAt: input.expiresAt,
      });
      if (!created) return;

      try {
        const result = await this.dependencies.sendRsvpEmail({
          to: attendee.email,
          leadName: input.lead.name,
          meetingTitle: input.meetingTitle,
          meetingDate: input.schedule.date,
          rsvpUrl: getFullUrl(`/meet/${token}/${slugifyLeadName(input.lead.name)}`),
          timezone: input.lead.closerTimezone,
          teamId,
          sourceId: input.schedule.id,
          idempotencyKey: `meeting-rsvp/${input.schedule.id}/${hashPublicRsvpToken(token)}`,
        });
        if (result.success) return;

        console.error("[ScheduleShareService] Falha ao enviar link RSVP individual", {
          scheduleId: input.schedule.id,
          recipient: attendee.email,
          error: result.error,
        });
      } catch (error) {
        console.error("[ScheduleShareService] Erro ao enviar link RSVP individual", {
          scheduleId: input.schedule.id,
          recipient: attendee.email,
          error,
        });
      }
    }));
  }

  private async resolveAttendees(
    lead: NonNullable<Awaited<ReturnType<typeof scheduleShareRepository.findLeadForShare>>>,
    schedule: NonNullable<Awaited<ReturnType<typeof scheduleShareRepository.findScheduleByLeadId>>>,
  ): Promise<Array<{ email: string; name: string | null }>> {
    if (schedule.googleEventId) {
      if (!lead.closerProfileId || !lead.closerSupabaseId || !lead.closerGoogleConnection) return [];
      const organizer: ScheduleCalendarOrganizer = {
        profileId: lead.closerProfileId,
        supabaseId: lead.closerSupabaseId,
        timezone: lead.closerTimezone ?? DEFAULT_TZ,
        connection: lead.closerGoogleConnection,
      };
      try {
        const attendees = await this.dependencies.getCalendarEventAttendees({
          organizer,
          eventId: schedule.googleEventId,
          calendarId: schedule.googleCalendarId ?? "primary",
        });
        return attendees
          .filter((attendee) => attendee.email.trim() && !attendee.organizer && !attendee.self)
          .map((attendee) => ({
            email: attendee.email.trim().toLowerCase(),
            name: attendee.displayName ?? null,
          }));
      } catch (error) {
        console.warn("[ScheduleShareService] Não foi possível consultar convidados do Calendar", {
          scheduleId: schedule.id,
          error,
        });
        return [];
      }
    }

    const candidates = [
      { email: lead.email, name: lead.name },
      { email: lead.closerEmail, name: null },
      { email: lead.assigneeEmail, name: null },
      ...schedule.extraGuests.map((email) => ({ email, name: null })),
    ];
    const seen = new Set<string>();
    return candidates.flatMap(({ email, name }) => {
      const normalizedEmail = email?.trim().toLowerCase();
      if (!normalizedEmail || seen.has(normalizedEmail)) return [];
      seen.add(normalizedEmail);
      return [{ email: normalizedEmail, name }];
    });
  }
}

function slugifyLeadName(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "reuniao";
}

function getPublicRsvpResponse(value: string | null): "yes" | "maybe" | "no" | null {
  return isPublicRsvpResponse(value) ? value : null;
}
