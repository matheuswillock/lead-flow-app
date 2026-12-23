import { ActivityType, InviteDispatchStatus, Prisma } from "@prisma/client";
import { Output } from "@/lib/output";
import { statusAfterScheduleCancel } from "@/lib/lead-meeting";
import { buildStudioActivityData } from "@/lib/studio-feed-identity";
import { cancelCalendarEvent, resendCalendarInvite } from "@/app/api/services/googleCalendar/GoogleCalendarService";
import { buildUniqueEmails, resolveParticipantDispatchGroups } from "@/app/api/services/leadSchedule/participantDispatch";
import { emailService } from "@/lib/services/EmailService";
import { isGoogleConnectionActive } from "@/lib/google/connection";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context";
import { leadRepository } from "@/app/api/infra/data/repositories/lead/LeadRepository";
import type { ILeadRepository, LeadScheduleContext } from "@/app/api/infra/data/repositories/lead/ILeadRepository";
import { leadScheduleRepository } from "@/app/api/infra/data/repositories/leadSchedule/LeadScheduleRepository";
import type { ILeadScheduleRepository } from "@/app/api/infra/data/repositories/leadSchedule/ILeadScheduleRepository";
import { leadScheduleService } from "@/app/api/services/leadSchedule/LeadScheduleService";
import type { ILeadScheduleService } from "@/app/api/services/leadSchedule/ILeadScheduleService";
import { isPreScheduleSlotAvailable } from "@/app/api/services/preSchedule/PreScheduleSlotService";
import { meetingSlotReservationService } from "@/app/api/services/meetingSlotReservation/MeetingSlotReservationService";
import { invalidateTeamCalendarCache } from "@/lib/cache/invalidation";
import { normalizeExtraGuests } from "@/lib/scheduling/meetingInputValidation";
import { PreScheduleSlotConflictError } from "@/app/api/domain/preSchedule/PreScheduleSlotConflictError";

type ScheduleAccess = { teamId: string; profileId: string };

export type ScheduleLeadInput = {
  leadId: string;
  access: ScheduleAccess;
  date?: string;
  meetingTitle?: string;
  notes?: string;
  meetingLink?: string;
  meetingType?: "online" | "call" | "whatsapp";
  closerId?: string;
  extraGuests?: string[];
  transitionStatusToScheduled?: boolean;
  confirmNoShowSchedule?: boolean;
};

/** Resultado de ação de agenda com o status HTTP que a rota deve devolver. */
export type ScheduleActionResult = { status: number; output: Output };

export type ResendTarget = "all" | "single" | "new";

export type ResendInviteInput = { target: ResendTarget; email?: string; emails?: string[] };

type InviteDispatchProvider = "google" | "resend";

type InviteDispatchPublicResult = {
  status: InviteDispatchStatus;
  provider: InviteDispatchProvider;
  fallbackUsed: boolean;
  attemptedAt: string;
  error: string | null;
};

type DispatchErrorLogContext = {
  leadId: string;
  scheduleId: string | null;
  target: ResendTarget;
  provider: InviteDispatchProvider;
  fallbackUsed: boolean;
  attemptedAt: Date;
  dispatchStatus: InviteDispatchStatus;
  errorMessage: string;
};

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const extractEmailErrorCause = (result: unknown): unknown => {
  if (!result || typeof result !== "object") return null;
  if (!("errorObject" in result)) return null;
  return (result as { errorObject?: unknown }).errorObject ?? null;
};

const logDispatchProviderError = (context: DispatchErrorLogContext, error: unknown) => {
  console.error(
    "[LeadScheduleResendRoute][POST] Falha no disparo de convite",
    {
      ...context,
      attemptedAt: context.attemptedAt.toISOString(),
    },
    error
  );
};

const logDispatchProviderSkipped = (
  context: Omit<DispatchErrorLogContext, "provider" | "errorMessage"> & { reason: string }
) => {
  console.warn("[LeadScheduleResendRoute][POST] Disparo via provider não executado", {
    ...context,
    attemptedAt: context.attemptedAt.toISOString(),
  });
};

