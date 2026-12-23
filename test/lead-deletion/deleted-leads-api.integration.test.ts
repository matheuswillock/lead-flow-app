import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test";
import { randomUUID } from "crypto";
import {
  addMember,
  cleanupLeadDeletionFixtures,
  inAuditContext,
  loadPrisma,
  makeActor,
  makeBackofficeLead,
  makeLead,
  makeTeam,
  readAuditForLead,
  readRowJson,
  type Actor,
} from "./support";

/**
 * Lixeira pela camada real (use cases + repositórios + Postgres): filtros combinados, paginação
 * estável, ordenação, mesclado, isolamento entre times, time excluído e desfazer do formulário público.
 *
 * O lead vai para a lixeira por SQL com contexto de auditoria (o trigger grava SOFT_DELETE/MERGE), e
 * não pela trava de exclusão, para não esgotar o limite de 5 exclusões por time em 5 minutos.
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
mock.module("server-only", () => ({}));
const prisma = await loadPrisma();
const IMPORT_TIMEOUT_MS = 60_000;

type Modules = {
  ListDeletedLeadsUseCase: typeof import("@/app/api/useCases/deletedLeads/ListDeletedLeadsUseCase").ListDeletedLeadsUseCase;
  ListDeletedLeadAuditUseCase: typeof import("@/app/api/useCases/deletedLeads/ListDeletedLeadAuditUseCase").ListDeletedLeadAuditUseCase;
  RestoreDeletedLeadUseCase: typeof import("@/app/api/useCases/deletedLeads/RestoreDeletedLeadUseCase").RestoreDeletedLeadUseCase;
  deletedLeadListParamsSchema: typeof import("@/app/api/useCases/deletedLeads/deletedLeadQuery").deletedLeadListParamsSchema;
  saoPauloDay: typeof import("@/app/api/useCases/deletedLeads/deletedLeadQuery").saoPauloDay;
  addDays: typeof import("@/app/api/useCases/deletedLeads/deletedLeadQuery").addDays;
  leadDeletionRepository: typeof import("@/app/api/infra/data/repositories/leadDeletion/LeadDeletionRepository").leadDeletionRepository;
  BackofficeLeadRepository: typeof import("@/app/api/infra/data/repositories/backoffice/backofficeLead/BackofficeLeadRepository").BackofficeLeadRepository;
};

let modules: Modules;

beforeAll(async () => {
  modules = {
    ListDeletedLeadsUseCase: (await import("@/app/api/useCases/deletedLeads/ListDeletedLeadsUseCase")).ListDeletedLeadsUseCase,
    ListDeletedLeadAuditUseCase: (await import("@/app/api/useCases/deletedLeads/ListDeletedLeadAuditUseCase")).ListDeletedLeadAuditUseCase,
    RestoreDeletedLeadUseCase: (await import("@/app/api/useCases/deletedLeads/RestoreDeletedLeadUseCase")).RestoreDeletedLeadUseCase,
    deletedLeadListParamsSchema: (await import("@/app/api/useCases/deletedLeads/deletedLeadQuery")).deletedLeadListParamsSchema,
    saoPauloDay: (await import("@/app/api/useCases/deletedLeads/deletedLeadQuery")).saoPauloDay,
    addDays: (await import("@/app/api/useCases/deletedLeads/deletedLeadQuery")).addDays,
    leadDeletionRepository: (await import("@/app/api/infra/data/repositories/leadDeletion/LeadDeletionRepository")).leadDeletionRepository,
    BackofficeLeadRepository: (await import("@/app/api/infra/data/repositories/backoffice/backofficeLead/BackofficeLeadRepository")).BackofficeLeadRepository,
  };
}, IMPORT_TIMEOUT_MS);

afterAll(() => cleanupLeadDeletionFixtures());

const NOW = () => new Date();

/** Manda um lead para a lixeira pelo banco, com o autor e a origem informados. */
async function trashLead(
  leadId: string,
  actor: Actor,
  options: { source?: string; mergedIntoLeadId?: string } = {},
): Promise<void> {
  const merged = options.mergedIntoLeadId !== undefined;
  await inAuditContext(
    {
      actorProfileId: actor.id,
      source: options.source ?? "app",
      event: merged ? "MERGE" : undefined,
      metadata: merged ? { mergedIntoLeadId: options.mergedIntoLeadId } : undefined,
    },
    (tx) => tx.$executeRaw`
      UPDATE corretor_studio_leads
         SET "deletedAt" = now(), "deletedByProfileId" = ${actor.id}::uuid
       WHERE id = ${leadId}::uuid`,
  );
}

