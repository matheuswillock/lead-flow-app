import { describe, expect, it } from "bun:test";
import type { DeletedLeadHistory, LeadAuditTrailItem } from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository";
import type { DeletedLeadAuditEntry } from "./deletedLeadView";
import { ListDeletedLeadAuditUseCase } from "./ListDeletedLeadAuditUseCase";

const LEAD_ID = "11111111-1111-4111-8111-111111111111";
const SDR_A = "22222222-2222-4222-8222-222222222222";
const SDR_B = "33333333-3333-4333-8333-333333333333";
const TAG = "44444444-4444-4444-8444-444444444444";
const SCHEDULE = "55555555-5555-4555-8555-555555555555";

function trail(overrides: Partial<LeadAuditTrailItem>): LeadAuditTrailItem {
  return {
    id: "audit-1",
    action: "UPDATE",
    event: "UPDATE",
    actorProfileId: null,
    actorName: "Ana",
    source: "app",
    createdAt: new Date("2026-12-22T15:00:00.000Z"),
    before: null,
    after: null,
    metadata: { table: "corretor_studio_leads" },
    ...overrides,
  };
}

const HISTORY: DeletedLeadHistory = {
  createdAt: new Date("2026-12-01T12:00:00.000Z"),
  creatorName: "Caio",
  schedules: [
    {
      id: SCHEDULE,
      date: new Date("2026-12-18T17:00:00.000Z"),
      meetingTitle: "Apresentação",
      meetingLink: "https://meet.example.test/abc",
      meetingType: "online",
      notes: "Levar proposta",
      extraGuests: ["convidado@example.test"],
      createdAt: new Date("2026-12-10T12:00:00.000Z"),
    },
  ],
  activities: [
    { id: "act-1", type: "note", body: "Cliente pediu retorno", createdAt: new Date("2026-12-12T12:00:00.000Z"), authorName: "Bia" },
  ],
};

async function run(items: LeadAuditTrailItem[], history: DeletedLeadHistory | null, names: Array<[string, string]> = []) {
  const asked: string[][] = [];
  const useCase = new ListDeletedLeadAuditUseCase({
    repository: {
      getAuditTrail: async () => items,
      getHistory: async () => history,
      findReferenceNames: async (ids) => {
        asked.push(ids);
        return new Map(names);
      },
    },
  });
  const output = await useCase.execute({ leadId: LEAD_ID, teamId: "time" });
  return { output, entries: (output.result?.items ?? []) as DeletedLeadAuditEntry[], asked };
}

describe("ListDeletedLeadAuditUseCase", () => {
  it("junta auditoria, atividades, agendamento e criação, do mais recente para o mais antigo", async () => {
    const { entries } = await run([trail({ event: "SOFT_DELETE", action: "DELETE" })], HISTORY);
    expect(entries.map((entry) => [entry.area, entry.event])).toEqual([
      ["lead", "SOFT_DELETE"],
      ["activity", "CREATE"],
      ["schedule", "CREATE"],
      ["lead", "CREATE"],
    ]);
    expect(entries[1]).toMatchObject({ activityType: "note", detail: "Cliente pediu retorno", actorName: "Bia" });
    expect(entries[2].after).toMatchObject({
      date: "2026-12-18T17:00:00.000Z",
      meetingTitle: "Apresentação",
      meetingLink: "https://meet.example.test/abc",
      notes: "Levar proposta",
      extraGuests: "convidado@example.test",
    });
    expect(entries[3].actorName).toBe("Caio");
  });

  it("não repete a criação do lead nem do agendamento que a auditoria já tem", async () => {
    const { entries } = await run(
      [
        trail({ id: "a", event: "CREATE", metadata: { table: "corretor_studio_leads_schedule" }, after: { id: SCHEDULE, date: "2026-12-18T17:00:00+00:00" } }),
        trail({ id: "b", event: "CREATE", after: { name: "Maria" } }),
      ],
      HISTORY,
    );
    expect(entries.filter((entry) => entry.area === "schedule")).toHaveLength(1);
    expect(entries.filter((entry) => entry.area === "lead")).toHaveLength(1);
  });

  it("troca de SDR e tag mostram o nome, nunca o id", async () => {
    const { entries, asked } = await run(
      [
        trail({ before: { assignedTo: SDR_A }, after: { assignedTo: SDR_B } }),
        trail({ id: "tag", event: "CREATE", metadata: { table: "corretor_studio_lead_tag_assignments" }, after: { tagId: TAG, leadId: LEAD_ID } }),
      ],
      null,
      [[SDR_A, "Ana"], [SDR_B, "Bruno"], [TAG, "Quente"]],
    );
    expect(entries[0].references).toEqual([{ field: "sdr", before: "Ana", after: "Bruno" }]);
    expect(entries[1].references).toEqual([{ field: "tag", before: null, after: "Quente" }]);
    expect(asked[0].sort()).toEqual([SDR_A, SDR_B, TAG].sort());
    for (const id of [SDR_A, SDR_B, TAG]) expect(JSON.stringify(entries)).not.toContain(id);
  });

  it("lead excluído antes da auditoria existir tem histórico, em vez de não encontrado", async () => {
    const { output, entries } = await run([], HISTORY);
    expect(output.isValid).toBe(true);
    expect(entries).toHaveLength(3);
  });

  it("sem trilha e sem lead no time pedido: não encontrado", async () => {
    const { output } = await run([], null);
    expect(output.isValid).toBe(false);
    expect(output.result).toEqual({ status: "not_found" });
  });
});
