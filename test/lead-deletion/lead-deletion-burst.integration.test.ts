import { describe, expect, it } from "bun:test";
import {
  at,
  countSoftDeleted,
  createLead,
  createScenario,
  leadRow,
  loadLeadDeletionRepository,
  loadPrisma,
  type Scenario,
} from "./burst-support";

// RED contra Postgres: leadDeletionRepository e as tabelas de trava ainda nao
// existem. Rodar com DATABASE_URL apontando para o banco do stack de testes.
// Sem `skip`: se o banco nao estiver pronto, o teste falha, nao some.

const FIVE_MIN_MS = 5 * 60_000;
const PAUSE_MS = 15 * 60_000;

async function softDeleteAt(scenario: Scenario, actorId: string, leadId: string, now: Date) {
  const repo = await loadLeadDeletionRepository();
  return repo.softDelete({
    leadId,
    teamId: scenario.teamId,
    actorProfileId: actorId,
    source: "app",
    now,
  });
}

/** Cinco exclusoes em sequencia a partir de `start` (1 por segundo). Devolve a ultima. */
async function deleteFiveFrom(scenario: Scenario, actorId: string, leadIds: string[], start: Date) {
  let last: Awaited<ReturnType<typeof softDeleteAt>> | undefined;
  for (let index = 0; index < 5; index += 1) {
    last = await softDeleteAt(scenario, actorId, leadIds[index] as string, new Date(start.getTime() + index * 1000));
  }
  return last as Awaited<ReturnType<typeof softDeleteAt>>;
}

async function purgeAt(scenario: Scenario, lead: { id: string; leadCode: string }, now: Date) {
  const repo = await loadLeadDeletionRepository();
  const result = await repo.purgeNow({
    leadId: lead.id,
    teamId: scenario.teamId,
    actorProfileId: scenario.manager.id,
    confirmLeadCode: lead.leadCode,
    now,
  });
  expect(result).toMatchObject({ status: "purged" });
}

function kindsByLead(snapshot: unknown): [string, string][] {
  return (snapshot as { leadId: string; kind: string }[]).map((row) => [row.leadId, row.kind]);
}