const buildInviteDispatchBody = ({
  provider,
  status,
  fallbackUsed,
  error,
}: {
  provider: InviteDispatchProvider;
  status: InviteDispatchStatus;
  fallbackUsed: boolean;
  error: string | null;
}) => {
  if (status === "sent_google") {
    return "Reenvio de convite confirmado via Google Calendar.";
  }
  if (status === "sent_resend" && fallbackUsed) {
    return "Reenvio de convite enviado por e-mail após falha no Google Calendar.";
  }
  if (status === "sent_resend") {
    return "Reenvio de convite enviado por e-mail.";
  }
  if (provider === "google") {
    return error
      ? `Falha ao reenviar convite via Google Calendar. Motivo: ${error}`
      : "Falha ao reenviar convite via Google Calendar.";
  }
  if (fallbackUsed) {
    return error
      ? `Falha ao reenviar convite por e-mail após falha no Google Calendar. Motivo: ${error}`
      : "Falha ao reenviar convite por e-mail após falha no Google Calendar.";
  }
  return error
    ? `Falha ao reenviar convite por e-mail. Motivo: ${error}`
    : "Falha ao reenviar convite por e-mail.";
};

const extractResendMessageId = (data: unknown): string | null => {
  if (!data || typeof data !== "object") return null;
  const maybeId = (data as { id?: unknown }).id;
  return typeof maybeId === "string" ? maybeId : null;
};

const actionFailure = (status: number, message: string): ScheduleActionResult => ({
  status,
  output: new Output(false, [], [message], null),
});

export class LeadScheduleUseCase {
  constructor(
    private readonly leads: ILeadRepository = leadRepository,
    private readonly schedules: ILeadScheduleRepository = leadScheduleRepository,
    private readonly scheduleService: ILeadScheduleService = leadScheduleService,
  ) {}

  async get(leadId: string, access: ScheduleAccess): Promise<Output> {
    const lead = await this.leads.findAuthorizationSnapshotById(leadId);
    if (!lead || lead.teamId !== access.teamId) {
      return new Output(false, [], ["Lead não encontrado ou sem permissão no seu time."], null);
    }
    return new Output(true, [], [], await this.schedules.findByLeadId(leadId));
  }

  async cancel(leadId: string, access: ScheduleAccess): Promise<Output> {
    const lead = await this.leads.findAuthorizationSnapshotById(leadId);
    if (!lead || lead.teamId !== access.teamId) {
      return new Output(false, [], ["Lead não encontrado ou sem permissão no seu time."], null);
    }

    const schedule = await this.schedules.findLatestByLeadId(leadId);
    if (!schedule) {
      return new Output(false, [], ["Agendamento não encontrado para este lead."], null);
    }

    await meetingSlotReservationService.releaseConsumedForLead({ leadId });
    const audit = { actorProfileId: access.profileId, source: "app" as const };
    await this.schedules.delete(schedule.id, audit);
    await this.leads.update(leadId, {
      meetingDate: null,
      meetingTitle: null,
      meetingNotes: null,
      meetingLink: null,
      status: lead.status === "scheduled" ? "new_opportunity" : undefined,
    }, audit);
    invalidateTeamCalendarCache({ teamId: access.teamId, leadId });

    return new Output(true, ["Agendamento cancelado com sucesso."], [], {
      leadId,
      scheduleId: schedule.id,
      cancelled: true,
    });
  }

