import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test";
import { randomUUID } from "crypto";
import type { DeletedLeadAuditEntry } from "@/app/api/useCases/deletedLeads/deletedLeadView";
import type { DeletedLeadCard } from "@/lib/leads/deleted-lead-card";
import {
  cleanupLeadDeletionFixtures,
  inAuditContext,
  loadPrisma,
  makeActor,
  makeBackofficeLead,
  makeScenario,
  makeTeam,
  type Scenario,
} from "./support";

/**
 * "Ver lead completo" e histórico da lixeira contra Postgres real: o card traz os dados do CRM, o
 * histórico traz agendamento e atividades, e nada disso vaza para outro time nem expõe segredo.
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
mock.module("server-only", () => ({}));
const prisma = await loadPrisma();
const IMPORT_TIMEOUT_MS = 60_000;
const SECRET_TOKEN = `segredo-${randomUUID()}`;

type Modules = {
  card: InstanceType<typeof import("@/app/api/useCases/deletedLeads/GetDeletedLeadCardUseCase").GetDeletedLeadCardUseCase>;
  audit: InstanceType<typeof import("@/app/api/useCases/deletedLeads/ListDeletedLeadAuditUseCase").ListDeletedLeadAuditUseCase>;
  list: InstanceType<typeof import("@/app/api/useCases/deletedLeads/ListDeletedLeadsUseCase").ListDeletedLeadsUseCase>;
  listParams: typeof import("@/app/api/useCases/deletedLeads/deletedLeadQuery").deletedLeadListParamsSchema;
};

let modules: Modules;
let seed: Scenario;

async function trash(leadId: string, actorProfileId: string) {
  await inAuditContext({ actorProfileId, source: "app" }, (tx) => tx.$executeRaw`
    UPDATE corretor_studio_leads SET "deletedAt" = now(), "deletedByProfileId" = ${actorProfileId}::uuid WHERE id = ${leadId}::uuid`);
}

/** Lead como o CRM deixa: pessoas com foto, agendamento, tag, atividades, anexo e pedido de documento. */
async function fillLead({ leadId, teamId, manager, operator, scheduleId }: Scenario) {
  await prisma.profile.update({ where: { id: operator.id }, data: { profileIconUrl: "/sdr.png" } });
  await prisma.profile.update({ where: { id: manager.id }, data: { profileIconUrl: "/closer.png" } });
  await prisma.leadsSchedule.update({
    where: { id: scheduleId },
    data: { meetingTitle: "Apresentação do plano", meetingLink: "https://meet.example.test/abc", publicShareTokenHash: SECRET_TOKEN },
  });
  await prisma.leadActivity.create({
    data: {
      leadId,
      type: "whatsapp",
      body: "Cotação enviada",
      createdBy: operator.id,
      outcome: "replied",
      payload: { kind: "plan_quote", quoteName: "Cotação A", shareToken: SECRET_TOKEN },
    },
  });
  const tag = await prisma.leadTag.create({ data: { teamId, name: "Quente", color: "#ff0000" } });
  await prisma.leadAttachment.create({
    data: { leadId, fileName: "proposta.pdf", fileUrl: "https://files.example.test/p.pdf", storagePath: SECRET_TOKEN, fileType: "application/pdf", fileSize: 10, uploadedBy: manager.id },
  });
  await prisma.leadDocumentRequest.create({
    data: { leadId, teamId, createdByProfileId: manager.id, publicToken: SECRET_TOKEN, items: { create: { name: "RG" } } },
  });
  await inAuditContext({ actorProfileId: manager.id, source: "app" }, async (tx) => {
    await tx.leadTagAssignment.create({ data: { leadId, tagId: tag.id } });
    await tx.lead.update({ where: { id: leadId }, data: { assignedTo: operator.id, closerId: manager.id } });
  });
}

beforeAll(async () => {
  const { leadDeletionRepository: repository } = await import("@/app/api/infra/data/repositories/leadDeletion/LeadDeletionRepository");
  modules = {
    card: new (await import("@/app/api/useCases/deletedLeads/GetDeletedLeadCardUseCase")).GetDeletedLeadCardUseCase({ repository }),
    audit: new (await import("@/app/api/useCases/deletedLeads/ListDeletedLeadAuditUseCase")).ListDeletedLeadAuditUseCase({ repository }),
    list: new (await import("@/app/api/useCases/deletedLeads/ListDeletedLeadsUseCase")).ListDeletedLeadsUseCase({ repository }),
    listParams: (await import("@/app/api/useCases/deletedLeads/deletedLeadQuery")).deletedLeadListParamsSchema,
  };
  seed = await makeScenario("card");
  await fillLead(seed);
}, IMPORT_TIMEOUT_MS);

afterAll(() => cleanupLeadDeletionFixtures());