describe("trava de exclusao em serie (Postgres)", () => {
  it("5 exclusoes pausam o time; a 6a volta paused e nao altera o lead", async () => {
    const scenario = await createScenario();
    const leads = [];
    for (let index = 0; index < 6; index += 1) leads.push(await createLead(scenario));

    const fifth = await deleteFiveFrom(
      scenario,
      scenario.manager.id,
      leads.slice(0, 5).map((lead) => lead.id),
      at(0),
    );
    expect(fifth).toMatchObject({
      status: "deleted",
      series: { seriesNumber: 1, pausedUntil: at(4000 + PAUSE_MS) },
    });

    const sixth = await softDeleteAt(scenario, scenario.manager.id, leads[5]!.id, at(5000));
    expect(sixth).toMatchObject({
      status: "paused",
      pausedUntil: at(4000 + PAUSE_MS),
      retryAfterSeconds: 899,
    });

    const row = await leadRow(leads[5]!.id);
    expect(row?.deletedAt).toBeNull();
    expect(row?.purgeAfter).toBeNull();
    expect(row?.status).toBe("new_opportunity");
  });

  it("a pausa vale para outro usuario do mesmo time e nao para outro time", async () => {
    const teamA = await createScenario();
    const teamB = await createScenario();

    const leadsA = [];
    for (let index = 0; index < 6; index += 1) leadsA.push(await createLead(teamA));
    await deleteFiveFrom(teamA, teamA.manager.id, leadsA.slice(0, 5).map((lead) => lead.id), at(0));

    const operatorInSameTeam = await softDeleteAt(teamA, teamA.operator.id, leadsA[5]!.id, at(5000));
    expect(operatorInSameTeam).toMatchObject({ status: "paused" });

    const leadB = await createLead(teamB);
    const otherTeam = await softDeleteAt(teamB, teamB.manager.id, leadB.id, at(5000));
    expect(otherTeam).toMatchObject({ status: "deleted", series: null });
  });

  it("10 exclusoes simultaneas resultam em exatamente 5 excluidas e 1 serie", async () => {
    const scenario = await createScenario();
    const leads = [];
    for (let index = 0; index < 10; index += 1) leads.push(await createLead(scenario));

    const results = await Promise.all(
      leads.map((lead) => softDeleteAt(scenario, scenario.manager.id, lead.id, at(0))),
    );

    expect(results.filter((result) => result.status === "deleted")).toHaveLength(5);
    expect(results.filter((result) => result.status === "paused")).toHaveLength(5);

    const prisma = await loadPrisma();
    const bursts = await prisma.leadDeletionBurst.count({ where: { teamId: scenario.teamId } });
    expect(bursts).toBe(1);

    expect(await countSoftDeleted(leads.map((lead) => lead.id))).toBe(5);
  });

  it("3 series geram o alerta uma unica vez, com uma entrega por destinatario", async () => {
    const scenario = await createScenario();
    const leads = [];
    for (let index = 0; index < 15; index += 1) leads.push(await createLead(scenario));

    // Serie n comeca no fim da pausa da anterior; a 5a exclusao abre a serie 4s depois.
    const starts = [at(0)];
    starts.push(new Date(starts[0]!.getTime() + 4000 + PAUSE_MS));
    starts.push(new Date(starts[1]!.getTime() + 4000 + PAUSE_MS));

    const seriesResults = [];
    for (let series = 0; series < 3; series += 1) {
      const batch = leads.slice(series * 5, series * 5 + 5).map((lead) => lead.id);
      seriesResults.push(await deleteFiveFrom(scenario, scenario.manager.id, batch, starts[series]!));
    }

    expect(seriesResults[0]).toMatchObject({ series: { seriesNumber: 1, sendAlertEmail: false } });
    expect(seriesResults[1]).toMatchObject({ series: { seriesNumber: 2, sendAlertEmail: false } });
    expect(seriesResults[2]).toMatchObject({ series: { seriesNumber: 3, sendAlertEmail: true } });

    const prisma = await loadPrisma();
    const bursts = await prisma.leadDeletionBurst.findMany({
      where: { teamId: scenario.teamId },
      orderBy: { openedAt: "asc" },
    });
    expect(bursts).toHaveLength(3);
    expect(bursts.filter((burst) => burst.alertTriggered)).toHaveLength(1);

    const deliveries = await prisma.leadDeletionAlertDelivery.findMany({
      where: { teamId: scenario.teamId },
    });
    expect(deliveries).toHaveLength(2);
    expect(deliveries.map((delivery) => delivery.recipientEmail).sort()).toEqual(
      [scenario.master.email, scenario.manager.email].sort(),
    );
    expect(deliveries.some((delivery) => delivery.recipientEmail === scenario.operator.email)).toBe(false);
    expect(deliveries.every((delivery) => delivery.burstId === bursts[2]!.id)).toBe(true);
  });

  it("purgeNow conta para o limite e exige o codigo correto", async () => {
    const scenario = await createScenario();
    const trash = await createLead(scenario);
    const others = [];
    for (let index = 0; index < 4; index += 1) others.push(await createLead(scenario));

    // Exclusao 1 (lixeira) e 2 a 4 (demais) somam 4; a purga do lixo e a 5a.
    const trashed = await softDeleteAt(scenario, scenario.manager.id, trash.id, at(0));
    expect(trashed).toMatchObject({ status: "deleted" });
    for (let index = 0; index < 3; index += 1) {
      const result = await softDeleteAt(scenario, scenario.manager.id, others[index]!.id, at(1000 * (index + 1)));
      expect(result).toMatchObject({ status: "deleted" });
    }

    const repo = await loadLeadDeletionRepository();

    const mismatch = await repo.purgeNow({
      leadId: trash.id,
      teamId: scenario.teamId,
      actorProfileId: scenario.manager.id,
      confirmLeadCode: "CODIGO-ERRADO",
      now: at(4000),
    });
    expect(mismatch).toMatchObject({ status: "code_mismatch" });
    const stillThere = await leadRow(trash.id);
    expect(stillThere).not.toBeNull();
    expect(stillThere?.deletedAt).not.toBeNull();

    const purged = await repo.purgeNow({
      leadId: trash.id,
      teamId: scenario.teamId,
      actorProfileId: scenario.manager.id,
      confirmLeadCode: trash.leadCode,
      now: at(5000),
    });
    expect(purged).toMatchObject({ status: "purged", series: { seriesNumber: 1 } });
    expect(await leadRow(trash.id)).toBeNull();

    const afterPurge = await softDeleteAt(scenario, scenario.manager.id, others[3]!.id, at(6000));
    expect(afterPurge).toMatchObject({ status: "paused" });
  });

  it("lixeira e purga do mesmo lead contam duas vezes, com uma linha por lead no snapshot", async () => {
    const scenario = await createScenario();
    const leads = [];
    for (let index = 0; index < 3; index += 1) leads.push(await createLead(scenario));

    await softDeleteAt(scenario, scenario.manager.id, leads[0]!.id, at(0));
    await purgeAt(scenario, leads[0]!, at(1000));
    await softDeleteAt(scenario, scenario.manager.id, leads[1]!.id, at(2000));
    await purgeAt(scenario, leads[1]!, at(3000));
    const fifth = await softDeleteAt(scenario, scenario.manager.id, leads[2]!.id, at(4000));
    expect(fifth).toMatchObject({ status: "deleted", series: { seriesNumber: 1 } });

    const prisma = await loadPrisma();
    const burst = await prisma.leadDeletionBurst.findFirstOrThrow({ where: { teamId: scenario.teamId } });
    expect(kindsByLead(burst.snapshot)).toEqual([
      [leads[0]!.id, "purge"],
      [leads[1]!.id, "purge"],
      [leads[2]!.id, "soft"],
    ]);
  });

  it("lead purgado entre as series continua no relatorio do alerta", async () => {
    const scenario = await createScenario();
    const leads: Awaited<ReturnType<typeof createLead>>[] = [];
    for (let index = 0; index < 15; index += 1) leads.push(await createLead(scenario));
    const batch = (series: number) => leads.slice(series * 5, series * 5 + 5).map((lead) => lead.id);
    const cycle = 4000 + PAUSE_MS;

    await deleteFiveFrom(scenario, scenario.manager.id, batch(0), at(0));
    await purgeAt(scenario, leads[0]!, at(cycle));
    // Fora da janela de 5 minutos: a purga nao entra em nenhuma serie por conta propria.
    const second = cycle + FIVE_MIN_MS + 1000;
    await deleteFiveFrom(scenario, scenario.manager.id, batch(1), at(second));
    const alert = await deleteFiveFrom(scenario, scenario.manager.id, batch(2), at(second + cycle));
    expect(alert).toMatchObject({ series: { seriesNumber: 3, sendAlertEmail: true } });

    const prisma = await loadPrisma();
    const burst = await prisma.leadDeletionBurst.findFirstOrThrow({
      where: { teamId: scenario.teamId, alertTriggered: true },
    });
    const kinds = new Map(kindsByLead(burst.snapshot));
    expect([...kinds.keys()].sort()).toEqual(leads.map((lead) => lead.id).sort());
    expect(kinds.get(leads[0]!.id)).toBe("purge");
    expect(kinds.get(leads[1]!.id)).toBe("soft");
  });
});
