import { describe, expect, it } from "bun:test";
import type { DeletedLeadRow, LeadAuditTrailItem } from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository";
import { sanitizeAuditValues, toDeletedLeadAuditEntry, toDeletedLeadView } from "./deletedLeadView";

const NOW = new Date("2026-12-22T15:00:00.000Z");

function row(overrides: Partial<DeletedLeadRow> = {}): DeletedLeadRow {
  return {
    kind: "studio",
    id: "lead-1",
    teamId: "team-1",
    teamName: "Time A",
    teamDeleted: false,
    leadCode: "LD-1",
    name: "Maria",
    phone: null,
    email: "maria@example.test",
    status: "new_opportunity",
    deletedAt: new Date("2026-12-20T12:00:00.000Z"),
    purgeAfter: new Date("2027-01-19T12:00:00.000Z"),
    deletedByProfileId: "profile-1",
    deletedByName: "Ana",
    sdrProfileId: null,
    sdrName: null,
    sdrAvatarUrl: null,
    closerProfileId: null,
    closerName: null,
    closerAvatarUrl: null,
    source: "app",
    merged: false,
    mergedIntoLeadId: null,
    mergedIntoLeadCode: null,
    ...overrides,
  };
}

describe("toDeletedLeadView", () => {
  it("mostra a linha com datas ISO e dias até a purga", () => {
    const view = toDeletedLeadView(row(), NOW);
    expect(view.deletedAt).toBe("2026-12-20T12:00:00.000Z");
    expect(view.purgeAfter).toBe("2027-01-19T12:00:00.000Z");
    expect(view.daysUntilPurge).toBe(28);
    expect(view.canRestore).toBe(true);
  });

  it("leva o avatar de SDR e closer", () => {
    const view = toDeletedLeadView(row({ sdrAvatarUrl: "/sdr.png", closerAvatarUrl: "/closer.png" }), NOW);
    expect(view.sdrAvatarUrl).toBe("/sdr.png");
    expect(view.closerAvatarUrl).toBe("/closer.png");
  });

  it("lead mesclado não pode ser restaurado", () => {
    const view = toDeletedLeadView(
      row({ merged: true, mergedIntoLeadId: "lead-2", mergedIntoLeadCode: "LD-2" }),
      NOW,
    );
    expect(view.canRestore).toBe(false);
    expect(view.mergedIntoLeadId).toBe("lead-2");
    expect(view.mergedIntoLeadCode).toBe("LD-2");
  });

  it("lead de time excluído não pode ser restaurado antes do time", () => {
    expect(toDeletedLeadView(row({ teamDeleted: true }), NOW).canRestore).toBe(false);
  });

  it("não expõe os ids de autor, SDR e closer", () => {
    const view = toDeletedLeadView(row(), NOW) as unknown as Record<string, unknown>;
    expect(view).not.toHaveProperty("deletedByProfileId");
    expect(view).not.toHaveProperty("sdrProfileId");
    expect(view).not.toHaveProperty("closerProfileId");
  });
});

describe("sanitizeAuditValues", () => {
  it("remove ids internos (pela chave ou pelo valor UUID) e segredos, e mantém só valores escalares", () => {
    const safe = sanitizeAuditValues({
      name: "Maria",
      teamId: "team-1",
      assignedTo: "33333333-3333-4333-8333-333333333333",
      inviteToken: "abc",
      payload: { raw: true },
      notes: null,
      score: 3,
    });
    expect(safe).toEqual({ name: "Maria", notes: null, score: 3 });
  });

  it("não aceita o que não é objeto", () => {
    expect(sanitizeAuditValues(null)).toBeNull();
    expect(sanitizeAuditValues(["x"])).toBeNull();
    expect(sanitizeAuditValues("texto")).toBeNull();
  });
});

describe("toDeletedLeadAuditEntry: área e campos alterados", () => {
  function trail(overrides: Partial<LeadAuditTrailItem>): LeadAuditTrailItem {
    return {
      id: "audit-1",
      action: "UPDATE",
      event: "UPDATE",
      actorProfileId: null,
      actorName: null,
      source: "app",
      createdAt: new Date("2026-12-22T15:00:00.000Z"),
      before: null,
      after: null,
      metadata: { table: "corretor_studio_leads" },
      ...overrides,
    };
  }

  it("área vem da tabela gravada pelo trigger, sem nome técnico", () => {
    expect(toDeletedLeadAuditEntry(trail({ metadata: { table: "corretor_studio_leads" } })).area).toBe("lead");
    expect(toDeletedLeadAuditEntry(trail({ metadata: { table: "backoffice_leads" } })).area).toBe("lead");
    expect(toDeletedLeadAuditEntry(trail({ metadata: { table: "corretor_studio_leads_schedule" } })).area).toBe("schedule");
    expect(toDeletedLeadAuditEntry(trail({ metadata: { table: "corretor_studio_lead_tag_assignments" } })).area).toBe("tag");
    expect(toDeletedLeadAuditEntry(trail({ metadata: { table: "corretor_studio_tasks" } })).area).toBe("task");
    expect(toDeletedLeadAuditEntry(trail({ metadata: { table: "tabela_qualquer" } })).area).toBeNull();
    expect(toDeletedLeadAuditEntry(trail({ metadata: null })).area).toBeNull();
  });

  it("troca de SDR, closer e time aparece como campo alterado, sem o id", () => {
    const entry = toDeletedLeadAuditEntry(
      trail({
        // Nomes reais das colunas em corretor_studio_leads: o SDR é `assignedTo`.
        before: { assignedTo: "11111111-1111-4111-8111-111111111111", closerId: null, teamId: null, status: "new_opportunity" },
        after: {
          assignedTo: "22222222-2222-4222-8222-222222222222",
          closerId: "22222222-2222-4222-8222-222222222222",
          teamId: "22222222-2222-4222-8222-222222222222",
          status: "scheduled",
        },
      }),
    );
    expect(entry.changedFields).toEqual(["sdr", "closer", "team", "status"]);
    expect(JSON.stringify(entry)).not.toContain("11111111-1111");
    expect(JSON.stringify(entry)).not.toContain("22222222-2222");
  });

  it("updatedAt sozinho não é mudança", () => {
    const entry = toDeletedLeadAuditEntry(
      trail({ before: { updatedAt: "2026-12-21T10:00:00.000Z" }, after: { updatedAt: "2026-12-22T10:00:00.000Z" } }),
    );
    expect(entry.changedFields).toEqual([]);
  });
});
