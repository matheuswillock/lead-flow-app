import { afterAll, describe, expect, it } from "bun:test";
import { randomUUID } from "crypto";
import {
  LeadInTrashError,
  LeadPhysicalDeleteBlockedError,
} from "@/app/api/infra/data/repositories/leadSoftDelete/lead-soft-delete-extension";
import {
  captureError,
  cleanupLeadDeletionFixtures,
  loadPrisma,
  makeBackofficeLead,
  makeLead,
  makeScenario,
  readRowJson,
  type Scenario,
} from "./support";

/**
 * Extensão de lixeira no client da aplicação (Postgres real). Os dados são preparados com o client
 * da aplicação e as linhas conferidas por SQL puro (readRowJson), porque o client esconde a lixeira.
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
const prisma = await loadPrisma();

/** Manda o lead para a lixeira por SQL direto; o trigger grava purgeAfter sozinho. */
async function trashLead(leadId: string): Promise<void> {
  await prisma.$executeRawUnsafe(`UPDATE corretor_studio_leads SET "deletedAt" = now() WHERE id = $1::uuid`, leadId);
}

async function trashBackofficeLead(id: string): Promise<void> {
  await prisma.$executeRawUnsafe(`UPDATE backoffice_leads SET "deletedAt" = now() WHERE id = $1::uuid`, id);
}

async function trashedScenario(tag: string): Promise<Scenario> {
  const scenario = await makeScenario(tag);
  await trashLead(scenario.leadId);
  return scenario;
}

