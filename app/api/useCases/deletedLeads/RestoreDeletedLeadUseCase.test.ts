import { describe, expect, it, mock } from "bun:test";
import type { RestoreResult } from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository";
import { LeadRestoreTeamDeletedError } from "@/lib/leads/lead-restore-errors";
import {
  GOOGLE_MEETING_RESCHEDULE_MESSAGE,
  MERGED_RESTORE_MESSAGE,
  RestoreDeletedLeadUseCase,
  RestoreDeletedLeadsBatchUseCase,
  TEAM_DELETED_RESTORE_MESSAGE,
} from "./RestoreDeletedLeadUseCase";

const TEAM_ID = "11111111-1111-4111-8111-111111111111";
const LEAD_ID = "22222222-2222-4222-8222-222222222222";
const ACTOR_ID = "33333333-3333-4333-8333-333333333333";

function build(outcome: RestoreResult | Error, options: { conflictLead?: { teamId: string | null; leadCode: string; name: string } | null; googleEvent?: boolean } = {}) {
  const restore = mock(async () => {
    if (outcome instanceof Error) throw outcome;
    return outcome;
  });
  const useCase = new RestoreDeletedLeadUseCase({
    repository: { restore },
    leads: { findLeadSummary: mock(async () => options.conflictLead ?? null) },
    googleMeetings: { leadHasGoogleMeeting: mock(async () => options.googleEvent ?? false) },
  });
  return { useCase, restore };
}

const studioTarget = {
  leadId: LEAD_ID,
  kind: "studio" as const,
  teamId: TEAM_ID,
  actorProfileId: ACTOR_ID,
  source: "app" as const,
};

describe("RestoreDeletedLeadUseCase", () => {
  it("restaura e avisa que a reunião do Google precisa ser refeita", async () => {
    const { useCase } = build({ status: "restored" }, { googleEvent: true });
    const output = await useCase.execute(studioTarget);
    expect(output.isValid).toBe(true);
    expect(output.successMessages).toContain(GOOGLE_MEETING_RESCHEDULE_MESSAGE);
    expect(output.result).toEqual({ status: "restored", googleMeetingNeedsRescheduling: true });
  });

  it("falha ao consultar o Google depois da restauração: continua restaurado, sem aviso, e registra só ids e nome do erro", async () => {
    const errors: unknown[][] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args);
    };
    try {
      const repository = { restore: mock(async () => ({ status: "restored" }) as RestoreResult) };
      const useCase = new RestoreDeletedLeadUseCase({
        repository,
        leads: { findLeadSummary: mock(async () => null) },
        googleMeetings: {
          leadHasGoogleMeeting: mock(async () => {
            throw new Error("token do Google expirado para maria@example.test");
          }),
        },
      });
      const output = await useCase.execute(studioTarget);
      expect(output.isValid).toBe(true);
      expect(output.result).toEqual({ status: "restored", googleMeetingNeedsRescheduling: false });
      expect(output.successMessages).toEqual(["Lead restaurado com sucesso."]);
      expect(errors).toHaveLength(1);
      const logged = JSON.stringify(errors[0]);
      expect(logged).toContain(LEAD_ID);
      expect(logged).toContain("Error");
      expect(logged).not.toContain("maria@example.test");
      expect(logged).not.toContain("token");
    } finally {
      console.error = original;
    }
  });

  it("sem reunião no Google não há aviso", async () => {
    const { useCase } = build({ status: "restored" }, { googleEvent: false });
    const output = await useCase.execute(studioTarget);
    expect(output.successMessages).toEqual(["Lead restaurado com sucesso."]);
  });

  it("lead inexistente na lixeira: not_found", async () => {
    const { useCase } = build({ status: "not_found" });
    const output = await useCase.execute(studioTarget);
    expect(output.isValid).toBe(false);
    expect(output.result).toEqual({ status: "not_found" });
  });

  it("lead mesclado: status merged com a mensagem da mesclagem", async () => {
    const { useCase } = build({ status: "merged" });
    const output = await useCase.execute(studioTarget);
    expect(output.result).toEqual({ status: "merged" });
    expect(output.errorMessages).toEqual([MERGED_RESTORE_MESSAGE]);
  });

  it("conflito cita código e nome só quando o lead é do mesmo time", async () => {
    const sameTeam = build(
      { status: "conflict", field: "email", conflictingLeadId: "lead-x" },
      { conflictLead: { teamId: TEAM_ID, leadCode: "LD-9", name: "Outra Maria" } },
    );
    const sameOutput = await sameTeam.useCase.execute(studioTarget);
    expect(sameOutput.result.conflictingLead).toEqual({ leadCode: "LD-9", name: "Outra Maria" });
    expect(sameOutput.errorMessages[0]).toContain("LD-9");
    expect(sameOutput.result).not.toHaveProperty("conflictingLeadId");

    const otherTeam = build(
      { status: "conflict", field: "cnpj", conflictingLeadId: "lead-y" },
      { conflictLead: { teamId: "outro-time", leadCode: "LD-7", name: "Alheio" } },
    );
    const otherOutput = await otherTeam.useCase.execute(studioTarget);
    expect(otherOutput.result.conflictingLead).toBeNull();
    expect(otherOutput.errorMessages[0]).not.toContain("LD-7");
    expect(otherOutput.errorMessages[0]).toContain("CNPJ");
  });

  it("time excluído: devolve team_deleted com a mensagem clara", async () => {
    const { useCase } = build(new LeadRestoreTeamDeletedError());
    const output = await useCase.execute(studioTarget);
    expect(output.result).toEqual({ status: "team_deleted" });
    expect(output.errorMessages).toEqual([TEAM_DELETED_RESTORE_MESSAGE]);
  });

  it("lead de backoffice não passa time ao repositório", async () => {
    const { useCase, restore } = build({ status: "restored" });
    await useCase.execute({ ...studioTarget, kind: "backoffice", teamId: null, source: "backoffice" });
    expect(restore).toHaveBeenCalledWith({
      leadId: LEAD_ID,
      teamId: null,
      actorProfileId: ACTOR_ID,
      source: "backoffice",
    });
  });
});

