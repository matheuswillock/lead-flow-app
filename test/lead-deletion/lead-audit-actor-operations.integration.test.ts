import { randomUUID } from "crypto";
import { afterAll, afterEach, describe, expect, it, mock, spyOn } from "bun:test";
import {
  DAY_MS,
  addMember,
  cleanupLeadDeletionFixtures,
  loadPrisma,
  makeActor,
  makeLead,
  makeTeam,
  readAuditForLead,
  type Actor,
  type AuditRecord,
} from "./support";

/**
 * Autor e origem nas operações de lead que não passam pelos repositórios de lead:
 * WhatsApp (donos do lead pela conversa), cobrança (regularização paga) e scripts.
 *
 * Regra: autor é o perfil autenticado que causou a mudança; sem usuário autenticado, actorProfileId nulo
 * com a source certa. Nenhum teste presume autor a partir de master, updatedBy, assignedTo ou closerId.
 *
 * Rodar: bash dc.sh run "bash .<nome>-tmp.sh test/lead-deletion/lead-audit-actor-operations.integration.test.ts"
 */
mock.module("server-only", () => ({}));
const prisma = await loadPrisma();

afterAll(() => cleanupLeadDeletionFixtures());
afterEach(() => mock.restore());

/**
 * Operações que já gravam autor e source, mas ainda sem teste: bot, transferência com agenda diferida e
 * exclusão de operador. Os repositórios e serviços de agenda/e-mail são espionados (sem Google nem e-mail real);
 * o que se afirma é o contexto de auditoria entregue a cada escrita.
 */
describe("autor e origem — bot, agenda da transferência e exclusão de operador", () => {
  it("agendar pelo bot entrega à agenda o perfil do vínculo e source bot", async () => {
    const { backofficeBotRepository } = await import(
      "@/app/api/infra/data/repositories/backofficeBot/BackofficeBotRepository"
    );
    const { studioBotActionRepository } = await import(
      "@/app/api/infra/data/repositories/backofficeBot/StudioBotActionRepository"
    );
    const { leadScheduleService } = await import("@/app/api/services/leadSchedule/LeadScheduleService");
    const { backofficeBotActionUseCase } = await import(
      "@/app/api/useCases/backofficeBot/BackofficeBotActionUseCase"
    );
    const manager = await makeActor("bot-mgr");
    const closer = await makeActor("bot-closer");
    const teamId = await makeTeam(manager.id, "Bot agenda");
    await addMember(teamId, manager.id, "manager", []);
    const leadId = await makeLead(teamId, manager.id, "Lead bot");

    spyOn(backofficeBotRepository, "findUserLinkById").mockResolvedValue({ id: "link-bot-1", isActive: true, profileId: manager.id } as never);
    spyOn(backofficeBotRepository, "findActiveSession").mockResolvedValue(null);
    spyOn(backofficeBotRepository, "findProfileActiveTeam").mockResolvedValue({ activeTeamId: teamId } as never);
    spyOn(backofficeBotRepository, "findProfileBotContext").mockResolvedValue({ isMaster: false } as never);
    spyOn(backofficeBotRepository, "findTeamMemberForBot").mockResolvedValue({ role: "manager" } as never);
    spyOn(backofficeBotRepository, "findMessageByChannelMessageId").mockResolvedValue(null);
    spyOn(backofficeBotRepository, "findPrimaryChannel").mockResolvedValue(null);
    spyOn(studioBotActionRepository, "findLeadPolicyContext").mockResolvedValue({ assignedTo: null, closerId: null } as never);
    spyOn(studioBotActionRepository, "findLeadForSchedule").mockResolvedValue({
      id: leadId,
      name: "Lead bot",
      email: null,
      status: "new_opportunity",
      managerId: manager.id,
      assignedTo: null,
      closerId: null,
      leadCode: "LBOT",
      assignee: null,
    } as never);
    const createSchedule = spyOn(leadScheduleService, "createSchedule").mockResolvedValue({
      isValid: true,
      successMessages: ["ok"],
      errorMessages: [],
      result: null,
    } as never);

    const result = await backofficeBotActionUseCase.executeAction("schedule_meeting", {
      userLinkId: "link-bot-1",
      teamId,
      params: { leadId, closerId: closer.id, date: new Date(Date.now() + 3 * DAY_MS).toISOString() },
    });

    expect(result.isValid).toBe(true);
    expect(createSchedule).toHaveBeenCalledTimes(1);
    const input = createSchedule.mock.calls[0]?.[0] as { audit?: unknown };
    expect(input.audit).toEqual({ actorProfileId: manager.id, source: "bot" });
  });

  it("agenda diferida da transferência usa o audit recebido na agenda e na marcação do vínculo", async () => {
    const { LeadUseCase } = await import("@/app/api/useCases/leads/LeadUseCase");
    const { leadScheduleService } = await import("@/app/api/services/leadSchedule/LeadScheduleService");
    const { leadTransferRepository } = await import(
      "@/app/api/infra/data/repositories/leadTransfer/LeadTransferRepository"
    );
    const actor = await makeActor("def-actor");
    const audit = { actorProfileId: actor.id, source: "app" as const };

    const createSchedule = spyOn(leadScheduleService, "createSchedule").mockResolvedValue({
      isValid: true,
      successMessages: [],
      errorMessages: [],
      result: null,
    } as never);
    const markScheduled = spyOn(leadTransferRepository, "markScheduledAtTransfer").mockResolvedValue(undefined);

    const useCase = new LeadUseCase({} as never, {} as never);
    await useCase.runDeferredTransferScheduleAfterTransfer(
      "lead-def-1",
      {
        deferredSchedule: { meetingDate: "2026-12-30T12:00:00.000Z" },
        transferredByProfileId: actor.id,
        sourceTeamId: "team-source",
        targetTeamId: "team-target",
        lead: { leadCode: "LDEF", name: "Lead diferido" },
      } as never,
      audit,
    );

    expect(createSchedule).toHaveBeenCalledWith(expect.objectContaining({ audit }));
    expect(markScheduled).toHaveBeenCalledWith({ leadId: "lead-def-1", toTeamId: "team-target" }, audit);
  });

  it("excluir operador entrega a quem removeu como autor da realocação dos leads (ambos os caminhos)", async () => {
    const { ManagerUserUseCase } = await import("@/app/api/useCases/managerUser/ManagerUserUseCase");
    const { emailService } = await import("@/lib/services/EmailService");
    const remover = await makeActor("del-remover");
    const master = await makeActor("del-master");
    const operator = await makeActor("del-op");
    spyOn(emailService, "sendOperatorAccessRemovedEmail").mockResolvedValue(undefined as never);

    const profileFor = (id: string) =>
      id === master.id
        ? { id: master.id, isMaster: true, managerId: null, fullName: "Master", email: "master@example.test", supabaseId: null, asaasSubscriptionId: null }
        : { id: operator.id, isMaster: false, managerId: master.id, fullName: "Operador", email: "op@example.test", supabaseId: null };
    const profileRepository = { findById: mock(async (id: string) => profileFor(id)) };
    const reassignLeadsToMaster = mock(async (..._args: unknown[]) => 2);
    const managerUserRepository = {
      deleteOperator: mock(async (..._args: unknown[]) => undefined),
      deleteOperatorHard: mock(async (..._args: unknown[]) => undefined),
    };
    const useCase = new ManagerUserUseCase(
      managerUserRepository as never,
      { reassignLeadsToMaster } as never,
      profileRepository as never,
    );

    await useCase.deleteOperator(operator.id, remover.id);
    await useCase.deleteOperatorWithSubscriptionUpdate(operator.id, remover.id);

    expect(reassignLeadsToMaster).toHaveBeenNthCalledWith(1, operator.id, master.id, { actorProfileId: remover.id, source: "app" });
    expect(reassignLeadsToMaster).toHaveBeenNthCalledWith(2, operator.id, master.id, { actorProfileId: remover.id, source: "app" });
  });
});