function newLeadCode(): string {
  return `EX${randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

afterAll(() => cleanupLeadDeletionFixtures());

describe("leituras de Lead escondem a lixeira", () => {
  it("findMany, findFirst, findFirstOrThrow, count, aggregate e groupBy não devolvem lead excluído", async () => {
    const s = await trashedScenario("ext-leitura");
    const where = { id: s.leadId };

    expect(await prisma.lead.findMany({ where })).toEqual([]);
    expect(await prisma.lead.findFirst({ where })).toBeNull();
    expect(await captureError(() => prisma.lead.findFirstOrThrow({ where }))).not.toBeNull();
    expect(await prisma.lead.count({ where })).toBe(0);
    const aggregated = await prisma.lead.aggregate({ where, _count: { _all: true } });
    expect(aggregated._count._all).toBe(0);
    expect(await prisma.lead.groupBy({ by: ["teamId"], where, _count: { _all: true } })).toEqual([]);
  });

  it("findUnique e findUniqueOrThrow não devolvem lead excluído, mesmo com a chave única", async () => {
    const s = await trashedScenario("ext-unico");

    expect(await prisma.lead.findUnique({ where: { id: s.leadId } })).toBeNull();
    expect(await prisma.lead.findUnique({ where: { leadCode: (await readRowJson("corretor_studio_leads", s.leadId))?.leadCode as string } })).toBeNull();
    expect(await captureError(() => prisma.lead.findUniqueOrThrow({ where: { id: s.leadId } }))).not.toBeNull();
  });

  it("findUnique aceita filtro extra além da chave única e continua achando o lead ativo", async () => {
    const s = await makeScenario("ext-unico-extra");

    const found = await prisma.lead.findUnique({ where: { id: s.leadId, teamId: s.teamId } });
    expect(found?.id).toBe(s.leadId);
    expect(await prisma.lead.findUnique({ where: { id: s.leadId, teamId: randomUUID() } })).toBeNull();
  });

  it("count sem argumentos não conta o lead que foi para a lixeira", async () => {
    const s = await makeScenario("ext-count-sem-args");
    const before = await prisma.lead.count();

    await trashLead(s.leadId);
    expect(await prisma.lead.count()).toBe(before - 1);
  });
});

describe("escritas de Lead não tocam lead excluído", () => {
  it("update rejeita lead excluído e não altera a linha", async () => {
    const s = await trashedScenario("ext-update");

    const error = await captureError(() => prisma.lead.update({ where: { id: s.leadId }, data: { name: "Alterado" } }));
    expect(error).not.toBeNull();
    expect((await readRowJson("corretor_studio_leads", s.leadId))?.name).toBe(`Lead ext-update`);
  });

  it("updateMany não atualiza lead excluído (count zero)", async () => {
    const s = await trashedScenario("ext-update-many");

    const result = await prisma.lead.updateMany({ where: { id: s.leadId }, data: { name: "Alterado" } });
    expect(result.count).toBe(0);
  });

  it("update de lead ativo continua funcionando", async () => {
    const s = await makeScenario("ext-update-ativo");

    const updated = await prisma.lead.update({ where: { id: s.leadId }, data: { name: "Renomeado" } });
    expect(updated.name).toBe("Renomeado");
  });
});

describe("opt-in: where que fala de deletedAt enxerga a lixeira", () => {
  it("deletedAt explícito, dentro de OR ou de AND, devolve o lead excluído", async () => {
    const s = await trashedScenario("ext-optin");

    expect(await prisma.lead.findMany({ where: { id: s.leadId, deletedAt: { not: null } } })).toHaveLength(1);
    expect(await prisma.lead.count({ where: { OR: [{ id: s.leadId, deletedAt: { not: null } }] } })).toBe(1);
    expect(await prisma.lead.count({ where: { AND: [{ id: s.leadId }, { deletedAt: { not: null } }] } })).toBe(1);
    expect(await prisma.lead.findUnique({ where: { id: s.leadId, deletedAt: { not: null } } })).not.toBeNull();
  });
});

describe("upsert e delete", () => {
  it("upsert sobre chave de lead excluído falha com erro claro e não cria nem ressuscita", async () => {
    const s = await trashedScenario("ext-upsert-lixeira");

    const error = await captureError(() =>
      prisma.lead.upsert({
        where: { id: s.leadId },
        create: { leadCode: newLeadCode(), managerId: s.manager.id, teamId: s.teamId, name: "Novo", status: "new_opportunity" },
        update: { name: "Alterado" },
      }),
    );
    expect(error).toBeInstanceOf(LeadInTrashError);
    expect((await readRowJson("corretor_studio_leads", s.leadId))?.name).toBe("Lead ext-upsert-lixeira");
  });

  it("upsert sobre lead ativo atualiza normalmente", async () => {
    const s = await makeScenario("ext-upsert-ativo");

    const upserted = await prisma.lead.upsert({
      where: { id: s.leadId },
      create: { leadCode: newLeadCode(), managerId: s.manager.id, teamId: s.teamId, name: "Novo", status: "new_opportunity" },
      update: { name: "Atualizado" },
    });
    expect(upserted.name).toBe("Atualizado");
  });

  it("delete e deleteMany de Lead lançam erro claro e a linha continua no banco", async () => {
    const s = await makeScenario("ext-delete");

    const single = await captureError(() => prisma.lead.delete({ where: { id: s.leadId } }));
    const many = await captureError(() => prisma.lead.deleteMany({ where: { id: s.leadId } }));
    expect(single).toBeInstanceOf(LeadPhysicalDeleteBlockedError);
    expect(many).toBeInstanceOf(LeadPhysicalDeleteBlockedError);
    expect(await readRowJson("corretor_studio_leads", s.leadId)).not.toBeNull();
  });
});

describe("agendamento, carteira, finalização e tarefas seguem o lead pai", () => {
  it("leadsSchedule some quando o lead vai para a lixeira, mas o lead ativo continua visível", async () => {
    const live = await makeScenario("ext-agenda-ativo");
    const trashed = await trashedScenario("ext-agenda-lixeira");

    expect(await prisma.leadsSchedule.findUnique({ where: { leadId: live.leadId } })).not.toBeNull();
    expect(await prisma.leadsSchedule.findUnique({ where: { leadId: trashed.leadId } })).toBeNull();
    expect(await prisma.leadsSchedule.count({ where: { leadId: trashed.leadId } })).toBe(0);
    expect(await prisma.leadsSchedule.findMany({ where: { leadId: trashed.leadId } })).toEqual([]);
  });

  it("filtro de lead que já existe é preservado (não é sobrescrito)", async () => {
    const s = await makeScenario("ext-agenda-filtro");

    const found = await prisma.leadsSchedule.findMany({ where: { lead: { teamId: s.teamId } } });
    expect(found.map((row) => row.leadId)).toContain(s.leadId);
    const other = await prisma.leadsSchedule.findMany({ where: { lead: { teamId: randomUUID() } } });
    expect(other).toEqual([]);
  });

  it("carteira (leadPortfolio) e finalização (leadFinalized) somem com o lead na lixeira", async () => {
    const s = await makeScenario("ext-carteira");
    await prisma.leadPortfolio.create({ data: { leadId: s.leadId, teamId: s.teamId } });
    await prisma.leadFinalized.create({
      data: { leadId: s.leadId, finalizedDateAt: new Date(), startDateAt: new Date(), duration: 10, amount: 1000 },
    });
    expect(await prisma.leadPortfolio.count({ where: { leadId: s.leadId } })).toBe(1);
    expect(await prisma.leadFinalized.count({ where: { leadId: s.leadId } })).toBe(1);

    await trashLead(s.leadId);
    expect(await prisma.leadPortfolio.findMany({ where: { leadId: s.leadId } })).toEqual([]);
    expect(await prisma.leadFinalized.findFirst({ where: { leadId: s.leadId } })).toBeNull();
  });

  it("tarefa de lead na lixeira some de findMany e findUnique; tarefa de lead ativo continua", async () => {
    const live = await makeScenario("ext-tarefa-ativo");
    const trashed = await makeScenario("ext-tarefa-lixeira");
    const liveTask = await prisma.task.create({
      data: { leadId: live.leadId, title: "Ligar", taskType: "call", body: "", createdBy: live.manager.id },
    });
    const trashedTask = await prisma.task.create({
      data: { leadId: trashed.leadId, title: "Ligar", taskType: "call", body: "", createdBy: trashed.manager.id },
    });
    await trashLead(trashed.leadId);

    expect(await prisma.task.findUnique({ where: { id: liveTask.id } })).not.toBeNull();
    expect(await prisma.task.findUnique({ where: { id: trashedTask.id } })).toBeNull();
    const visible = await prisma.task.findMany({ where: { id: { in: [liveTask.id, trashedTask.id] } } });
    expect(visible.map((task) => task.id)).toEqual([liveTask.id]);
  });
});

describe("transações", () => {
  it("leitura dentro de $transaction interativa esconde a lixeira", async () => {
    const s = await trashedScenario("ext-tx-interativa");

    const found = await prisma.$transaction(async (tx) => tx.lead.findMany({ where: { id: s.leadId } }));
    expect(found).toEqual([]);
  });

  it("leitura em $transaction em lista também esconde a lixeira", async () => {
    const s = await trashedScenario("ext-tx-lista");

    const [found] = await prisma.$transaction([prisma.lead.findMany({ where: { id: s.leadId } })]);
    expect(found).toEqual([]);
  });

  it("delete dentro de transação interativa é bloqueado", async () => {
    const s = await makeScenario("ext-tx-delete");

    const error = await captureError(() =>
      prisma.$transaction(async (tx) => tx.lead.delete({ where: { id: s.leadId } })),
    );
    expect(error).toBeInstanceOf(LeadPhysicalDeleteBlockedError);
    expect(await readRowJson("corretor_studio_leads", s.leadId)).not.toBeNull();
  });
});

describe("BackofficeLead segue as mesmas regras", () => {
  it("leitura, update, upsert e delete respeitam a lixeira", async () => {
    const id = await makeBackofficeLead("Lead backoffice ext");
    await trashBackofficeLead(id);

    expect(await prisma.backofficeLead.findMany({ where: { id } })).toEqual([]);
    expect(await prisma.backofficeLead.findUnique({ where: { id } })).toBeNull();
    expect(await captureError(() => prisma.backofficeLead.update({ where: { id }, data: { name: "x" } }))).not.toBeNull();
    expect(
      await captureError(() =>
        prisma.backofficeLead.upsert({ where: { id }, create: { name: "x" }, update: { name: "y" } }),
      ),
    ).toBeInstanceOf(LeadInTrashError);
    expect(
      await captureError(() => prisma.backofficeLead.delete({ where: { id } })),
    ).toBeInstanceOf(LeadPhysicalDeleteBlockedError);
    expect(
      await captureError(() => prisma.backofficeLead.deleteMany({ where: { id } })),
    ).toBeInstanceOf(LeadPhysicalDeleteBlockedError);
    expect(await readRowJson("backoffice_leads", id)).not.toBeNull();
  });
});
