import { afterAll, describe, expect, it, mock } from "bun:test";
import { randomUUID } from "crypto";
import type { NextRequest } from "next/server";
import { BackofficeAdhesionRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeAdhesion/BackofficeAdhesionRepository";
import { backofficeProposalRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeProposal/BackofficeProposalRepository";
import { LeadDocumentRequestRepository } from "@/app/api/infra/data/repositories/leadDocumentRequest/LeadDocumentRequestRepository";
import { leadTransferRepository } from "@/app/api/infra/data/repositories/leadTransfer/LeadTransferRepository";
import { PrismaPlanQuoteRepository } from "@/app/api/infra/data/repositories/planCatalog/PrismaPlanQuoteRepository";
import { publicFormsRepository } from "@/app/api/infra/data/repositories/publicForms/PublicFormsRepository";
import { scheduleShareRepository } from "@/app/api/infra/data/repositories/scheduleShare/ScheduleShareRepository";
import { taskOverdueReminderRepository } from "@/app/api/infra/data/repositories/taskOverdueReminder/TaskOverdueReminderRepository";
import { WhatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository";
import { buildFixedSegmentCountSql } from "@/lib/radar/fixed-segment-sql";
import {
  cleanupLeadDeletionFixtures,
  DAY_MS,
  loadPrisma,
  makeBackofficeLead,
  makeScenario,
  makeTeam,
  readRowJson,
  type Scenario,
} from "./support";

/**
 * Leitura de dados ligados a um lead na lixeira (Postgres real).
 *
 * Para cada ponto: lead ativo aparece, lead excluído some (ou vira `lead: null` quando a relação é
 * SetNull), e o lead restaurado volta. O estado do lead é trocado por SQL puro para não depender
 * do client da aplicação, que já esconde a lixeira.
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
const prisma = await loadPrisma();

mock.module("server-only", () => ({}));
mock.module("@/app/api/v1/utils/teamAccess", () => ({
  getTeamAccess: async () => ({ access: currentAccess }),
  hasLeadActivityAccess: () => true,
}));
mock.module("@/app/api/services/notifications/NotificationService", () => ({
  notificationService: { createActivityReactionNotification: async () => undefined },
}));

let currentAccess = {
  profileId: "",
  teamId: "",
  teamMember: { role: "manager", functions: [] as string[] },
};

async function setLeadTrashed(leadId: string, trashed: boolean): Promise<void> {
  await prisma.$executeRawUnsafe(
    `UPDATE corretor_studio_leads SET "deletedAt" = ${trashed ? "now()" : "NULL"} WHERE id = $1::uuid`,
    leadId,
  );
}

async function setBackofficeLeadTrashed(leadId: string, trashed: boolean): Promise<void> {
  await prisma.$executeRawUnsafe(
    `UPDATE backoffice_leads SET "deletedAt" = ${trashed ? "now()" : "NULL"} WHERE id = $1::uuid`,
    leadId,
  );
}

function randomPhone(): string {
  return `5511${Math.floor(100_000_000 + Math.random() * 899_999_999)}`;
}

/** Submissões de formulário prendem o formulário por FK: saem antes da limpeza do time. */
const publicFormIds: string[] = [];

/** A CI roda o E2E neste mesmo banco: proposta esquecida aqui aparece na tela de Propostas. */
const proposalProductIds: string[] = [];

afterAll(async () => {
  if (publicFormIds.length > 0) {
    await prisma.$executeRawUnsafe(
      `DELETE FROM corretor_studio_public_form_submissions WHERE "formId" = ANY($1::uuid[])`,
      publicFormIds,
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM corretor_studio_public_form_publications WHERE "formId" = ANY($1::uuid[])`,
      publicFormIds,
    );
  }
  await prisma.backofficeProposal.deleteMany({ where: { productId: { in: proposalProductIds } } });
  await prisma.backofficeProduct.deleteMany({ where: { id: { in: proposalProductIds } } });
  await cleanupLeadDeletionFixtures();
});

describe("radar: segmento 'clicou e não fechou' trata lead na lixeira como apagado", () => {
  it("lead fechado conta como fechado; excluído deixa de contar como fechado; restaurado volta a fechar", async () => {
    const s: Scenario = await makeScenario("radar-trash");
    await prisma.lead.update({ where: { id: s.leadId }, data: { status: "contract_finalized" } });
    const profile = await prisma.radarProfile.create({
      data: { teamId: s.teamId, normalizedName: `perfil-${randomUUID()}`, displayName: "Perfil" },
      select: { id: true },
    });
    await prisma.radarIdentity.create({
      data: {
        profileId: profile.id,
        teamId: s.teamId,
        type: "lead_id",
        normalizedValue: s.leadId,
        source: "test",
      },
    });
    await prisma.radarEvent.create({
      data: {
        profileId: profile.id,
        teamId: s.teamId,
        eventType: "email.clicked",
        sourceType: "email",
        sourceId: randomUUID(),
        occurredAt: new Date(),
        metadata: { campaignId: "campanha-trash", origin: { classification: "human" } },
      },
    });

    const threshold = new Date(Date.now() - 30 * DAY_MS);
    const countClickedNotClosed = async (): Promise<number> => {
      const rows = await prisma.$queryRaw<{ count: bigint }[]>(
        buildFixedSegmentCountSql("clicked_not_closed", s.teamId, threshold),
      );
      return Number(rows[0]?.count ?? 0);
    };

    expect(await countClickedNotClosed()).toBe(0);
    await setLeadTrashed(s.leadId, true);
    expect(await countClickedNotClosed()).toBe(1);
    await setLeadTrashed(s.leadId, false);
    expect(await countClickedNotClosed()).toBe(0);
  });
});

describe("documentos: link público, envio e lembretes ignoram lead na lixeira", () => {
  it("findRequestByPublicToken, findItemForUpload, findRequestForResend, listRequestsByLead e findPendingForReminders", async () => {
    const s = await makeScenario("docs-trash");
    const repo = new LeadDocumentRequestRepository();
    const publicToken = `tok-${randomUUID()}`;
    const created = await repo.createRequestWithItems(
      {
        leadId: s.leadId,
        teamId: s.teamId,
        profileId: s.manager.id,
        publicToken,
        message: null,
        expiresAt: new Date(Date.now() + 7 * DAY_MS),
        documents: ["RG"],
      },
      { actorProfileId: s.manager.id, source: "app" },
    );
    const itemId = created.items[0]!.id;

    const readAll = async () => ({
      byToken: await repo.findRequestByPublicToken(publicToken),
      item: await repo.findItemForUpload(itemId),
      resend: await repo.findRequestForResend(created.id),
      listed: await repo.listRequestsByLead(s.leadId),
      reminders: await repo.findPendingForReminders(new Date(), new Date(0)),
    });

    const live = await readAll();
    expect(live.byToken).not.toBeNull();
    expect(live.item).not.toBeNull();
    expect(live.resend).not.toBeNull();
    expect(live.listed.map((row) => row.id)).toEqual([created.id]);
    expect(live.reminders.map((row) => row.id)).toContain(created.id);

    await setLeadTrashed(s.leadId, true);
    const trashed = await readAll();
    expect(trashed.byToken).toBeNull();
    expect(trashed.item).toBeNull();
    expect(trashed.resend).toBeNull();
    expect(trashed.listed).toEqual([]);
    expect(trashed.reminders.map((row) => row.id)).not.toContain(created.id);

    await setLeadTrashed(s.leadId, false);
    const restored = await readAll();
    expect(restored.byToken).not.toBeNull();
    expect(restored.item).not.toBeNull();
    expect(restored.listed.map((row) => row.id)).toEqual([created.id]);
  });
});

describe("formulário público: submissão de lead na lixeira não devolve o lead", () => {
  it("findLeadForSubmission devolve o lead ativo, null quando excluído e o lead de volta após restaurar", async () => {
    const s = await makeScenario("form-trash");
    const form = await prisma.publicForm.create({
      data: { teamId: s.teamId, createdById: s.master.id, name: "Formulário de teste" },
      select: { id: true },
    });
    publicFormIds.push(form.id);
    const publication = await prisma.publicFormPublication.create({
      data: { formId: form.id, publishedById: s.master.id, version: 1, snapshot: {} },
      select: { id: true },
    });
    const submission = await prisma.publicFormSubmission.create({
      data: { formId: form.id, publicationId: publication.id, requestKey: randomUUID(), leadId: s.leadId },
      select: { id: true },
    });

    expect((await publicFormsRepository.findLeadForSubmission(submission.id))?.id).toBe(s.leadId);
    await setLeadTrashed(s.leadId, true);
    expect(await publicFormsRepository.findLeadForSubmission(submission.id)).toBeNull();
    await setLeadTrashed(s.leadId, false);
    expect((await publicFormsRepository.findLeadForSubmission(submission.id))?.id).toBe(s.leadId);
  });
});

describe("WhatsApp: conversa continua, mas o lead excluído não aparece vinculado", () => {
  it("lead principal vira null e sai de leadLinks na lixeira; o vínculo volta ao restaurar", async () => {
    const s = await makeScenario("wa-trash");
    const connection = await prisma.teamWhatsAppConnection.create({
      data: {
        teamId: s.teamId,
        sessionId: `team-${randomUUID()}`,
        webhookToken: randomUUID(),
        status: "connected",
        isEnabled: true,
        createdByProfileId: s.master.id,
      },
      select: { id: true },
    });
    const repo = new WhatsAppStudioRepository();
    const conversation = await repo.createConversation({
      teamId: s.teamId,
      connectionId: connection.id,
      leadId: s.leadId,
      sdrProfileId: null,
      closerProfileId: null,
      contactPhone: randomPhone(),
      contactName: null,
      contactAvatarUrl: null,
    });

    const live = await repo.findConversationById(s.teamId, conversation.id);
    expect(live?.lead?.id).toBe(s.leadId);
    expect(live?.leadLinks.length).toBe(1);

    await setLeadTrashed(s.leadId, true);
    const trashed = await repo.findConversationById(s.teamId, conversation.id);
    expect(trashed?.id).toBe(conversation.id);
    expect(trashed?.lead).toBeNull();
    expect(trashed?.leadLinks).toEqual([]);

    await setLeadTrashed(s.leadId, false);
    const restored = await repo.findConversationById(s.teamId, conversation.id);
    expect(restored?.lead?.id).toBe(s.leadId);
    expect(restored?.leadLinks.length).toBe(1);
  });

  it("conversa de lead excluído fica sem lead principal: leadId nulo na lixeira e de volta ao restaurar", async () => {
    const { repo, conversationId, s } = await makeConversation("wa-trash-id");

    await setLeadTrashed(s.leadId, true);
    // Quem atribui a conversa usa este leadId para gravar os donos no lead: com id, a gravação falharia.
    expect((await repo.findConversationById(s.teamId, conversationId))?.leadId).toBeNull();

    await setLeadTrashed(s.leadId, false);
    expect((await repo.findConversationById(s.teamId, conversationId))?.leadId).toBe(s.leadId);
  });

  it("ao desvincular o lead principal, lead excluído não é promovido a principal", async () => {
    const { repo, conversationId, s } = await makeConversation("wa-trash-promote");
    const second = await prisma.lead.create({
      data: { managerId: s.master.id, teamId: s.teamId, leadCode: `P${randomUUID().slice(0, 8)}`, name: "Secundário" },
      select: { id: true },
    });
    await repo.addConversationLeadLink({ conversationId, teamId: s.teamId, leadId: second.id });
    await setLeadTrashed(second.id, true);

    await repo.unlinkConversationLead({ conversationId, leadId: s.leadId });

    const row = await prisma.whatsAppStudioConversation.findUnique({
      where: { id: conversationId },
      select: { leadId: true },
    });
    expect(row?.leadId).toBeNull();
  });
});

async function makeConversation(label: string) {
  const s = await makeScenario(label);
  const connection = await prisma.teamWhatsAppConnection.create({
    data: {
      teamId: s.teamId,
      sessionId: `team-${randomUUID()}`,
      webhookToken: randomUUID(),
      status: "connected",
      isEnabled: true,
      createdByProfileId: s.master.id,
    },
    select: { id: true },
  });
  const repo = new WhatsAppStudioRepository();
  const conversation = await repo.createConversation({
    teamId: s.teamId,
    connectionId: connection.id,
    leadId: s.leadId,
    sdrProfileId: null,
    closerProfileId: null,
    contactPhone: randomPhone(),
    contactName: null,
    contactAvatarUrl: null,
  });
  return { s, repo, conversationId: conversation.id };
}

describe("cotações: link público de cotação de lead na lixeira", () => {
  it("findShareByToken só responde enquanto o lead da cotação estiver ativo", async () => {
    const s = await makeScenario("quote-trash");
    const quote = await prisma.planQuote.create({
      data: { teamId: s.teamId, ownerProfileId: s.manager.id, nome: "Cotação", state: {}, leadId: s.leadId },
      select: { id: true },
    });
    const repo = new PrismaPlanQuoteRepository();
    const token = randomUUID().replace(/-/g, "");
    await repo.createShare(quote.id, token, { plan: "teste" });

    expect(await repo.findShareByToken(token)).not.toBeNull();
    await setLeadTrashed(s.leadId, true);
    expect(await repo.findShareByToken(token)).toBeNull();
    await setLeadTrashed(s.leadId, false);
    expect(await repo.findShareByToken(token)).not.toBeNull();
  });

  it("lista e detalhe da cotação devolvem lead null na lixeira, sem campo deletedAt no lead ativo", async () => {
    const s = await makeScenario("quote-list-trash");
    const quote = await prisma.planQuote.create({
      data: { teamId: s.teamId, ownerProfileId: s.manager.id, nome: "Cotação lista", state: {}, leadId: s.leadId },
      select: { id: true },
    });
    const repo = new PrismaPlanQuoteRepository();
    const scope = { teamId: s.teamId, ownerProfileId: s.manager.id };
    const listedLead = async () =>
      (await repo.list(scope)).find((row) => row.id === quote.id)?.lead;

    const live = await listedLead();
    expect(live?.id).toBe(s.leadId);
    expect(live && "deletedAt" in live).toBe(false);
    expect((await repo.findOwned(quote.id, scope))?.lead?.id).toBe(s.leadId);

    await setLeadTrashed(s.leadId, true);
    expect(await listedLead()).toBeNull();
    expect((await repo.findOwned(quote.id, scope))?.lead).toBeNull();

    await setLeadTrashed(s.leadId, false);
    expect((await repo.findOwned(quote.id, scope))?.lead?.id).toBe(s.leadId);
  });
});

describe("liquidação: lead de backoffice na lixeira não derruba o registro do pagamento", () => {
  it("appendLeadNote registra o aceite no lead ativo e não falha no lead excluído", async () => {
    const leadId = await makeBackofficeLead("Lead de aceite");
    const repo = new BackofficeAdhesionRepository();
    const audit = { actorProfileId: null, source: "webhook" as const };

    await repo.appendLeadNote(leadId, "Aceite registrado", audit);
    expect((await readRowJson("backoffice_leads", leadId))?.notes).toBe("Aceite registrado");

    await setBackofficeLeadTrashed(leadId, true);
    await repo.appendLeadNote(leadId, "Pagamento confirmado", audit);
    expect((await readRowJson("backoffice_leads", leadId))?.notes).toBe("Aceite registrado");
  });
});

describe("proposta pública: lead de backoffice na lixeira não aparece na proposta", () => {
  it("findByPublicCode mantém a proposta e devolve lead null enquanto o lead estiver excluído", async () => {
    const leadId = await makeBackofficeLead("Lead de proposta");
    const product = await prisma.backofficeProduct.create({
      data: { name: `Plano ${randomUUID().slice(0, 6)}`, type: "PLAN" },
      select: { id: true },
    });
    proposalProductIds.push(product.id);
    const publicCode = `PC${randomUUID().replace(/-/g, "").slice(0, 14)}`;
    await prisma.backofficeProposal.create({
      data: {
        publicCode,
        leadId,
        productId: product.id,
        title: "Proposta",
        deliverablesJson: [],
        totalCents: 100_000,
        whatsappPhone: "5511999999999",
        whatsappMessage: "Olá",
        expiresAt: new Date(Date.now() + 7 * DAY_MS),
      },
    });

    expect((await backofficeProposalRepository.findByPublicCode(publicCode))?.lead?.id).toBe(leadId);
    await setBackofficeLeadTrashed(leadId, true);
    const trashed = await backofficeProposalRepository.findByPublicCode(publicCode);
    expect(trashed).not.toBeNull();
    expect(trashed?.lead).toBeNull();
    await setBackofficeLeadTrashed(leadId, false);
    expect((await backofficeProposalRepository.findByPublicCode(publicCode))?.lead?.id).toBe(leadId);
  });
});

describe("tarefas: lembrete de tarefa atrasada não cita lead na lixeira", () => {
  it("findOverdueAssignees some com a tarefa de lead excluído e volta ao restaurar", async () => {
    const s = await makeScenario("task-trash");
    const task = await prisma.task.create({
      data: {
        leadId: s.leadId,
        title: "Ligar de volta",
        taskType: "call",
        body: "Retorno",
        createdBy: s.manager.id,
        endAt: new Date(Date.now() - DAY_MS),
        assignees: { create: { profileId: s.operator.id } },
      },
      select: { id: true },
    });
    const overdueTaskIds = async (): Promise<string[]> =>
      (await taskOverdueReminderRepository.findOverdueAssignees(new Date(), 1000))
        .map((row) => row.task.id)
        .filter((id) => id === task.id);

    expect(await overdueTaskIds()).toEqual([task.id]);
    await setLeadTrashed(s.leadId, true);
    expect(await overdueTaskIds()).toEqual([]);
    await setLeadTrashed(s.leadId, false);
    expect(await overdueTaskIds()).toEqual([task.id]);
  });
});

describe("transferências: histórico do time não mostra transferência de lead na lixeira", () => {
  it("findCompletedByTeam some com a transferência de lead excluído e volta ao restaurar", async () => {
    const s = await makeScenario("transfer-trash");
    const toTeamId = await makeTeam(s.master.id, "Destino transferência");
    const transfer = await prisma.leadTransfer.create({
      data: {
        leadId: s.leadId,
        fromTeamId: s.teamId,
        toTeamId,
        transferredByProfileId: s.manager.id,
        fromManagerId: s.manager.id,
        toManagerId: s.master.id,
      },
      select: { id: true },
    });
    const listedIds = async (): Promise<string[]> =>
      (await leadTransferRepository.findCompletedByTeam({ teamId: s.teamId })).map((row) => row.transferId);

    expect(await listedIds()).toContain(transfer.id);
    await setLeadTrashed(s.leadId, true);
    expect(await listedIds()).not.toContain(transfer.id);
    await setLeadTrashed(s.leadId, false);
    expect(await listedIds()).toContain(transfer.id);
  });
});

describe("reações: lead na lixeira não recebe reação", () => {
  it("POST de reação responde 404 enquanto o lead está excluído e volta a aceitar ao restaurar", async () => {
    const s = await makeScenario("reaction-trash");
    currentAccess = {
      profileId: s.manager.id,
      teamId: s.teamId,
      teamMember: { role: "manager", functions: [] },
    };
    const { POST } = await import("@/app/api/v1/leads/[id]/activities/[activityId]/reactions/route");
    const react = async () => {
      const request = new Request("http://localhost/api/v1/leads/x/activities/y/reactions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emoji: "👍", unified: "1F44D" }),
      }) as unknown as NextRequest;
      const response = await POST(request, {
        params: Promise.resolve({ id: s.leadId, activityId: s.activityId }),
      });
      return response.status;
    };

    expect(await react()).toBe(200);
    await setLeadTrashed(s.leadId, true);
    expect(await react()).toBe(404);
    await setLeadTrashed(s.leadId, false);
    expect(await react()).toBe(200);
  });
});

describe("cobrança de propostas em aberto: revisão de lead na lixeira não conta", () => {
  it("hasOpenProposalReviewsForAssociate ignora revisão de lead excluído", async () => {
    const { BackofficeAllUsersRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/AllUsersRepository/BackofficeAllUsersRepository"
    );
    const s = await makeScenario("review-trash");
    await prisma.leadProposalReview.create({ data: { leadId: s.leadId, status: "submitted" } });
    const repo = new BackofficeAllUsersRepository();

    expect(await repo.hasOpenProposalReviewsForAssociate(s.master.id)).toBe(true);
    await setLeadTrashed(s.leadId, true);
    expect(await repo.hasOpenProposalReviewsForAssociate(s.master.id)).toBe(false);
    await setLeadTrashed(s.leadId, false);
    expect(await repo.hasOpenProposalReviewsForAssociate(s.master.id)).toBe(true);
  });
});

describe("agendamento público: link e RSVP de lead na lixeira não abrem", () => {
  it("token do agendamento, token de RSVP e findPublicScheduleById devolvem o registro ativo e null na lixeira", async () => {
    const s = await makeScenario("public-schedule-trash");
    const shareTokenHash = `share-${randomUUID()}`;
    const rsvpTokenHash = `rsvp-${randomUUID()}`;
    await prisma.leadsSchedule.update({
      where: { id: s.scheduleId },
      data: { publicShareTokenHash: shareTokenHash, publicShareExpiresAt: new Date(Date.now() + 7 * DAY_MS) },
    });
    await prisma.publicScheduleRsvpLink.create({
      data: {
        scheduleId: s.scheduleId,
        attendeeEmail: `convidado-${randomUUID()}@example.test`,
        tokenHash: rsvpTokenHash,
        expiresAt: new Date(Date.now() + 7 * DAY_MS),
      },
    });
    const readAll = async () => ({
      byShareToken: await scheduleShareRepository.findPublicScheduleByTokenHash(shareTokenHash),
      byRsvpToken: await scheduleShareRepository.findPublicScheduleByTokenHash(rsvpTokenHash, rsvpTokenHash),
      byId: await scheduleShareRepository.findPublicScheduleById(s.scheduleId),
    });

    const live = await readAll();
    expect(live.byShareToken?.id).toBe(s.scheduleId);
    expect(live.byRsvpToken?.id).toBe(s.scheduleId);
    expect(live.byRsvpToken?.rsvpLink).not.toBeNull();
    expect(live.byId?.id).toBe(s.scheduleId);

    await setLeadTrashed(s.leadId, true);
    const trashed = await readAll();
    expect(trashed.byShareToken).toBeNull();
    expect(trashed.byRsvpToken).toBeNull();
    expect(trashed.byId).toBeNull();
  });
});