async function seedTeam(tag: string) {
  const master = await makeActor(`${tag}-master`);
  const manager = await makeActor(`${tag}-manager`);
  const operator = await makeActor(`${tag}-operator`);
  const teamId = await makeTeam(master.id, `Time ${tag}`);
  await addMember(teamId, manager.id, "manager", []);
  await addMember(teamId, operator.id, "operator", ["SDR"]);
  return { master, manager, operator, teamId };
}

async function listTeam(teamId: string, query: Record<string, unknown> = {}) {
  const params = modules.deletedLeadListParamsSchema.parse(query);
  const useCase = new modules.ListDeletedLeadsUseCase({ repository: modules.leadDeletionRepository, now: NOW });
  const output = await useCase.execute({ scope: { kind: "team", teamId }, params });
  return output.result as {
    items: Array<Record<string, unknown>>;
    total: number;
    page: number;
    totalPages: number;
    options: { deletedBy: Array<{ id: string; name: string }> };
  };
}

describe("lixeira do app: paginação, filtros e ordenação", () => {
  it("paginação estável: 12 leads em páginas de 10 não se repetem nem somem", async () => {
    const seed = await seedTeam("pag");
    for (let index = 0; index < 12; index += 1) {
      const leadId = await makeLead(seed.teamId, seed.manager.id, `Pag ${index}`);
      await trashLead(leadId, seed.manager);
    }

    const first = await listTeam(seed.teamId, { pageSize: "10", page: "1" });
    const second = await listTeam(seed.teamId, { pageSize: "10", page: "2" });

    expect(first.total).toBe(12);
    expect(first.totalPages).toBe(2);
    expect(first.items).toHaveLength(10);
    expect(second.items).toHaveLength(2);
    const ids = [...first.items, ...second.items].map((item) => item.id);
    expect(new Set(ids).size).toBe(12);
  });

  it("filtros combinados: busca, quem excluiu e origem juntos", async () => {
    const seed = await seedTeam("comb");
    const alfaSul = await makeLead(seed.teamId, seed.manager.id, "Alfa Sul");
    const alfaNorte = await makeLead(seed.teamId, seed.manager.id, "Alfa Norte");
    const beta = await makeLead(seed.teamId, seed.manager.id, "Beta");
    await trashLead(alfaSul, seed.manager, { source: "app" });
    await trashLead(alfaNorte, seed.manager, { source: "mcp" });
    await trashLead(beta, seed.operator, { source: "app" });

    const busca = await listTeam(seed.teamId, { q: "Alfa" });
    expect(busca.total).toBe(2);

    const porAutor = await listTeam(seed.teamId, { q: "Alfa", deletedBy: seed.manager.id });
    expect(porAutor.total).toBe(2);

    const combinado = await listTeam(seed.teamId, { q: "Alfa", deletedBy: seed.manager.id, source: "app" });
    expect(combinado.total).toBe(1);
    expect(combinado.items[0]?.name).toBe("Alfa Sul");

    const opcoes = await listTeam(seed.teamId, { q: "Beta" });
    const autores = opcoes.options.deletedBy.map((option) => option.id);
    expect(autores).toEqual(expect.arrayContaining([seed.manager.id, seed.operator.id]));
  });

  it("ordenação: os mais recentes primeiro por padrão e purgeAfter crescente quando pedido", async () => {
    const seed = await seedTeam("ord");
    for (let index = 0; index < 3; index += 1) {
      const leadId = await makeLead(seed.teamId, seed.manager.id, `Ord ${index}`);
      await trashLead(leadId, seed.manager);
    }

    const padrao = await listTeam(seed.teamId);
    const datas = padrao.items.map((item) => Date.parse(String(item.deletedAt)));
    expect(datas).toEqual([...datas].sort((a, b) => b - a));

    const porPurga = await listTeam(seed.teamId, { sort: "purgeAfter", dir: "asc" });
    const purgas = porPurga.items.map((item) => Date.parse(String(item.purgeAfter)));
    expect(purgas).toEqual([...purgas].sort((a, b) => a - b));
  });

  it("filtro de data: o último dia entra inteiro", async () => {
    const seed = await seedTeam("dia");
    const leadId = await makeLead(seed.teamId, seed.manager.id, "Dia Final");
    await trashLead(leadId, seed.manager);

    const hoje = modules.saoPauloDay(new Date());
    const incluindoHoje = await listTeam(seed.teamId, { from: hoje, to: hoje });
    expect(incluindoHoje.total).toBe(1);

    const ateOntem = modules.addDays(hoje, -1);
    const ontem = await listTeam(seed.teamId, { from: ateOntem, to: ateOntem });
    expect(ontem.total).toBe(0);
  });
});