  /**
   * Cancela a agenda pelo app (rota /schedule/cancel): Google e reserva de horário ficam fora da
   * transação; a exclusão, a reunião zerada e a atividade gravam com o perfil autenticado.
   */
  async cancelAppSchedule(leadId: string, access: ScheduleAccess): Promise<ScheduleActionResult> {
    const schedule = await this.schedules.findLatestByLeadId(leadId);
    if (!schedule) {
      return actionFailure(404, "Agendamento não encontrado");
    }

    const lead = await this.schedules.findLeadForScheduleAction(leadId);
    if (!lead || lead.teamId !== access.teamId) {
      return actionFailure(404, "Lead não encontrado ou sem permissão no seu time.");
    }

    let calendarWarning: string | null = null;
    const closerProfile = lead.closer;
    const canUseGoogleCalendar = !!closerProfile && isGoogleConnectionActive(closerProfile.googleConnection);
    if (schedule.googleEventId) {
      if (!closerProfile || !canUseGoogleCalendar) {
        calendarWarning = "Conta Google não conectada. Evento não foi cancelado no Google Calendar.";
      } else {
        try {
          await cancelCalendarEvent({
            organizer: closerProfile,
            eventId: schedule.googleEventId,
            calendarId: schedule.googleCalendarId ?? "primary",
          });
        } catch (calendarError) {
          console.warn("Erro ao cancelar evento no Google Calendar:", calendarError);
          calendarWarning = calendarError instanceof Error
            ? calendarError.message
            : "Falha ao cancelar evento no Google Calendar";
        }
      }
    }

    await meetingSlotReservationService.releaseConsumedForLead({ leadId });
    const audit = { actorProfileId: access.profileId, source: "app" as const };
    await this.schedules.delete(schedule.id, audit);
    await this.schedules.clearLeadMeetingAfterCancel(leadId, statusAfterScheduleCancel(lead.status), audit);

    try {
      await this.schedules.createScheduleActivity(
        { leadId, type: ActivityType.note, body: "Agendamento cancelado", createdBy: access.profileId },
        audit
      );
    } catch (error) {
      rethrowIfPrerenderInterrupted(error);
      console.warn("Não foi possível registrar atividade de cancelamento:", error);
    }

    const successMessages = ["Agendamento cancelado com sucesso"];
    if (calendarWarning) {
      successMessages.push("Aviso: evento no Google Calendar não foi removido.");
    }
    invalidateTeamCalendarCache({ teamId: access.teamId, leadId });
    return { status: 200, output: new Output(true, successMessages, [], null) };
  }

