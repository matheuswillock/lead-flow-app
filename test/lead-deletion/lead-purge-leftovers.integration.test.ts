import { describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";
import { STORAGE_BUCKETS } from "@/lib/supabase/storage";
import {
  createLead,
  createScenario,
  loadLeadDeletionRepository,
  loadPrisma,
  T,
  type Scenario,
  type ScenarioLead,
} from "./burst-support";

// Depois da exclusão definitiva, nenhum registro que sobrevive ao lead pode guardar dados da pessoa.
// O inverso também é testado: dados de outro lead ativo e da adesão não podem ser tocados.

const DAY_MS = 86_400_000;
const PERSON = "Maria Teste Anonimização";

function uniquePhone(): string {
  return `5511${String(Math.floor(Math.random() * 1e9)).padStart(9, "9")}`;
}

async function purge(scenario: Scenario, lead: ScenarioLead): Promise<void> {
  const repo = await loadLeadDeletionRepository();
  const deleted = await repo.softDelete({
    leadId: lead.id,
    teamId: scenario.teamId,
    actorProfileId: scenario.manager.id,
    source: "app",
    now: T,
  });
  expect(deleted.status).toBe("deleted");
  const result = await repo.purgeNow({
    leadId: lead.id,
    teamId: scenario.teamId,
    actorProfileId: scenario.manager.id,
    confirmLeadCode: lead.leadCode,
    now: T,
  });
  expect(result.status).toBe("purged");
}

async function createConversation(scenario: Scenario, leadIds: string[], contactPhone = uniquePhone()) {
  const prisma = await loadPrisma();
  const connection = await prisma.teamWhatsAppConnection.upsert({
    where: { teamId: scenario.teamId },
    update: {},
    create: {
      teamId: scenario.teamId,
      sessionId: `team-${randomUUID()}`,
      webhookToken: randomUUID(),
      createdByProfileId: scenario.master.id,
    },
    select: { id: true },
  });
  const conversation = await prisma.whatsAppStudioConversation.create({
    data: {
      teamId: scenario.teamId,
      connectionId: connection.id,
      leadId: leadIds[0],
      contactPhone,
      contactJid: `${contactPhone}@s.whatsapp.net`,
      contactName: PERSON,
      contactAvatarUrl: "https://example.test/foto.jpg",
      lastMessagePreview: `Oi, sou ${PERSON}`,
      leadLinks: { create: leadIds.map((leadId) => ({ leadId, teamId: scenario.teamId })) },
    },
    select: { id: true },
  });
  const ownPath = `${scenario.teamId}/${conversation.id}/${randomUUID()}.jpg`;
  const sentPath = `${scenario.teamId}/${conversation.id}/${randomUUID()}.pdf`;
  const foreignPath = `${randomUUID()}/${randomUUID()}/arquivo-de-outro-time.jpg`;
  const bucket = STORAGE_BUCKETS.WHATSAPP_MEDIA;
  const mediaUrls = [
    `storage:${ownPath}`,
    `https://x.supabase.co/storage/v1/object/sign/${bucket}/${sentPath}?token=abc`,
    `storage:${foreignPath}`,
  ];
  await prisma.whatsAppStudioMessage.createMany({
    data: mediaUrls.map((mediaUrl) => ({
      conversationId: conversation.id,
      teamId: scenario.teamId,
      direction: "inbound" as const,
      content: `CPF da ${PERSON}`,
      mediaUrl,
      mediaFileName: `rg-${PERSON}.jpg`,
      timestamp: T,
    })),
  });
  return { id: conversation.id, contactPhone, ownPath, sentPath, foreignPath };
}

async function conversationDump(id: string): Promise<string> {
  const prisma = await loadPrisma();
  const conversation = await prisma.whatsAppStudioConversation.findUnique({ where: { id }, include: { messages: true } });
  expect(conversation?.messages).toHaveLength(3);
  return JSON.stringify(conversation);
}

async function createSubmission(scenario: Scenario, leadId: string) {
  const prisma = await loadPrisma();
  const form = await prisma.publicForm.create({
    data: { teamId: scenario.teamId, createdById: scenario.master.id, name: "Formulário" },
    select: { id: true },
  });
  const publication = await prisma.publicFormPublication.create({
    data: { formId: form.id, publishedById: scenario.master.id, version: 1, snapshot: {} },
    select: { id: true },
  });
  const origin = { utm_source: "campanha-x", recipientEmail: "maria@example.test", recipientName: PERSON };
  const visitorSessionId = randomUUID();
  const submission = await prisma.publicFormSubmission.create({
    data: {
      formId: form.id,
      publicationId: publication.id,
      requestKey: randomUUID(),
      leadId,
      visitorSessionId,
      score: 7,
      origin,
      errorMessage: `falha ao sincronizar ${PERSON}`,
      answers: { create: [{ value: PERSON, questionSnapshot: { title: "Seu nome" } }] },
    },
    select: { id: true },
  });
  const metric = await prisma.publicFormMetricEvent.create({
    data: {
      formId: form.id,
      publicationId: publication.id,
      visitorSessionId,
      eventType: "form_completed",
      eventKey: randomUUID(),
      origin,
    },
    select: { id: true },
  });
  return { id: submission.id, metricId: metric.id };
}

describe("formulários: a resposta sobrevive, os dados da pessoa não", () => {
  it("apaga valores e e-mail/nome de origem, e mantém pontuação, pergunta e campanha", async () => {
    const prisma = await loadPrisma();
    const scenario = await createScenario();
    const [lead, other] = [await createLead(scenario), await createLead(scenario)];
    const target = await createSubmission(scenario, lead.id);
    const untouched = await createSubmission(scenario, other.id);

    await purge(scenario, lead);

    const row = await prisma.publicFormSubmission.findUnique({ where: { id: target.id }, include: { answers: true } });
    const metric = await prisma.publicFormMetricEvent.findUnique({ where: { id: target.metricId } });
    expect(row?.answers).toHaveLength(1);
    expect(row?.answers[0]?.value).toBeNull();
    expect(row?.answers[0]?.questionSnapshot).toEqual({ title: "Seu nome" });
    expect(row?.score).toBe(7);
    expect(row?.origin).toEqual({ utm_source: "campanha-x" });
    expect(metric?.origin).toEqual({ utm_source: "campanha-x" });
    expect(JSON.stringify(row)).not.toContain(PERSON);

    const kept = await prisma.publicFormSubmission.findUnique({ where: { id: untouched.id }, include: { answers: true } });
    expect(kept?.answers[0]?.value).toBe(PERSON);
  });
});

describe("WhatsApp: conversa só do lead é anonimizada; conversa de lead ativo não", () => {
  it("limpa contato e mensagens e enfileira só os arquivos da própria conversa", async () => {
    const prisma = await loadPrisma();
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const conversation = await createConversation(scenario, [lead.id]);

    await purge(scenario, lead);

    const dump = await conversationDump(conversation.id);
    expect(dump).not.toContain(PERSON);
    expect(dump).not.toContain(conversation.contactPhone);
    expect(dump).not.toContain("foto.jpg");
    expect(dump).not.toContain(conversation.ownPath);
    const queued = await prisma.leadFilePurge.findMany({ where: { leadId: lead.id }, select: { bucket: true, path: true } });
    expect(queued.every((item) => item.bucket === STORAGE_BUCKETS.WHATSAPP_MEDIA)).toBe(true);
    expect(queued.map((item) => item.path).sort()).toEqual([conversation.ownPath, conversation.sentPath].sort());
  });

  it("a conversa anonimizada some da lista e não pode ser aberta; o mesmo telefone abre outra", async () => {
    const { WhatsAppStudioRepository } = await import("@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository");
    const repo = new WhatsAppStudioRepository();
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const conversation = await createConversation(scenario, [lead.id]);
    expect((await repo.listConversations({ teamId: scenario.teamId, restrictToProfileId: null, limit: 10 })).items).toHaveLength(1);

    await purge(scenario, lead);

    expect((await repo.listConversations({ teamId: scenario.teamId, restrictToProfileId: null, limit: 10 })).items).toHaveLength(0);
    expect(await repo.findConversationById(scenario.teamId, conversation.id)).toBeNull();
    expect(await repo.findConversationByPhone(scenario.teamId, conversation.contactPhone)).toBeNull();
  });

  it("conversa ligada a dois leads só é anonimizada quando o último sai", async () => {
    const scenario = await createScenario();
    const [first, second] = [await createLead(scenario), await createLead(scenario)];
    const conversation = await createConversation(scenario, [first.id, second.id]);

    await purge(scenario, first);
    expect(await conversationDump(conversation.id)).toContain(PERSON);

    await purge(scenario, second);
    expect(await conversationDump(conversation.id)).not.toContain(PERSON);
  });

  it("telefone de outro lead ativo do time preserva a conversa, mesmo sem vínculo", async () => {
    const prisma = await loadPrisma();
    const scenario = await createScenario();
    const [duplicate, active] = [await createLead(scenario), await createLead(scenario)];
    const conversation = await createConversation(scenario, [duplicate.id]);
    const local = conversation.contactPhone.slice(2);
    await prisma.lead.update({ where: { id: active.id }, data: { phone: `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}` } });

    await purge(scenario, duplicate);

    expect(await conversationDump(conversation.id)).toContain(PERSON);
    expect(await prisma.leadFilePurge.count({ where: { leadId: duplicate.id } })).toBe(0);

    // Na lixeira, o segundo lead ainda pode ser restaurado: a conversa só sai junto com ele.
    await purge(scenario, active);
    expect(await conversationDump(conversation.id)).not.toContain(PERSON);
    expect(await prisma.leadFilePurge.count({ where: { leadId: active.id } })).toBe(2);
  });

  it("lead de mesmo telefone na lixeira também preserva a conversa; lead de outro time não conta", async () => {
    const prisma = await loadPrisma();
    const [scenario, otherTeam] = [await createScenario(), await createScenario()];
    const [linked, trashed, foreign] = [await createLead(scenario), await createLead(scenario), await createLead(otherTeam)];
    const kept = await createConversation(scenario, [linked.id]);
    await prisma.$executeRaw`UPDATE corretor_studio_leads SET phone = ${kept.contactPhone}, "deletedAt" = ${T} WHERE id = ${trashed.id}::uuid`;
    await purge(scenario, linked);
    expect(await conversationDump(kept.id)).toContain(PERSON);

    const alone = await createLead(scenario);
    const erased = await createConversation(scenario, [alone.id]);
    await prisma.lead.update({ where: { id: foreign.id }, data: { phone: erased.contactPhone } });
    await purge(scenario, alone);
    expect(await conversationDump(erased.id)).not.toContain(PERSON);
  });
});

describe("cotações e registros técnicos ligados ao lead", () => {
  it("cotação perde o nome e os links públicos; entrevista, lembrete e payloads somem", async () => {
    const prisma = await loadPrisma();
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const quote = await prisma.planQuote.create({
      data: {
        teamId: scenario.teamId,
        ownerProfileId: scenario.manager.id,
        leadId: lead.id,
        nome: `Cotação ${PERSON}`,
        state: { uf: "SP" },
        shares: { create: { token: randomUUID(), payload: { diagnosis: { firstName: PERSON } } } },
      },
      select: { id: true },
    });
    await prisma.leadAdministratorInterview.create({
      data: { leadId: lead.id, teamId: scenario.teamId, scheduledAt: T, scheduledLocal: "x", notes: PERSON },
    });
    await prisma.leadFollowUpReminder.create({
      data: {
        leadId: lead.id, teamId: scenario.teamId, kind: "k", offsetKey: "o", anchorAt: T, dueAt: T,
        eventLabel: PERSON, ownerProfileId: scenario.manager.id,
      },
    });
    const rule = await prisma.teamAutomationRule.create({
      data: {
        teamId: scenario.teamId, createdBy: scenario.master.id, name: "Regra",
        triggerType: (await firstEnum("TeamAutomationTriggerType")) as never, triggerConfig: {},
        actionType: (await firstEnum("TeamAutomationActionType")) as never, actionConfig: {},
      },
      select: { id: true },
    });
    const log = await prisma.teamAutomationRunLog.create({
      data: {
        ruleId: rule.id, teamId: scenario.teamId, leadId: lead.id, dedupeKey: randomUUID(),
        status: (await firstEnum("TeamAutomationRunStatus")) as never, payload: { nome: PERSON }, errorMessage: PERSON,
      },
      select: { id: true },
    });

    await purge(scenario, lead);

    const after = await prisma.planQuote.findUnique({ where: { id: quote.id }, include: { shares: true } });
    expect(after?.nome).toBe("Cotação anonimizada");
    expect(after?.state).toEqual({ uf: "SP" });
    expect(after?.shares).toEqual([]);
    expect(await prisma.leadAdministratorInterview.count({ where: { leadId: lead.id } })).toBe(0);
    expect(await prisma.leadFollowUpReminder.count({ where: { leadId: lead.id } })).toBe(0);
    const logAfter = await prisma.teamAutomationRunLog.findUnique({ where: { id: log.id } });
    expect(logAfter).toMatchObject({ payload: null, errorMessage: null });
  });
});

async function firstEnum(name: "TeamAutomationTriggerType" | "TeamAutomationActionType" | "TeamAutomationRunStatus"): Promise<string> {
  const client = await import("@prisma/client");
  return Object.values(client[name])[0] as string;
}

async function createExpiredBackofficeLead() {
  const prisma = await loadPrisma();
  const deletedAt = new Date(T.getTime() - 40 * DAY_MS);
  const event = await prisma.backofficeWebhookEvent.create({
    data: { source: Object.values((await import("@prisma/client")).BackofficeWebhookSource)[0]!, payload: { nome: PERSON } },
    select: { id: true },
  });
  const lead = await prisma.backofficeLead.create({
    data: {
      name: PERSON,
      email: "maria@example.test",
      phone: "11988887777",
      phoneE164: "+5511988887777",
      cpfCnpj: "12345678901",
      notes: `anotação da ${PERSON}`,
      meetingNotes: PERSON,
      meetingExtraGuests: ["maria@example.test"],
      qualificationLeadOrganization: "Corretora Exemplo",
      sourceExternalId: randomUUID(),
      sourceWebhookEventId: event.id,
      deletedAt,
      purgeAfter: new Date(deletedAt.getTime() + 30 * DAY_MS),
      schedules: { create: { date: T, notes: PERSON, extraGuests: ["maria@example.test"] } },
    },
    select: { id: true },
  });
  return { id: lead.id, eventId: event.id };
}

async function addAdhesion(leadId: string): Promise<void> {
  const prisma = await loadPrisma();
  await prisma.$executeRaw`
    INSERT INTO backoffice_adhesions (id, "leadId", "fullName", phone, cycle, "monthlyBaseAmount",
      "monthlyExtraTeamsAmount", "monthlyExtraUsersAmount", "monthlyTotalAmount", "totalAmount",
      "tokenHash", "tokenPreview", "expiresAt", "updatedAt")
    VALUES (gen_random_uuid(), ${leadId}::uuid, 'Titular da adesão', '11999990000',
      (SELECT e.enumlabel::backoffice_adhesion_billing_cycle
         FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
        WHERE t.typname = 'backoffice_adhesion_billing_cycle' ORDER BY e.enumsortorder LIMIT 1),
      0, 0, 0, 0, 150, ${randomUUID()}, 'tok', now() + interval '1 day', now())`;
}

describe("lead do backoffice com adesão: anonimizado, com a adesão preservada", () => {
  it("no prazo, zera os dados do lead, mantém a adesão utilizável e sai da lixeira", async () => {
    const prisma = await loadPrisma();
    const repo = await loadLeadDeletionRepository();
    const lead = await createExpiredBackofficeLead();
    await addAdhesion(lead.id);

    const first = await repo.purgeExpired({ now: T, limit: 1000 });
    expect(first.purged.map((item) => item.id)).toContain(lead.id);

    const [raw] = await prisma.$queryRaw<{ row: Record<string, unknown> }[]>`
      SELECT to_jsonb(b) AS row FROM backoffice_leads b WHERE b.id = ${lead.id}::uuid`;
    expect(raw?.row).toMatchObject({
      name: "Lead anonimizado", email: null, phone: null, phoneE164: null, cpfCnpj: null, notes: null,
      meetingNotes: null, meetingExtraGuests: [], sourceExternalId: null, purgeAfter: null,
    });
    expect(raw?.row.deletedAt).not.toBeNull();
    expect(JSON.stringify(raw?.row)).not.toContain(PERSON);
    expect(await prisma.backofficeLeadSchedule.count({ where: { leadId: lead.id } })).toBe(0);
    expect((await prisma.backofficeWebhookEvent.findUnique({ where: { id: lead.eventId } }))?.payload).toEqual({});

    // A cobrança usava o e-mail e o CPF do lead quando a adesão não tinha os próprios.
    const [adhesion] = await prisma.$queryRaw<{ fullName: string; email: string; cpfCnpj: string; total: number }[]>`
      SELECT "fullName", email, "cpfCnpj", "totalAmount"::int AS total FROM backoffice_adhesions WHERE "leadId" = ${lead.id}::uuid`;
    expect(adhesion).toEqual({ fullName: "Titular da adesão", email: "maria@example.test", cpfCnpj: "12345678901", total: 150 });

    const trash = await repo.list({
      scope: { kind: "backoffice", leadKinds: ["backoffice"] }, page: 1, pageSize: 100, sort: "deletedAt", dir: "desc", q: "Lead anonimizado",
    });
    expect(trash.items.map((item) => item.id)).not.toContain(lead.id);
    const restore = await repo.restore({ leadId: lead.id, teamId: null, actorProfileId: (await createScenario()).manager.id, source: "backoffice" });
    expect(restore.status).toBe("not_found");

    const second = await repo.purgeExpired({ now: T, limit: 1000 });
    expect([...second.purged, ...second.failed].map((item) => item.id)).not.toContain(lead.id);
    const purges = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM corretor_studio_audit_logs WHERE "entityId" = ${lead.id}::uuid AND metadata->>'event' = 'PURGE'`;
    expect(purges[0]?.n).toBe(1);
  });

  it("lead inserido já excluído ganha prazo: só o anonimizado fica sem, então a lixeira não o esconde", async () => {
    const prisma = await loadPrisma();
    const repo = await loadLeadDeletionRepository();
    const name = `Lixeira ${randomUUID()}`;
    const lead = await prisma.backofficeLead.create({ data: { name, deletedAt: T }, select: { id: true, purgeAfter: true } });

    expect(lead.purgeAfter).toEqual(new Date(T.getTime() + 30 * DAY_MS));
    const trash = await repo.list({
      scope: { kind: "backoffice", leadKinds: ["backoffice"] }, page: 1, pageSize: 10, sort: "deletedAt", dir: "desc", q: name,
    });
    expect(trash.items.map((item) => item.id)).toEqual([lead.id]);
  });

  it("sem adesão, o lead é apagado e o evento de captação perde o conteúdo", async () => {
    const prisma = await loadPrisma();
    const repo = await loadLeadDeletionRepository();
    const lead = await createExpiredBackofficeLead();

    await repo.purgeExpired({ now: T, limit: 1000 });

    const rows = await prisma.$queryRaw<unknown[]>`SELECT 1 FROM backoffice_leads WHERE id = ${lead.id}::uuid`;
    expect(rows).toHaveLength(0);
    expect((await prisma.backofficeWebhookEvent.findUnique({ where: { id: lead.eventId } }))?.payload).toEqual({});
  });
});