describe("lixeira do app: mesclagem, isolamento e time excluído", () => {
  it("lead mesclado: não pode ser restaurado e aponta para o lead de destino do mesmo time", async () => {
    const seed = await seedTeam("mesc");
    const target = await makeLead(seed.teamId, seed.manager.id, "Destino");
    const merged = await makeLead(seed.teamId, seed.manager.id, "Mesclado Unico");
    await trashLead(merged, seed.manager, { mergedIntoLeadId: target });

    const list = await listTeam(seed.teamId, { q: "Mesclado Unico" });
    const item = list.items[0] as Record<string, unknown>;
    const targetRow = await readRowJson("corretor_studio_leads", target);

    expect(item.merged).toBe(true);
    expect(item.canRestore).toBe(false);
    expect(item.mergedIntoLeadId).toBe(target);
    expect(item.mergedIntoLeadCode).toBe(targetRow?.leadCode);
  });

  it("isolamento: outro time não vê a lixeira nem a trilha de um lead excluído", async () => {
    const dono = await seedTeam("iso-a");
    const outro = await seedTeam("iso-b");
    const leadId = await makeLead(dono.teamId, dono.manager.id, "Sigiloso Isolado");
    await trashLead(leadId, dono.manager);

    const listaOutro = await listTeam(outro.teamId, { q: "Sigiloso Isolado" });
    expect(listaOutro.total).toBe(0);

    const audit = new modules.ListDeletedLeadAuditUseCase({ repository: modules.leadDeletionRepository });
    const trailOutro = await audit.execute({ leadId, teamId: outro.teamId });
    expect(trailOutro.isValid).toBe(false);
    expect(trailOutro.result).toEqual({ status: "not_found" });

    const trailDono = await audit.execute({ leadId, teamId: dono.teamId });
    expect(trailDono.isValid).toBe(true);
    const items = trailDono.result.items as Array<Record<string, unknown>>;
    expect(items.every((entry) => !("teamId" in entry))).toBe(true);
  });

  it("time excluído: o lead aparece no backoffice com canRestore falso e teamDeleted verdadeiro", async () => {
    const seed = await seedTeam("tdel");
    const leadId = await makeLead(seed.teamId, seed.manager.id, "Time Excluido Lead");
    await trashLead(leadId, seed.manager);
    await prisma.team.update({ where: { id: seed.teamId }, data: { deletedAt: new Date() } });

    const useCase = new modules.ListDeletedLeadsUseCase({ repository: modules.leadDeletionRepository, now: NOW });
    const output = await useCase.execute({
      scope: { kind: "backoffice", leadKinds: ["studio"] },
      params: modules.deletedLeadListParamsSchema.parse({ q: "Time Excluido Lead" }),
    });
    const item = (output.result.items as Array<Record<string, unknown>>)[0];

    expect(item?.teamDeleted).toBe(true);
    expect(item?.canRestore).toBe(false);
    expect(item?.teamName).toEqual(expect.stringContaining("Time tdel"));
  });

  it("restaurar lead de time excluído devolve team_deleted e mantém o lead na lixeira", async () => {
    const seed = await seedTeam("rtdel");
    const leadId = await makeLead(seed.teamId, seed.manager.id, "Restaurar Bloqueado");
    await trashLead(leadId, seed.manager);
    await prisma.team.update({ where: { id: seed.teamId }, data: { deletedAt: new Date() } });

    const restore = new modules.RestoreDeletedLeadUseCase({
      repository: modules.leadDeletionRepository,
      leads: { findLeadSummary: async () => null },
      googleMeetings: { leadHasGoogleMeeting: async () => false },
    });
    const output = await restore.execute({
      leadId,
      kind: "studio",
      teamId: seed.teamId,
      actorProfileId: seed.master.id,
      source: "backoffice",
    });

    expect(output.result).toEqual({ status: "team_deleted" });
    const row = await readRowJson("corretor_studio_leads", leadId);
    expect(row?.deletedAt).not.toBeNull();
  });
});