  /**
   * Reenvia o convite pelo app (rota /schedule/resend): Google e e-mail são chamados fora de qualquer
   * transação; o despacho e as atividades gravam com o perfil autenticado.
   */
  async resendAppInvite(leadId: string, access: ScheduleAccess, input: ResendInviteInput): Promise<ScheduleActionResult> {
    const schedule = await this.schedules.findLatestByLeadId(leadId);
    if (!schedule) {
      return actionFailure(404, "Agendamento não encontrado");
    }

    const lead = await this.schedules.findLeadForScheduleAction(leadId);
    if (!lead || lead.teamId !== access.teamId) {
      return actionFailure(404, "Lead não encontrado ou sem permissão no seu time.");
    }

    const { target, email } = input;
    const closerProfile = lead.closer;
    if (!closerProfile || !closerProfile.email) {
      return actionFailure(400, "Closer não encontrado ou sem e-mail válido.");
    }

    const audit = { actorProfileId: access.profileId, source: "app" as const };
    const registerActivity = (params: {
      provider: InviteDispatchProvider;
      status: InviteDispatchStatus;
      fallbackUsed: boolean;
      attemptedAt: Date;
      recipients: string[];
      error: string | null;
      metadata: Prisma.InputJsonValue | null;
    }) => this.registerInviteDispatchActivity(leadId, audit, params);

    const closerEmail = closerProfile.email.trim().toLowerCase();
    const participantDispatch = await resolveParticipantDispatchGroups({
      teamId: access.teamId,
      emails: [
        lead.email,
        closerEmail,
        lead.assignee?.email,
        ...(schedule.extraGuests ?? []),
      ],
    });
    const attendeeEmails = participantDispatch.all;

    const canUseGoogleCalendar = isGoogleConnectionActive(closerProfile.googleConnection);
    // When Google Calendar is available, ALL participants are added as attendees on the event
    // and Google handles delivery to every address (including external guests).
    // Resend is only used when Google is not connected.
    const googleRecipients = canUseGoogleCalendar ? attendeeEmails : [];
    const resendRecipients = canUseGoogleCalendar ? [] : attendeeEmails;
    const participantDispatchMetadata = {
      googleEligible: participantDispatch.googleEligible,
      resendRequired: participantDispatch.resendRequired,
      internalConnected: participantDispatch.internalConnected,
      internalDisconnected: participantDispatch.internalDisconnected,
      externalOrUnknown: participantDispatch.externalOrUnknown,
      googleRecipients,
      resendRecipients,
    };
    const inviteDispatchLastAttemptAt = new Date();
    let inviteDispatchStatus: InviteDispatchStatus = "failed";
    let inviteDispatchProvider: InviteDispatchProvider = "resend";
    const inviteDispatchFallbackUsed = false;
    let inviteDispatchLastError: string | null = null;
    let inviteDispatchLastPayload: Prisma.InputJsonValue | null = null;

    const successMessages: string[] = [];
    const errorMessages: string[] = [];

    if (target === "all") {
      let googleDispatchError: string | null = null;
      if (canUseGoogleCalendar) {
        if (!schedule.googleEventId) {
          googleDispatchError = "Evento Google não encontrado para reenvio.";
          logDispatchProviderSkipped({
            leadId,
            scheduleId: schedule.id,
            target: "all",
            fallbackUsed: false,
            attemptedAt: inviteDispatchLastAttemptAt,
            dispatchStatus: "failed",
            reason: "google_event_not_found",
          });
          await registerActivity({
            provider: "google",
            status: "failed",
            fallbackUsed: false,
            attemptedAt: inviteDispatchLastAttemptAt,
            recipients: googleRecipients,
            error: googleDispatchError,
            metadata: {
              provider: "google",
              reason: "google_event_not_found",
              ...participantDispatchMetadata,
            },
          });
          inviteDispatchStatus = "failed";
          inviteDispatchProvider = "google";
          inviteDispatchLastError = googleDispatchError;
          inviteDispatchLastPayload = {
            provider: "google",
            reason: "google_event_not_found",
            ...participantDispatchMetadata,
          };
          errorMessages.push(`Falha ao reenviar convite via Google Calendar: ${googleDispatchError}`);
        } else {
          try {
            await resendCalendarInvite({
              organizer: closerProfile,
              eventId: schedule.googleEventId,
              calendarId: schedule.googleCalendarId ?? "primary",
              attendeeEmails: googleRecipients,
            });

            inviteDispatchStatus = "sent_google";
            inviteDispatchProvider = "google";
            inviteDispatchLastError = null;
            inviteDispatchLastPayload = {
              provider: "google",
              eventId: schedule.googleEventId,
              calendarId: schedule.googleCalendarId ?? "primary",
              ...participantDispatchMetadata,
            };
            await registerActivity({
              provider: "google",
              status: "sent_google",
              fallbackUsed: false,
              attemptedAt: inviteDispatchLastAttemptAt,
              recipients: googleRecipients,
              error: null,
              metadata: inviteDispatchLastPayload,
            });
          } catch (googleError) {
            googleDispatchError = getErrorMessage(googleError, "Falha ao reenviar convite no Google Calendar");
            const googleCause = googleError instanceof Error ? googleError : new Error(googleDispatchError);
            logDispatchProviderError(
              {
                leadId,
                scheduleId: schedule.id,
                target: "all",
                provider: "google",
                fallbackUsed: false,
                attemptedAt: inviteDispatchLastAttemptAt,
                dispatchStatus: "failed",
                errorMessage: googleDispatchError,
              },
              googleCause
            );
            await registerActivity({
              provider: "google",
              status: "failed",
              fallbackUsed: false,
              attemptedAt: inviteDispatchLastAttemptAt,
              recipients: googleRecipients,
              error: googleDispatchError,
              metadata: {
                provider: "google",
                error: googleDispatchError,
                ...participantDispatchMetadata,
              },
            });
            inviteDispatchStatus = "failed";
            inviteDispatchProvider = "google";
            inviteDispatchLastError = googleDispatchError;
            inviteDispatchLastPayload = {
              provider: "google",
              error: googleDispatchError,
              ...participantDispatchMetadata,
            };
            errorMessages.push(`Falha ao reenviar convite via Google Calendar: ${googleDispatchError}`);
          }
        }
      } else {
        googleDispatchError = "Conta Google não conectada para reenvio via Google Calendar.";
        logDispatchProviderSkipped({
          leadId,
          scheduleId: schedule.id,
          target: "all",
          fallbackUsed: false,
          attemptedAt: inviteDispatchLastAttemptAt,
          dispatchStatus: "failed",
          reason: "google_not_connected",
        });
        await registerActivity({
          provider: "google",
          status: "failed",
          fallbackUsed: false,
          attemptedAt: inviteDispatchLastAttemptAt,
          recipients: attendeeEmails,
          error: googleDispatchError,
          metadata: {
            provider: "google",
            reason: "google_not_connected",
            ...participantDispatchMetadata,
          },
        });
      }

      if ((!canUseGoogleCalendar || inviteDispatchStatus !== "failed") && resendRecipients.length > 0) {
        const organizerName = closerProfile.fullName || closerProfile.email;
        const emailResult = await emailService.sendMeetingInviteEmail({
          to: resendRecipients,
          leadName: lead.name,
          meetingTitle: schedule.meetingTitle || undefined,
          meetingDate: schedule.date,
          meetingLink: schedule.meetingLink,
          organizerName,
          organizerEmail: closerProfile.email,
          eventUid: schedule.id,
          timezone: closerProfile.timezone,
          teamId: access.teamId,
          sourceType: "leads_schedule",
          sourceId: schedule.id,
        });

        if (emailResult.success) {
          const resendMessageId =
            "data" in emailResult ? extractResendMessageId(emailResult.data) : null;
          if (!canUseGoogleCalendar) {
            inviteDispatchStatus = "sent_resend";
            inviteDispatchProvider = "resend";
          }
          inviteDispatchLastError = null;
          inviteDispatchLastPayload = {
            ...(inviteDispatchLastPayload && typeof inviteDispatchLastPayload === "object"
              ? inviteDispatchLastPayload
              : {}),
            resend: {
              resendMessageId,
              recipientCount: resendRecipients.length,
            },
            ...participantDispatchMetadata,
          };

          await registerActivity({
            provider: "resend",
            status: "sent_resend",
            fallbackUsed: false,
            attemptedAt: inviteDispatchLastAttemptAt,
            recipients: resendRecipients,
            error: null,
            metadata: inviteDispatchLastPayload,
          });
        } else {
          const resendError = emailResult.error || "Erro ao reenviar convite por e-mail";
          const resendCause = extractEmailErrorCause(emailResult) ?? new Error(resendError);
          logDispatchProviderError(
            {
              leadId,
              scheduleId: schedule.id,
              target: "all",
              provider: "resend",
              fallbackUsed: false,
              attemptedAt: inviteDispatchLastAttemptAt,
              dispatchStatus: "failed",
              errorMessage: resendError,
            },
            resendCause
          );
          inviteDispatchStatus = "failed";
          inviteDispatchProvider = "resend";
          inviteDispatchLastError = resendError;
          inviteDispatchLastPayload = {
            provider: "resend",
            recipientCount: resendRecipients.length,
            resendError,
            ...participantDispatchMetadata,
          };

          await registerActivity({
            provider: "resend",
            status: "failed",
            fallbackUsed: false,
            attemptedAt: inviteDispatchLastAttemptAt,
            recipients: resendRecipients,
            error: resendError,
            metadata: inviteDispatchLastPayload,
          });
          errorMessages.push(`Falha ao reenviar convite por e-mail para participantes sem Google: ${resendError}`);
        }
      }

      if (inviteDispatchStatus !== "failed") {
        successMessages.push("Convites reenviados para todos os participantes elegíveis");
        if (canUseGoogleCalendar && resendRecipients.length > 0) {
          successMessages.push(
            "Aviso: Participantes sem Google conectado receberam convite via e-mail."
          );
        }
      }
    }

    if (target === "new") {
      const emails = buildUniqueEmails(input.emails || []);
      if (emails.length === 0) {
        return actionFailure(400, "Informe pelo menos um participante");
      }

      const organizerName = closerProfile.fullName || closerProfile.email;
      const emailResult = await emailService.sendMeetingInviteEmail({
        to: emails,
        leadName: lead.name,
        meetingTitle: schedule.meetingTitle || undefined,
        meetingDate: schedule.date,
        meetingLink: schedule.meetingLink,
        organizerName,
        organizerEmail: closerProfile.email,
        eventUid: schedule.id,
        timezone: closerProfile.timezone,
        teamId: access.teamId,
        sourceType: "leads_schedule",
        sourceId: schedule.id,
      });

      if (emailResult.success) {
        const resendMessageId =
          "data" in emailResult ? extractResendMessageId(emailResult.data) : null;
        inviteDispatchStatus = "sent_resend";
        inviteDispatchProvider = "resend";
        inviteDispatchLastPayload = {
          provider: "resend",
          resendMessageId,
          recipientCount: emails.length,
          target: "new",
        };
        successMessages.push("Convite reenviado para novos participantes");
        await registerActivity({
          provider: "resend",
          status: "sent_resend",
          fallbackUsed: false,
          attemptedAt: inviteDispatchLastAttemptAt,
          recipients: emails,
          error: null,
          metadata: inviteDispatchLastPayload,
        });
      } else {
        const resendError = emailResult.error || "Erro ao reenviar convite";
        const resendCause = extractEmailErrorCause(emailResult) ?? new Error(resendError);
        logDispatchProviderError(
          {
            leadId,
            scheduleId: schedule.id,
            target: "new",
            provider: "resend",
            fallbackUsed: false,
            attemptedAt: inviteDispatchLastAttemptAt,
            dispatchStatus: "failed",
            errorMessage: resendError,
          },
          resendCause
        );
        inviteDispatchStatus = "failed";
        inviteDispatchProvider = "resend";
        inviteDispatchLastError = resendError;
        inviteDispatchLastPayload = {
          provider: "resend",
          recipientCount: emails.length,
          target: "new",
          resendError,
        };
        errorMessages.push(resendError);
        await registerActivity({
          provider: "resend",
          status: "failed",
          fallbackUsed: false,
          attemptedAt: inviteDispatchLastAttemptAt,
          recipients: emails,
          error: resendError,
          metadata: inviteDispatchLastPayload,
        });
      }
    }

    if (target === "single") {
      if (!email) {
        return actionFailure(400, "Informe o email do participante");
      }

      const organizerName = closerProfile.fullName || closerProfile.email;
      const closerName = closerProfile.fullName || closerProfile.email || null;
      const emailResult = await emailService.sendMeetingInviteEmail({
        to: [email],
        leadName: lead.name,
        meetingTitle: schedule.meetingTitle || undefined,
        meetingDate: schedule.date,
        meetingLink: schedule.meetingLink,
        organizerName,
        closerName,
        organizerEmail: closerProfile.email,
        eventUid: schedule.id,
        timezone: closerProfile.timezone,
        teamId: access.teamId,
        sourceType: "leads_schedule",
        sourceId: schedule.id,
      });

      if (emailResult.success) {
        const resendMessageId =
          "data" in emailResult ? extractResendMessageId(emailResult.data) : null;
        inviteDispatchStatus = "sent_resend";
        inviteDispatchProvider = "resend";
        inviteDispatchLastPayload = {
          provider: "resend",
          resendMessageId,
          recipientCount: 1,
          target: "single",
        };
        successMessages.push("Convite reenviado para o participante");
        await registerActivity({
          provider: "resend",
          status: "sent_resend",
          fallbackUsed: false,
          attemptedAt: inviteDispatchLastAttemptAt,
          recipients: [email.toLowerCase()],
          error: null,
          metadata: inviteDispatchLastPayload,
        });
      } else {
        const resendError = emailResult.error || "Erro ao reenviar convite";
        const resendCause = extractEmailErrorCause(emailResult) ?? new Error(resendError);
        logDispatchProviderError(
          {
            leadId,
            scheduleId: schedule.id,
            target: "single",
            provider: "resend",
            fallbackUsed: false,
            attemptedAt: inviteDispatchLastAttemptAt,
            dispatchStatus: "failed",
            errorMessage: resendError,
          },
          resendCause
        );
        inviteDispatchStatus = "failed";
        inviteDispatchProvider = "resend";
        inviteDispatchLastError = resendError;
        inviteDispatchLastPayload = {
          provider: "resend",
          recipientCount: 1,
          target: "single",
          resendError,
        };
        errorMessages.push(resendError);
        await registerActivity({
          provider: "resend",
          status: "failed",
          fallbackUsed: false,
          attemptedAt: inviteDispatchLastAttemptAt,
          recipients: [email.toLowerCase()],
          error: resendError,
          metadata: inviteDispatchLastPayload,
        });
      }
    }

    await this.schedules.update(schedule.id, {
      inviteDispatchStatus,
      inviteDispatchFallbackUsed,
      inviteDispatchLastAttemptAt,
      inviteDispatchLastError,
      inviteDispatchLastPayload,
    }, audit);

    const inviteDispatch: InviteDispatchPublicResult = {
      status: inviteDispatchStatus,
      provider: inviteDispatchProvider,
      fallbackUsed: inviteDispatchFallbackUsed,
      attemptedAt: inviteDispatchLastAttemptAt.toISOString(),
      error: inviteDispatchLastError,
    };

    if (inviteDispatchStatus === "failed") {
      return {
        status: 500,
        output: new Output(
          false,
          [],
          errorMessages.length > 0 ? errorMessages : ["Erro ao reenviar convite"],
          { inviteDispatch }
        ),
      };
    }

    invalidateTeamCalendarCache({ teamId: access.teamId, leadId });
    return { status: 200, output: new Output(true, successMessages, [], { inviteDispatch }) };
  }

