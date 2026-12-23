import { describe, expect, it, mock } from "bun:test";
import type { PurgeNowResult } from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository";
import { Output } from "@/lib/output";
import {
  PURGE_CODE_MISMATCH_MESSAGE,
  PURGED_MESSAGE,
  PurgeDeletedLeadUseCase,
  pausedDeletionMessage,
} from "./PurgeDeletedLeadUseCase";
import { purgeHttpStatus } from "@/app/api/v1/utils/deletedLeadRoutes";

const INPUT = {
  leadId: "22222222-2222-4222-8222-222222222222",
  teamId: "11111111-1111-4111-8111-111111111111",
  actorProfileId: "33333333-3333-4333-8333-333333333333",
  confirmLeadCode: "LD-1",
};

function build(outcome: PurgeNowResult) {
  const purgeNow = mock(async () => outcome);
  const followUp = mock(async () => undefined);
  const useCase = new PurgeDeletedLeadUseCase({ repository: { purgeNow }, followUp });
  return { useCase, purgeNow, followUp };
}

describe("PurgeDeletedLeadUseCase", () => {
  it("purga e agenda o trabalho de sobra depois da resposta, sem devolver ids internos", async () => {
    const series = { burstId: "burst-1", seriesNumber: 3, pausedUntil: new Date(), sendAlertEmail: true };
    const { useCase, followUp } = build({ status: "purged", storagePaths: ["a.pdf"], series });
    const scheduled: Array<() => Promise<void>> = [];

    const output = await useCase.execute(INPUT, { afterResponse: (task) => scheduled.push(task) });

    expect(output.isValid).toBe(true);
    expect(output.successMessages).toEqual([PURGED_MESSAGE]);
    expect(output.result).toEqual({ status: "purged", series });
    expect(followUp).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(1);
    await scheduled[0]!();
    expect(followUp).toHaveBeenCalledWith({ leadId: INPUT.leadId });
  });

  it("pausa da trava devolve paused com Retry-After e a mensagem do contrato", async () => {
    const pausedUntil = new Date("2026-12-22T15:05:00.000Z");
    const { useCase } = build({ status: "paused", pausedUntil, retryAfterSeconds: 840 });

    const output = await useCase.execute(INPUT, { afterResponse: () => undefined });

    expect(output.isValid).toBe(false);
    expect(output.result).toEqual({ status: "paused", pausedUntil, retryAfterSeconds: 840 });
    expect(output.errorMessages).toEqual([pausedDeletionMessage(pausedUntil)]);
    expect(purgeHttpStatus(output)).toBe(429);
    expect(pausedDeletionMessage(pausedUntil)).toBe(
      "Exclusão de leads pausada até 12:05: o time excluiu 5 leads em 5 minutos.",
    );
  });

  it("código de confirmação errado: 400 e nada agendado", async () => {
    const { useCase, followUp } = build({ status: "code_mismatch" });
    const scheduled: unknown[] = [];

    const output = await useCase.execute(INPUT, { afterResponse: (task) => scheduled.push(task) });

    expect(output.errorMessages).toEqual([PURGE_CODE_MISMATCH_MESSAGE]);
    expect(purgeHttpStatus(output)).toBe(400);
    expect(scheduled).toHaveLength(0);
    expect(followUp).not.toHaveBeenCalled();
  });

  it("lead que não está na lixeira do time: 404", async () => {
    const { useCase } = build({ status: "not_found" });
    const output = await useCase.execute(INPUT, { afterResponse: () => undefined });
    expect(purgeHttpStatus(output)).toBe(404);
  });

  it("mapeia Output de sucesso para 200", () => {
    expect(purgeHttpStatus(new Output(true, [], [], { status: "purged" }))).toBe(200);
  });
});