describe("lixeira do backoffice e desfazer do formulário público", () => {
  it("lead de backoffice aparece no escopo backoffice, sem código e restaurável", async () => {
    const actor = await makeActor("bo-lista");
    const name = `Backoffice ${randomUUID().slice(0, 8)}`;
    const leadId = await makeBackofficeLead(name);
    await new modules.BackofficeLeadRepository().delete(leadId, { actorProfileId: actor.id });

    const useCase = new modules.ListDeletedLeadsUseCase({ repository: modules.leadDeletionRepository, now: NOW });
    const output = await useCase.execute({
      scope: { kind: "backoffice", leadKinds: ["backoffice"] },
      params: modules.deletedLeadListParamsSchema.parse({ q: name }),
    });
    const item = (output.result.items as Array<Record<string, unknown>>)[0];

    expect(item?.kind).toBe("backoffice");
    expect(item?.leadCode).toBeNull();
    expect(item?.teamId).toBeNull();
    expect(item?.canRestore).toBe(true);
  });

  it("exclusão por operador libera a chave externa: reenvio, restauração e valor antigo no before da auditoria", async () => {
    const operator = await makeActor("bo-key-op");
    const externalId = `ext-${randomUUID()}`;
    const first = await makeBackofficeLead(`Primeiro ${externalId}`);
    await prisma.backofficeLead.update({ where: { id: first }, data: { sourceExternalId: externalId } });

    await new modules.BackofficeLeadRepository().delete(first, { actorProfileId: operator.id });

    const second = await makeBackofficeLead(`Segundo ${externalId}`);
    await prisma.backofficeLead.update({ where: { id: second }, data: { sourceExternalId: externalId } });

    const restored = await modules.leadDeletionRepository.restore({
      leadId: first,
      teamId: null,
      actorProfileId: operator.id,
      source: "backoffice",
    });
    expect(restored.status).toBe("restored");

    const audit = await readAuditForLead(first);
    const softDelete = audit.find((entry) => entry.event === "SOFT_DELETE");
    expect(softDelete?.before?.sourceExternalId).toBe(externalId);
  });

  it("desfazer do formulário público solta a chave externa e permite reenviar o mesmo contato", async () => {
    const externalId = `ext-${randomUUID()}`;
    const first = await makeBackofficeLead(`Form ${externalId}`);
    await prisma.backofficeLead.update({ where: { id: first }, data: { sourceExternalId: externalId } });

    await new modules.BackofficeLeadRepository().delete(first, { actorProfileId: null, source: "public_form" });

    const row = await readRowJson("backoffice_leads", first);
    expect(row?.sourceExternalId).toBeNull();
    expect(row?.deletedAt).not.toBeNull();

    const resend = await makeBackofficeLead(`Reenvio ${externalId}`);
    await prisma.backofficeLead.update({ where: { id: resend }, data: { sourceExternalId: externalId } });

    const audit = await readAuditForLead(first);
    const softDelete = audit.find((entry) => entry.event === "SOFT_DELETE");
    expect(softDelete?.actorProfileId).toBeNull();
    expect(softDelete?.metadata?.source).toBe("public_form");
  });
});