describe("card completo do lead excluído", () => {
  it("lead ativo não é servido pela lixeira", async () => {
    const output = await modules.card.execute({ leadId: seed.leadId, teamId: seed.teamId });
    expect(output.isValid).toBe(false);
    await trash(seed.leadId, seed.manager.id);
  });

  it("traz os dados do CRM para o time dono", async () => {
    const card = (await modules.card.execute({ leadId: seed.leadId, teamId: seed.teamId })).result as DeletedLeadCard;
    expect(card.sdr).toEqual({ name: seed.operator.fullName, avatarUrl: "/sdr.png" });
    expect(card.closer).toEqual({ name: seed.manager.fullName, avatarUrl: "/closer.png" });
    expect(card.schedules[0]).toMatchObject({ title: "Apresentação do plano", link: "https://meet.example.test/abc" });
    expect(card.tags.map((tag) => tag.name)).toEqual(["Quente"]);
    expect(card.attachments[0]).toMatchObject({ fileName: "proposta.pdf", url: "https://files.example.test/p.pdf" });
    expect(card.documentRequests[0].items[0]).toMatchObject({ name: "RG", received: false });
    expect(card.activities.map((activity) => activity.type).sort()).toEqual(["note", "whatsapp"]);
    expect(card.activities.find((activity) => activity.type === "whatsapp")?.payload).toEqual({ kind: "plan_quote", quoteName: "Cotação A" });
  });

  it("não expõe token, hash nem caminho do arquivo", async () => {
    const output = await modules.card.execute({ leadId: seed.leadId, teamId: seed.teamId });
    expect(JSON.stringify(output.result)).not.toContain(SECRET_TOKEN);
  });

  it("outro time não recebe o card nem o histórico", async () => {
    const otherTeam = await makeTeam((await makeActor("card-outro")).id, "Outro time");
    for (const useCase of [modules.card, modules.audit]) {
      const output = await useCase.execute({ leadId: seed.leadId, teamId: otherTeam });
      expect(output.isValid).toBe(false);
      expect(output.result).toEqual({ status: "not_found" });
    }
  });

  it("no backoffice o anexo aparece sem link", async () => {
    const card = (await modules.card.execute({ leadId: seed.leadId, teamId: null })).result as DeletedLeadCard;
    expect(card.attachments[0]).toMatchObject({ fileName: "proposta.pdf", url: null });
  });

  it("lead do backoffice abre com agendamentos, e só no escopo do backoffice", async () => {
    const leadId = await makeBackofficeLead("Cliente do backoffice");
    await prisma.backofficeLeadSchedule.create({
      data: { leadId, date: new Date("2026-12-18T17:00:00.000Z"), meetingTitle: "Demonstração", isCanceled: true, cancelReason: "Cliente viajou" },
    });
    await prisma.$executeRaw`UPDATE backoffice_leads SET "deletedAt" = now() WHERE id = ${leadId}::uuid`;

    const card = (await modules.card.execute({ leadId, teamId: null })).result as DeletedLeadCard;
    expect(card).toMatchObject({ kind: "backoffice", name: "Cliente do backoffice" });
    expect(card.schedules[0]).toMatchObject({ title: "Demonstração", canceled: true, cancelReason: "Cliente viajou" });
    expect((await modules.card.execute({ leadId, teamId: seed.teamId })).isValid).toBe(false);
  });
});

describe("histórico e avatares", () => {
  it("o histórico traz agendamento, atividades, tag e a troca de SDR pelo nome", async () => {
    const output = await modules.audit.execute({ leadId: seed.leadId, teamId: seed.teamId });
    const entries = output.result.items as DeletedLeadAuditEntry[];

    expect(entries.filter((entry) => entry.area === "schedule" && entry.event === "CREATE")).toHaveLength(1);
    expect(entries.some((entry) => entry.area === "schedule" && entry.after?.meetingTitle === "Apresentação do plano")).toBe(true);
    expect(entries.map((entry) => entry.detail)).toContain("Ligação de qualificação");
    expect(entries.flatMap((entry) => entry.references)).toContainEqual({ field: "tag", before: null, after: "Quente" });
    expect(entries.flatMap((entry) => entry.references)).toContainEqual({ field: "sdr", before: null, after: seed.operator.fullName });
    expect(entries.filter((entry) => entry.area === "lead" && entry.event === "CREATE")).toHaveLength(1);
    expect(JSON.stringify(entries)).not.toContain(SECRET_TOKEN);
    expect(JSON.stringify(entries)).not.toContain(seed.operator.id);
  });

  it("lead excluído antes da auditoria existir ainda tem histórico", async () => {
    const legacy = await makeScenario("card-legado");
    await trash(legacy.leadId, legacy.manager.id);
    const { leadDeletionRepository } = await import("@/app/api/infra/data/repositories/leadDeletion/LeadDeletionRepository");
    const { ListDeletedLeadAuditUseCase } = await import("@/app/api/useCases/deletedLeads/ListDeletedLeadAuditUseCase");
    const withoutTrail = new ListDeletedLeadAuditUseCase({
      repository: {
        getAuditTrail: async () => [],
        getHistory: (input) => leadDeletionRepository.getHistory(input),
        findReferenceNames: (ids) => leadDeletionRepository.findReferenceNames(ids),
      },
    });
    const output = await withoutTrail.execute({ leadId: legacy.leadId, teamId: legacy.teamId });
    const areas = (output.result.items as DeletedLeadAuditEntry[]).map((entry) => entry.area).sort();
    expect(areas).toEqual(["activity", "lead", "schedule"]);
  });

  it("a lista traz a foto de SDR e closer, e as opções de filtro também", async () => {
    const output = await modules.list.execute({ scope: { kind: "team", teamId: seed.teamId }, params: modules.listParams.parse({}) });
    expect(output.result.items[0]).toMatchObject({ sdrAvatarUrl: "/sdr.png", closerAvatarUrl: "/closer.png" });
    expect(output.result.options.sdr).toEqual([{ id: seed.operator.id, name: seed.operator.fullName, avatarUrl: "/sdr.png" }]);
  });
});