function lastOf<T>(rows: T[]): T {
  const row = rows[rows.length - 1];
  if (!row) throw new Error("esperava ao menos uma linha de auditoria");
  return row;
}

/** Conversa do WhatsApp ligada a um lead, no time informado. */
async function makeConversation(teamId: string, creator: Actor, leadId: string | null): Promise<string> {
  const connection = await prisma.teamWhatsAppConnection.create({
    data: { teamId, sessionId: randomUUID(), webhookToken: randomUUID(), createdByProfileId: creator.id },
    select: { id: true },
  });
  const conversation = await prisma.whatsAppStudioConversation.create({
    data: {
      teamId,
      connectionId: connection.id,
      leadId,
      contactPhone: `55${randomUUID().replace(/-/g, "").slice(0, 11)}`,
    },
    select: { id: true },
  });
  return conversation.id;
}

async function leadUpdatesWith(leadId: string, field: "assignedTo" | "closerId"): Promise<AuditRecord[]> {
  const rows = await readAuditForLead(leadId);
  return rows.filter((row) => row.event === "UPDATE" && row.after !== null && field in row.after);
}

describe("autor e origem — WhatsApp: donos do lead pela conversa", () => {
  it("atribuir SDR pela tela grava UPDATE de assignedTo com o autor e source app", async () => {
    const { WhatsAppStudioRepository } = await import(
      "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
    );
    const manager = await makeActor("wa-assign-mgr");
    const operator = await makeActor("wa-assign-op");
    const teamId = await makeTeam(manager.id, "WA assign");
    const leadId = await makeLead(teamId, manager.id, "Lead WA atribuir");
    const conversationId = await makeConversation(teamId, manager, leadId);

    await new WhatsAppStudioRepository().updateConversationAssignment({
      conversationId,
      sdrProfileId: operator.id,
      leadOwners: {
        leadId,
        assignedTo: operator.id,
        audit: { actorProfileId: manager.id, source: "app" },
      },
    });

    const row = lastOf(await leadUpdatesWith(leadId, "assignedTo"));
    expect(row.actorProfileId).toBe(manager.id);
    expect(row.metadata?.source).toBe("app");
    expect(row.metadata?.actorSource).toBe("context");
    expect(row.after).toEqual({ assignedTo: operator.id });
  });

  it("vincular lead com donos da conversa grava UPDATE de closerId com o autor e source app", async () => {
    const { WhatsAppStudioRepository } = await import(
      "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
    );
    const manager = await makeActor("wa-link-mgr");
    const closer = await makeActor("wa-link-closer");
    const teamId = await makeTeam(manager.id, "WA link");
    const leadId = await makeLead(teamId, manager.id, "Lead WA vincular");
    const conversationId = await makeConversation(teamId, manager, null);

    await new WhatsAppStudioRepository().updateConversationLeadLink({
      conversationId,
      teamId,
      leadId,
      closerProfileId: closer.id,
      leadOwners: {
        leadId,
        closerId: closer.id,
        audit: { actorProfileId: manager.id, source: "app" },
      },
    });

    const row = lastOf(await leadUpdatesWith(leadId, "closerId"));
    expect(row.actorProfileId).toBe(manager.id);
    expect(row.metadata?.source).toBe("app");
    expect(row.after).toEqual({ closerId: closer.id });
  });
});

