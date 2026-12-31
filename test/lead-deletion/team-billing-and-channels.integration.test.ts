import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test";
import { randomUUID } from "crypto";
import {
  cleanupLeadDeletionFixtures,
  countRowsByColumn,
  dateOf,
  loadPrisma,
  makeScenario,
  makeTeam,
  readRowJson,
} from "./support";

/**
 * Time excluído sai da cobrança e não deixa canais ativos nem domínios presos.
 * Leitura do estado por SQL/Prisma de tabelas que não são de lead; leads por SQL puro.
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
mock.module("server-only", () => ({}));
const prisma = await loadPrisma();

describe("cobrança não conta time excluído", () => {
  beforeAll(async () => {
    await import("@/app/api/infra/data/repositories/billing/BillingRepository");
    await import("@/app/api/infra/data/repositories/billing/SubscriptionCreditRepository");
  }, 60_000);

  afterAll(() => cleanupLeadDeletionFixtures());

  it("master com 2 times exclui 1: as duas contagens de cobrança devolvem 1", async () => {
    const { billingRepository } = await import("@/app/api/infra/data/repositories/billing/BillingRepository");
    const { subscriptionCreditRepository } = await import(
      "@/app/api/infra/data/repositories/billing/SubscriptionCreditRepository"
    );
    const { teamRepository } = await import("@/app/api/infra/data/repositories/team/TeamRepository");
    const scenario = await makeScenario("cobranca-dois-times");
    await makeTeam(scenario.master.id, "Time extra");

    expect((await billingRepository.getBillingSnapshot(scenario.master.id))?.teamCount).toBe(2);

    await teamRepository.deleteTeam(scenario.teamId, scenario.master.id);

    expect((await billingRepository.getBillingSnapshot(scenario.master.id))?.teamCount).toBe(1);
    expect((await subscriptionCreditRepository.getSummary(scenario.master.id)).teamCount).toBe(1);
  });
});

describe("exclusão de time desliga canais e libera domínios", () => {
  afterAll(() => cleanupLeadDeletionFixtures());

  it("formulário publicado, landing, automação, campanha agendada, webhook e domínio: nada fica ativo, o domínio é reutilizável e o lead segue na lixeira", async () => {
    const { teamRepository } = await import("@/app/api/infra/data/repositories/team/TeamRepository");
    const scenario = await makeScenario("canais");
    const suffix = randomUUID().slice(0, 8);
    const formHost = `formulario-${suffix}.test`;
    const studioHost = `estudio-${suffix}.test`;

    const form = await prisma.publicForm.create({
      data: { teamId: scenario.teamId, createdById: scenario.master.id, name: "Formulário", status: "published" },
      select: { id: true },
    });
    await prisma.landingPage.create({
      data: {
        teamId: scenario.teamId,
        publicFormId: form.id,
        createdById: scenario.master.id,
        name: "Landing",
        templateSlug: "base",
        status: "published",
      },
    });
    await prisma.teamAutomationRule.create({
      data: {
        teamId: scenario.teamId,
        createdBy: scenario.master.id,
        name: "Regra ativa",
        triggerType: "lead_created",
        triggerConfig: {},
        actionType: "create_notification",
        actionConfig: {},
        isEnabled: true,
      },
    });
    // Modelo é o próprio grupo de versão (FK autorreferenciada).
    const templateId = randomUUID();
    const template = await prisma.emailTemplate.create({
      data: {
        id: templateId,
        teamId: scenario.teamId,
        createdBy: scenario.master.id,
        name: "Modelo",
        subject: "Assunto",
        versionGroupId: templateId,
      },
      select: { id: true },
    });
    await prisma.emailCampaign.create({
      data: {
        teamId: scenario.teamId,
        createdBy: scenario.master.id,
        name: "Campanha agendada",
        templateId: template.id,
        status: "scheduled",
        scheduledAt: new Date(Date.now() + 86_400_000),
      },
    });
    await prisma.teamWebhook.create({
      data: {
        teamId: scenario.teamId,
        direction: "outbound",
        name: "Webhook de saída",
        updatedByProfileId: scenario.master.id,
        status: "active",
      },
    });
    const whatsappToken = `wh-${suffix}`;
    await prisma.teamWhatsAppConnection.create({
      data: {
        teamId: scenario.teamId,
        sessionId: `sess-${suffix}`,
        webhookToken: whatsappToken,
        createdByProfileId: scenario.master.id,
        status: "connected",
        isEnabled: true,
      },
    });
    await prisma.teamStudioDomain.create({ data: { teamId: scenario.teamId, hostname: studioHost } });
    await prisma.teamFormDomain.create({ data: { teamId: scenario.teamId, hostname: formHost } });

    await teamRepository.deleteTeam(scenario.teamId, scenario.master.id);

    expect(await prisma.publicForm.count({ where: { teamId: scenario.teamId, status: "published" } })).toBe(0);
    expect(await prisma.landingPage.count({ where: { teamId: scenario.teamId, status: "published" } })).toBe(0);
    expect(await prisma.teamAutomationRule.count({ where: { teamId: scenario.teamId, isEnabled: true } })).toBe(0);
    expect(await prisma.emailCampaign.count({ where: { teamId: scenario.teamId, status: "scheduled" } })).toBe(0);
    expect(await prisma.teamWebhook.count({ where: { teamId: scenario.teamId, status: "active" } })).toBe(0);
    const connection = await prisma.teamWhatsAppConnection.findUnique({
      where: { teamId: scenario.teamId },
      select: { isEnabled: true, status: true, webhookToken: true },
    });
    expect(connection?.isEnabled).toBe(false);
    expect(connection?.status).toBe("disconnected");
    expect(connection?.webhookToken).not.toBe(whatsappToken);
    expect(await prisma.teamStudioDomain.count({ where: { teamId: scenario.teamId } })).toBe(0);
    expect(await prisma.teamFormDomain.count({ where: { teamId: scenario.teamId } })).toBe(0);

    // O mesmo domínio tem que poder ser cadastrado em outro time.
    const otherTeamId = await makeTeam(scenario.master.id, "Outro time");
    await prisma.teamStudioDomain.create({ data: { teamId: otherTeamId, hostname: studioHost } });
    await prisma.teamFormDomain.create({ data: { teamId: otherTeamId, hostname: formHost } });

    // O lead segue íntegro na lixeira, com agenda e atividade.
    const lead = await readRowJson("corretor_studio_leads", scenario.leadId);
    expect(lead, "a linha do lead sumiu").not.toBeNull();
    expect(dateOf(lead, "deletedAt")).not.toBeNull();
    expect(await countRowsByColumn("corretor_studio_leads_schedule", "leadId", scenario.leadId)).toBe(1);
    expect(await countRowsByColumn("corretor_studio_lead_activities", "leadId", scenario.leadId)).toBe(1);
  });

  it("créditos de e-mail deixam de renovar e convites de operador do time somem; os de outro time ficam", async () => {
    const { teamRepository } = await import("@/app/api/infra/data/repositories/team/TeamRepository");
    const scenario = await makeScenario("creditos-convites");
    const otherTeamId = await makeTeam(scenario.master.id, "Time que fica");
    const teamIds = [scenario.teamId, otherTeamId];
    for (const teamId of teamIds) {
      await prisma.emailCreditSubscription.create({
        data: {
          teamId,
          plan: "starter",
          monthlyCredits: 100,
          currentPeriodStart: new Date(Date.now() - 86_400_000),
          currentPeriodEnd: new Date(Date.now() + 86_400_000),
        },
      });
      await prisma.pendingOperator.create({
        data: {
          managerId: scenario.master.id,
          teamId,
          name: "Convidado",
          email: `convidado-${randomUUID()}@example.test`,
          role: "operator",
          paymentStatus: "PENDING",
          paymentMethod: "PIX",
        },
      });
    }

    await teamRepository.deleteTeam(scenario.teamId, scenario.master.id);

    const subscriptions = await prisma.emailCreditSubscription.findMany({
      where: { teamId: { in: teamIds } },
      select: { teamId: true, status: true, canceledAt: true },
    });
    const deleted = subscriptions.find((subscription) => subscription.teamId === scenario.teamId);
    expect(deleted?.status).toBe("canceled");
    expect(deleted?.canceledAt).not.toBeNull();
    expect(subscriptions.find((subscription) => subscription.teamId === otherTeamId)?.status).toBe("active");
    expect(await prisma.pendingOperator.count({ where: { teamId: scenario.teamId } })).toBe(0);
    expect(await prisma.pendingOperator.count({ where: { teamId: otherTeamId } })).toBe(1);
  });
});
