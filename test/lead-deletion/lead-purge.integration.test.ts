import { describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";
import {
  auditRowsFor,
  createLead,
  createScenario,
  leadRow,
  loadLeadDeletionRepository,
  loadPrisma,
  type Scenario,
} from "./burst-support";

// RED contra Postgres: purgeExpired, restore e lead-audit-context ainda nao
// existem. Cada teste usa uma data-base propria para nao depender da purga de
// outros testes. Sem `skip`.

const DAY_MS = 24 * 60 * 60_000;

function base(monthIndex: number): Date {
  return new Date(Date.UTC(2026, monthIndex, 10, 12, 0, 0));
}

function plusDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

async function softDelete(scenario: Scenario, leadId: string, now: Date) {
  const repo = await loadLeadDeletionRepository();
  return repo.softDelete({
    leadId,
    teamId: scenario.teamId,
    actorProfileId: scenario.manager.id,
    source: "app",
    now,
  });
}

async function purgeExpired(now: Date) {
  const repo = await loadLeadDeletionRepository();
  return repo.purgeExpired({ now, limit: 1000 });
}

describe("expiracao de 30 dias (purgeExpired)", () => {
  it("dia 29 permanece e dia 30 sai", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const deletedAt = base(0);

    const deleted = await softDelete(scenario, lead.id, deletedAt);
    expect(deleted).toMatchObject({ status: "deleted", purgeAfter: plusDays(deletedAt, 30) });

    const day29 = await purgeExpired(plusDays(deletedAt, 29));
    expect(day29.purged.map((item) => item.id)).not.toContain(lead.id);
    expect(await leadRow(lead.id)).not.toBeNull();

    const day30 = await purgeExpired(plusDays(deletedAt, 30));
    expect(day30.purged.map((item) => item.id)).toContain(lead.id);
    expect(await leadRow(lead.id)).toBeNull();
  });

  it("lead ativo nunca sai, mesmo com purgeAfter vencido", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const prisma = await loadPrisma();
    await prisma.lead.update({
      where: { id: lead.id },
      data: { purgeAfter: plusDays(base(1), -1) },
    });

    // Prova previa: o prazo vencido ficou gravado na linha ativa antes da purga.
    const now = plusDays(base(1), 40);
    const before = await leadRow(lead.id);
    expect(before?.deletedAt).toBeNull();
    expect(before?.purgeAfter).not.toBeNull();
    expect(before!.purgeAfter!.getTime()).toBeLessThanOrEqual(now.getTime());

    const result = await purgeExpired(now);

    expect(result.purged.map((item) => item.id)).not.toContain(lead.id);
    const row = await leadRow(lead.id);
    expect(row).not.toBeNull();
    expect(row?.deletedAt).toBeNull();
  });

  it("lead restaurado nunca sai, mesmo depois do prazo original", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const deletedAt = base(2);
    await softDelete(scenario, lead.id, deletedAt);

    const repo = await loadLeadDeletionRepository();
    const restored = await repo.restore({
      leadId: lead.id,
      teamId: scenario.teamId,
      actorProfileId: scenario.manager.id,
      source: "app",
    });
    expect(restored).toMatchObject({ status: "restored" });

    const result = await purgeExpired(plusDays(deletedAt, 31));

    expect(result.purged.map((item) => item.id)).not.toContain(lead.id);
    const row = await leadRow(lead.id);
    expect(row).not.toBeNull();
    expect(row?.deletedAt).toBeNull();
  });

  it("rodar duas vezes nao repete o efeito nem a auditoria PURGE", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const deletedAt = base(3);
    await softDelete(scenario, lead.id, deletedAt);

    const first = await purgeExpired(plusDays(deletedAt, 30));
    const second = await purgeExpired(plusDays(deletedAt, 30));

    expect(first.purged.map((item) => item.id)).toContain(lead.id);
    expect(second.purged.map((item) => item.id)).not.toContain(lead.id);
    expect(second.failed.map((item) => item.id)).not.toContain(lead.id);

    const audit = await auditRowsFor(lead.id);
    const purgeRows = audit.filter(
      (row) => (row.metadata as { event?: string } | null)?.event === "PURGE",
    );
    expect(purgeRows).toHaveLength(1);
  });

  it("a auditoria permanece com o codigo do lead e sem nome, telefone nem e-mail", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const deletedAt = base(4);
    await softDelete(scenario, lead.id, deletedAt);

    // Antes da purga a auditoria de exclusao ainda carrega os dados pessoais.
    const before = JSON.stringify(await auditRowsFor(lead.id));
    expect(before).toContain(lead.name);

    await purgeExpired(plusDays(deletedAt, 30));

    const rows = await auditRowsFor(lead.id);
    expect(rows.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(rows);
    expect(serialized).toContain(lead.leadCode);
    expect(serialized).not.toContain(lead.name);
    expect(serialized).not.toContain(lead.phone);
    expect(serialized).not.toContain(lead.email);
  });
});

describe("restauracao (restore)", () => {
  it("lead de mesclagem volta com status merged e nao e restaurado", async () => {
    const scenario = await createScenario();
    const source = await createLead(scenario);
    const target = await createLead(scenario);
    const { withLeadAuditContext } = await import("@/lib/leads/lead-audit-context");

    await withLeadAuditContext(
      {
        actorProfileId: scenario.manager.id,
        source: "app",
        event: "MERGE",
        metadata: { mergedIntoLeadId: target.id },
      },
      (tx) =>
        tx.lead.update({
          where: { id: source.id },
          data: { deletedAt: base(5), deletedByProfileId: scenario.manager.id },
        }),
    );

    const repo = await loadLeadDeletionRepository();
    const result = await repo.restore({
      leadId: source.id,
      teamId: scenario.teamId,
      actorProfileId: scenario.manager.id,
      source: "app",
    });

    expect(result).toMatchObject({ status: "merged" });
    expect((await leadRow(source.id))?.deletedAt).not.toBeNull();
  });

  it("e-mail ja usado por outro lead ativo do time volta conflict; outro time nao conflita", async () => {
    const scenario = await createScenario();
    const otherTeam = await createScenario();
    const repo = await loadLeadDeletionRepository();

    // Mesmo time: X sai da lixeira; Y ativo assume o e-mail; restaurar X conflita.
    const sharedEmail = `compartilhado-${randomUUID()}@example.test`;
    const deletedX = await createLead(scenario, { email: sharedEmail });
    await softDelete(scenario, deletedX.id, base(6));
    const activeY = await createLead(scenario, { email: sharedEmail });

    const conflict = await repo.restore({
      leadId: deletedX.id,
      teamId: scenario.teamId,
      actorProfileId: scenario.manager.id,
      source: "app",
    });
    expect(conflict).toMatchObject({
      status: "conflict",
      field: "email",
      conflictingLeadId: activeY.id,
    });
    expect((await leadRow(deletedX.id))?.deletedAt).not.toBeNull();

    // Outro time com o mesmo e-mail nao conflita: o indice unico e por time.
    const otherEmail = `outro-time-${randomUUID()}@example.test`;
    const deletedZ = await createLead(scenario, { email: otherEmail });
    await softDelete(scenario, deletedZ.id, base(6));
    await createLead(otherTeam, { email: otherEmail });

    const noConflict = await repo.restore({
      leadId: deletedZ.id,
      teamId: scenario.teamId,
      actorProfileId: scenario.manager.id,
      source: "app",
    });
    expect(noConflict).toMatchObject({ status: "restored" });
  });
});