/** Regularização paga com um usuário revogado que é responsável por um lead do master. */
async function revokedRenewalSetup(label: string) {
  const { BillingGracePaymentRepository } = await import(
    "@/app/api/infra/data/repositories/billingGracePayment/BillingGracePaymentRepository"
  );
  const master = await makeActor(`${label}-master`);
  const revoked = await makeActor(`${label}-revoked`);
  const teamId = await makeTeam(master.id, `Renovação ${label}`);
  const leadId = await makeLead(teamId, master.id, `Lead ${label}`);
  await prisma.lead.update({ where: { id: leadId }, data: { assignedTo: revoked.id } });
  const payment = await prisma.billingGracePayment.create({
    data: {
      accountId: master.id,
      cycle: "monthly",
      amountCents: 9900,
      effectivePriceCents: 9900,
      status: "confirmed",
      provider: "TEST_PROVIDER",
      providerEnvironment: "test",
      idempotencyKey: randomUUID(),
      revokedProfileIds: [revoked.id],
      revokedTeamIds: [],
      addedTeamNames: [],
      addedUsers: [],
      confirmedAt: new Date(),
    },
    select: { id: true },
  });
  return { repository: new BillingGracePaymentRepository(), master, revoked, leadId, paymentId: payment.id };
}

/** Linha de auditoria da liberação do responsável (assignedTo indo para nulo). */
async function releaseRowFor(leadId: string): Promise<AuditRecord> {
  const rows = await readAuditForLead(leadId);
  return lastOf(rows.filter((row) => row.event === "UPDATE" && row.after !== null && row.after.assignedTo === null));
}

describe("autor e origem — cobrança: leads soltos na renovação", () => {
  it("renovação confirmada pelo webhook solta o responsável com autor nulo e source webhook", async () => {
    const { repository, revoked, leadId, paymentId } = await revokedRenewalSetup("bg-webhook");

    const completed = await repository.completeAndRestoreAccess(paymentId, { actorProfileId: null, source: "webhook" });

    expect(completed?.status).toBe("completed");
    expect(completed?.releasedLeads.map((lead) => lead.id)).toEqual([leadId]);
    const row = await releaseRowFor(leadId);
    expect(row.actorProfileId).toBeNull();
    expect(row.metadata?.source).toBe("webhook");
    expect(row.before).toEqual({ assignedTo: revoked.id });
    expect(row.after).toEqual({ assignedTo: null });
  });

  it("renovação confirmada na tela pelo master grava o autor autenticado com source app", async () => {
    const { repository, master, revoked, leadId, paymentId } = await revokedRenewalSetup("bg-app");

    const completed = await repository.completeAndRestoreAccess(paymentId, { actorProfileId: master.id, source: "app" });

    expect(completed?.status).toBe("completed");
    expect(completed?.releasedLeads.map((lead) => lead.id)).toEqual([leadId]);
    const row = await releaseRowFor(leadId);
    expect(row.actorProfileId).toBe(master.id);
    expect(row.metadata?.source).toBe("app");
    expect(row.before).toEqual({ assignedTo: revoked.id });
    expect(row.after).toEqual({ assignedTo: null });
  });
});