  /** Atividade do despacho: falha de registro só vira aviso, como antes. */
  private async registerInviteDispatchActivity(
    leadId: string,
    audit: LeadAuditContext,
    params: {
      provider: InviteDispatchProvider;
      status: InviteDispatchStatus;
      fallbackUsed: boolean;
      attemptedAt: Date;
      recipients: string[];
      error: string | null;
      metadata: Prisma.InputJsonValue | null;
    }
  ): Promise<void> {
    try {
      await this.schedules.createScheduleActivity(
        {
          leadId,
          ...buildStudioActivityData({
            type: ActivityType.note,
            body: buildInviteDispatchBody({
              provider: params.provider,
              status: params.status,
              fallbackUsed: params.fallbackUsed,
              error: params.error,
            }),
            payload: {
              kind: "schedule",
              action: "invite_resend_dispatch",
              provider: params.provider,
              status: params.status,
              fallbackUsed: params.fallbackUsed,
              attemptedAt: params.attemptedAt.toISOString(),
              recipients: params.recipients,
              error: params.error,
              metadata: params.metadata,
            },
          }),
        },
        audit
      );
    } catch (activityError) {
      console.warn("[LeadScheduleResendRoute][POST] Não foi possível registrar atividade de reenvio:", activityError);
    }
  }