describe("lixeira do backoffice por cliente (masterId)", () => {
  /** Dois clientes com o mesmo termo de busca. O cliente A tem um time excluído. */
  async function seedTwoClients(token: string) {
    const clientA = await seedTeam(`cli-a-${token}`);
    const clientB = await seedTeam(`cli-b-${token}`);
    const secondTeamA = await makeTeam(clientA.master.id, `Segundo time ${token}`);

    const leadA = await makeLead(clientA.teamId, clientA.manager.id, `${token} lead A`);
    await trashLead(leadA, clientA.manager);
    const leadSecondA = await makeLead(secondTeamA, clientA.manager.id, `${token} lead time A2`);
    await trashLead(leadSecondA, clientA.manager);
    const leadB = await makeLead(clientB.teamId, clientB.manager.id, `${token} lead B`);
    await trashLead(leadB, clientB.manager);

    await prisma.team.update({ where: { id: secondTeamA }, data: { deletedAt: new Date() } });
    return { clientA, clientB, secondTeamA, leadA, leadSecondA, leadB };
  }

  async function listForClient(masterId: string | null, token: string) {
    const useCase = new modules.ListDeletedLeadsUseCase({ repository: modules.leadDeletionRepository, now: NOW });
    const output = await useCase.execute({
      scope: { kind: "backoffice", leadKinds: ["studio"], masterId },
      params: modules.deletedLeadListParamsSchema.parse({ q: token }),
    });
    return output.result as {
      items: Array<Record<string, unknown>>;
      total: number;
      options: { deletedBy: Array<{ id: string; name: string }> };
    };
  }

  it("masterId traz só os leads de estúdio do cliente, inclusive os de time excluído", async () => {
    const token = `CLI${randomUUID().slice(0, 8)}`;
    const { leadA, leadSecondA, leadB, clientA } = await seedTwoClients(token);

    const result = await listForClient(clientA.master.id, token);
    const ids = result.items.map((item) => item.id);

    expect(result.total).toBe(2);
    expect(ids).toEqual(expect.arrayContaining([leadA, leadSecondA]));
    expect(ids).not.toContain(leadB);
    const secondTeamRow = result.items.find((item) => item.id === leadSecondA);
    expect(secondTeamRow?.teamDeleted).toBe(true);
    expect(secondTeamRow?.canRestore).toBe(false);
  });

  it("as opções de quem excluiu respeitam o cliente: não aparece autor de outro cliente", async () => {
    const token = `OPC${randomUUID().slice(0, 8)}`;
    const { clientA, clientB } = await seedTwoClients(token);

    const result = await listForClient(clientA.master.id, token);
    const authors = result.options.deletedBy.map((option) => option.id);

    expect(authors).toContain(clientA.manager.id);
    expect(authors).not.toContain(clientB.manager.id);
  });

  it("sem masterId o escopo continua o de todos os times (não quebra a visão atual)", async () => {
    const token = `TDS${randomUUID().slice(0, 8)}`;
    const { leadA, leadB } = await seedTwoClients(token);

    const result = await listForClient(null, token);
    const ids = result.items.map((item) => item.id);

    expect(ids).toEqual(expect.arrayContaining([leadA, leadB]));
  });

  it("a lista do app ignora masterId da URL e segue só o time da sessão", async () => {
    const token = `APP${randomUUID().slice(0, 8)}`;
    const { clientA, clientB, leadA, leadB } = await seedTwoClients(token);

    const params = modules.deletedLeadListParamsSchema.parse({ q: token, masterId: clientB.master.id });
    const useCase = new modules.ListDeletedLeadsUseCase({ repository: modules.leadDeletionRepository, now: NOW });
    const output = await useCase.execute({ scope: { kind: "team", teamId: clientA.teamId }, params });
    const ids = (output.result.items as Array<Record<string, unknown>>).map((item) => item.id);

    expect(ids).toEqual([leadA]);
    expect(ids).not.toContain(leadB);
  });
});