describe("RestoreDeletedLeadsBatchUseCase", () => {
  it("lead restaurado com falha na consulta do Google continua contado como restaurado", async () => {
    const original = console.error;
    console.error = () => undefined;
    try {
      const single = new RestoreDeletedLeadUseCase({
        repository: { restore: mock(async () => ({ status: "restored" }) as RestoreResult) },
        leads: { findLeadSummary: mock(async () => null) },
        googleMeetings: {
          leadHasGoogleMeeting: mock(async () => {
            throw new Error("Google indisponível");
          }),
        },
      });
      const batch = new RestoreDeletedLeadsBatchUseCase(single);
      const output = await batch.execute({
        actorProfileId: ACTOR_ID,
        items: [{ leadId: "ok-google", kind: "studio", teamId: TEAM_ID }],
      });
      expect(output.result.restored).toBe(1);
      expect(output.result.failed).toBe(0);
      expect(output.result.results[0]).toMatchObject({ leadId: "ok-google", status: "restored", restored: true });
    } finally {
      console.error = original;
    }
  });

  it("não aborta no primeiro erro e devolve o resultado de cada lead", async () => {
    const restore = mock(async (input: { leadId: string }) => {
      if (input.leadId === "bad") throw new Error("falha de banco");
      if (input.leadId === "merged") return { status: "merged" } as RestoreResult;
      return { status: "restored" } as RestoreResult;
    });
    const single = new RestoreDeletedLeadUseCase({
      repository: { restore },
      leads: { findLeadSummary: mock(async () => null) },
      googleMeetings: { leadHasGoogleMeeting: mock(async () => false) },
    });
    const batch = new RestoreDeletedLeadsBatchUseCase(single);

    const output = await batch.execute({
      actorProfileId: ACTOR_ID,
      items: [
        { leadId: "ok-1", kind: "studio", teamId: TEAM_ID },
        { leadId: "bad", kind: "studio", teamId: TEAM_ID },
        { leadId: "merged", kind: "studio", teamId: TEAM_ID },
        { leadId: "ok-2", kind: "backoffice", teamId: null },
      ],
    });

    expect(output.isValid).toBe(true);
    expect(output.result.restored).toBe(2);
    expect(output.result.failed).toBe(2);
    expect(output.result.results.map((r: { leadId: string; restored: boolean }) => [r.leadId, r.restored])).toEqual([
      ["ok-1", true],
      ["bad", false],
      ["merged", false],
      ["ok-2", true],
    ]);
    expect(restore).toHaveBeenCalledTimes(4);
  });
});