  async execute(input: ScheduleLeadInput): Promise<Output> {
    const lead = await this.leads.findScheduleContextById(input.leadId);
    if (!lead || lead.teamId !== input.access.teamId) {
      return new Output(false, [], ["Lead não encontrado ou sem permissão no seu time."], null);
    }

    const existingSchedule = await this.schedules.findLatestByLeadId(lead.id);
    if (lead.isTransfer) {
      return this.saveTransferPreSchedule(lead, input, existingSchedule !== null);
    }

    const closerId = input.closerId ?? lead.closerId;
    if (!closerId) return new Output(false, [], ["Selecione um closer para a reunião."], null);
    if (!lead.status) {
      return new Output(false, [], ["Finalize o lead antes de agendar uma reunião completa."], null);
    }
    const normalizedGuests = normalizeExtraGuests(input.extraGuests);
    if (!normalizedGuests.valid) return new Output(false, [], [normalizedGuests.error], null);

    const output = await this.scheduleService.createSchedule({
      audit: { actorProfileId: input.access.profileId, source: "app" },
      leadId: lead.id,
      leadName: lead.name,
      leadEmail: lead.email,
      leadStatus: lead.status,
      leadManagerId: lead.managerId,
      leadAssignedTo: lead.assignedTo,
      leadAssigneeEmail: lead.assignee?.email ?? null,
      leadCurrentCloserId: lead.closerId,
      leadMeetingLink: lead.meetingLink,
      leadCode: lead.leadCode,
      closerId,
      teamId: input.access.teamId,
      meetingDate: input.date,
      meetingTitle: input.meetingTitle ?? "",
      meetingNotes: input.notes,
      meetingLink: input.meetingLink,
      meetingType: input.meetingType ?? this.resolveMeetingType(lead.meetingType),
      extraGuests: normalizedGuests.guests,
      createdByProfileId: input.access.profileId,
      transitionStatusToScheduled: input.transitionStatusToScheduled,
      confirmNoShowSchedule: input.confirmNoShowSchedule,
    });
    return output;
  }

