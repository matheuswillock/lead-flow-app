import { ScheduleShareService } from "@/app/api/services/scheduleShare/ScheduleShareService";
import {
  getCalendarEventAttendees,
  updateCalendarAttendeeResponse,
} from "@/app/api/services/googleCalendar/GoogleCalendarService";
import { emailService } from "@/lib/services/EmailService";
import { Output } from "@/lib/output";
import type { IScheduleShareUseCase } from "./IScheduleShareUseCase";

const scheduleShareService = new ScheduleShareService({
  sendRsvpEmail: (input) => emailService.sendMeetingRsvpEmail(input),
  getCalendarEventAttendees,
  updateCalendarAttendeeResponse,
});

export class ScheduleShareUseCase implements IScheduleShareUseCase {
  async createPublicShare(input: { leadId: string; teamId: string }): Promise<Output> {
    try {
      const result = await scheduleShareService.createPublicShare(input);
      return new Output(true, ["Link público gerado com sucesso."], [], result);
    } catch (error) {
      return new Output(
        false,
        [],
        [error instanceof Error ? error.message : "Erro ao gerar link público do agendamento."],
        null
      );
    }
  }

  async getPublicShare(token: string): Promise<Output> {
    try {
      const result = await scheduleShareService.getPublicShare(token);
      return new Output(true, [], [], result);
    } catch (error) {
      return new Output(
        false,
        [],
        [error instanceof Error ? error.message : "Erro ao consultar agendamento público."],
        null
      );
    }
  }

  async recordPublicInteraction(input: {
    token: string;
    eventType: "open" | "click";
    idempotencyKey: string;
  }): Promise<Output> {
    try {
      await scheduleShareService.recordPublicInteraction(input);
      return new Output(true, [], [], { recorded: true });
    } catch (error) {
      return new Output(
        false,
        [],
        [error instanceof Error ? error.message : "Erro ao registrar interação pública."],
        null,
      );
    }
  }

  async recordPublicRsvp(input: {
    token: string;
    response: "yes" | "maybe" | "no";
    idempotencyKey: string;
  }): Promise<Output> {
    try {
      await scheduleShareService.recordPublicRsvp(input);
      return new Output(true, ["Resposta registrada."], [], { recorded: true });
    } catch (error) {
      return new Output(
        false,
        [],
        [error instanceof Error ? error.message : "Erro ao registrar RSVP."],
        null,
      );
    }
  }

  async processPendingRsvpEvents(): Promise<Output> {
    try {
      const result = await scheduleShareService.processPendingRsvpEvents();
      return new Output(true, [], [], result);
    } catch (error) {
      return new Output(
        false,
        [],
        [error instanceof Error ? error.message : "Erro ao processar RSVPs pendentes."],
        null,
      );
    }
  }
}

export const scheduleShareUseCase = new ScheduleShareUseCase();
