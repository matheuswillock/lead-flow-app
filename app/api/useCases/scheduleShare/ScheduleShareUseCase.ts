import { Output } from "@/lib/output";
import type { IScheduleShareService } from "@/app/api/services/scheduleShare/IScheduleShareService";
import type { IScheduleShareUseCase } from "./IScheduleShareUseCase";

export class ScheduleShareUseCase implements IScheduleShareUseCase {
  constructor(private readonly scheduleShareService: IScheduleShareService) {}

  async getExistingPublicShare(input: {
    leadId: string;
    teamId: string;
  }): Promise<Output> {
    try {
      const result = await this.scheduleShareService.getExistingPublicShare(input);
      return new Output(true, [], [], result);
    } catch (error) {
      return new Output(
        false,
        [],
        [error instanceof Error ? error.message : "Erro ao consultar link público do agendamento."],
        null
      );
    }
  }

  async createPublicShare(input: {
    leadId: string;
    teamId: string;
    actorProfileId: string;
  }): Promise<Output> {
    try {
      const result = await this.scheduleShareService.createPublicShare(input);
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
      const result = await this.scheduleShareService.getPublicShare(token);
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
      await this.scheduleShareService.recordPublicInteraction(input);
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
      await this.scheduleShareService.recordPublicRsvp(input);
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
      const result = await this.scheduleShareService.processPendingRsvpEvents();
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