  private async saveTransferPreSchedule(
    lead: LeadScheduleContext,
    input: ScheduleLeadInput,
    alreadyScheduled: boolean,
  ): Promise<Output> {
    if (!input.date) return new Output(false, [], ["Data do pré-agendamento é obrigatória."], null);
    const meetingDate = new Date(input.date);
    if (Number.isNaN(meetingDate.getTime())) {
      return new Output(false, [], ["Data do pré-agendamento inválida."], null);
    }
    if (!lead.teamId) {
      return new Output(false, [], ["Lead sem time para pré-agendamento."], null);
    }
    const availability = await isPreScheduleSlotAvailable(lead.teamId, meetingDate, undefined, lead.id);
    if (!availability.available) {
      return new Output(false, [], ["Este horário de pré-agendamento já está lotado."], null);
    }
    const meetingTitle = input.meetingTitle?.trim() || `Estudo Plano de Saúde: ${lead.name}`;
    const meetingType = input.meetingType ?? this.resolveMeetingType(lead.meetingType) ?? "online";
    const normalizedGuests = normalizeExtraGuests(input.extraGuests);
    if (!normalizedGuests.valid) return new Output(false, [], [normalizedGuests.error], null);
    let schedule: Awaited<ReturnType<ILeadScheduleRepository["saveTransferPreSchedule"]>>;
    try {
      schedule = await this.schedules.saveTransferPreSchedule({
        leadId: lead.id,
        date: meetingDate,
        meetingTitle,
        notes: input.notes ?? null,
        meetingType,
        extraGuests: normalizedGuests.guests,
      }, { actorProfileId: input.access.profileId, source: "app" });
    } catch (error) {
      if (error instanceof PreScheduleSlotConflictError) {
        return new Output(false, [], [error.message], null);
      }
      throw error;
    }
    return new Output(true, ["Pré-agendamento salvo com sucesso"], [], {
      ...schedule,
      status: lead.status,
      alreadyScheduled,
    });
  }

  private resolveMeetingType(value: string | null): "online" | "call" | "whatsapp" | null {
    return value === "online" || value === "call" || value === "whatsapp" ? value : null;
  }
}

export const leadScheduleUseCase = new LeadScheduleUseCase();
