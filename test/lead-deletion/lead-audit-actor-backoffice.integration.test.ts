import { randomUUID } from "crypto";
import { afterAll, describe, expect, it } from "bun:test";
import {
  cleanupLeadDeletionFixtures,
  loadPrisma,
  makeActor,
  makeBackofficeLead,
  makeScenario,
  readAuditForLead,
  type AuditRecord,
} from "./support";

/**
 * Autor e origem nas escritas de backoffice_leads feitas pelo repositório de adesão.
 *
 * Regra: o operador do backoffice autenticado é o autor (source backoffice). Formulário público de
 * auto-checkout e de pagamento por link não têm usuário: actorProfileId nulo com source public_form.
 *
 * RED: hoje o repositório não recebe o contexto, então a linha sai sem autor e com actorSource "unknown".
 *
 * Rodar: bash red.sh (dentro do container, via dc.sh run).
 */
const prisma = await loadPrisma();

/** Adesões criadas aqui prendem o lead (FK), então saem antes da limpeza compartilhada. */
const adhesionLeadIds: string[] = [];
/** Agendas criadas aqui também saem antes da limpeza compartilhada. */
const scheduleLeadIds: string[] = [];

afterAll(async () => {
  if (adhesionLeadIds.length > 0) {
    await prisma.backofficeAdhesion.deleteMany({ where: { leadId: { in: adhesionLeadIds } } });
  }
  if (scheduleLeadIds.length > 0) {
    await prisma.backofficeLeadSchedule.deleteMany({ where: { leadId: { in: scheduleLeadIds } } });
  }
  await cleanupLeadDeletionFixtures();
});

type Audit = { actorProfileId: string | null; source: string };

const backofficeOp = (actorProfileId: string): Audit => ({ actorProfileId, source: "backoffice" });
const publicForm: Audit = { actorProfileId: null, source: "public_form" };

function lastOf<T>(rows: T[]): T {
  const row = rows[rows.length - 1];
  if (!row) throw new Error("esperava ao menos uma linha de auditoria");
  return row;
}

async function backofficeLeadAudit(leadId: string): Promise<AuditRecord[]> {
  return readAuditForLead(leadId);
}

function adhesionInput(leadId: string) {
  return {
    leadId,
    fullName: "Adesão teste",
    phone: "11999990000",
    email: null,
    cpfCnpj: null,
    billingType: "PIX",
    plan: "crm",
    productId: null,
    cycle: "monthly",
    modules: [],
    extraTeams: 0,
    extraUsers: 0,
    monthlyBaseAmount: 0,
    monthlyExtraTeamsAmount: 0,
    monthlyExtraUsersAmount: 0,
    monthlyTotalAmount: 0,
    totalAmount: 0,
    tokenHash: randomUUID(),
    tokenPreview: "prev",
    expiresAt: new Date(Date.now() + 86_400_000),
  };
}

describe("autor e origem — escritas de backoffice_leads no repositório de adesão", () => {
  it("auto-checkout cria o lead com autor nulo e source public_form", async () => {
    const { BackofficeAdhesionRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/backofficeAdhesion/BackofficeAdhesionRepository"
    );
    const repo = new BackofficeAdhesionRepository();

    const lead = await repo.createSelfCheckoutLead(
      { name: "Lead auto-checkout", email: `ac-${randomUUID()}@example.test`, phone: "11999990001" },
      publicForm as never,
    );

    const row = lastOf((await backofficeLeadAudit(lead.id)).filter((r) => r.event === "CREATE"));
    expect(row.actorProfileId).toBeNull();
    expect(row.metadata?.source).toBe("public_form");
  });

  it("acrescentar nota do aceite dos termos grava UPDATE com autor nulo e source public_form", async () => {
    const { BackofficeAdhesionRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/backofficeAdhesion/BackofficeAdhesionRepository"
    );
    const leadId = await makeBackofficeLead("Lead aceite");

    await new BackofficeAdhesionRepository().appendLeadNote(leadId, "Aceite dos termos", publicForm as never);

    const row = lastOf((await backofficeLeadAudit(leadId)).filter((r) => r.after !== null && "notes" in r.after));
    expect(row.actorProfileId).toBeNull();
    expect(row.metadata?.source).toBe("public_form");
  });

  it("criar adesão a partir do lead grava o status com o operador e source backoffice", async () => {
    const { BackofficeAdhesionRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/backofficeAdhesion/BackofficeAdhesionRepository"
    );
    const operator = await makeActor("bo-create", "backoffice");
    const leadId = await makeBackofficeLead("Lead criar adesão");
    adhesionLeadIds.push(leadId);

    await new BackofficeAdhesionRepository().createAndMoveLeadToAdhesion(
      adhesionInput(leadId) as never,
      backofficeOp(operator.id) as never,
    );

    const row = lastOf((await backofficeLeadAudit(leadId)).filter((r) => r.after !== null && "status" in r.after));
    expect(row.actorProfileId).toBe(operator.id);
    expect(row.after).toMatchObject({ status: "new_adhesion" });
    expect(row.metadata?.source).toBe("backoffice");
    expect(row.metadata?.actorSource).toBe("context");
  });

  it("excluir adesão pendente devolve o lead com o operador e source backoffice", async () => {
    const { BackofficeAdhesionRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/backofficeAdhesion/BackofficeAdhesionRepository"
    );
    const operator = await makeActor("bo-cancel", "backoffice");
    const leadId = await makeBackofficeLead("Lead cancelar adesão");
    adhesionLeadIds.push(leadId);
    const repo = new BackofficeAdhesionRepository();
    const adhesion = await repo.createAndMoveLeadToAdhesion(
      adhesionInput(leadId) as never,
      backofficeOp(operator.id) as never,
    );

    await repo.cancelAdhesionAndRestoreLead(adhesion.id, "new_opportunity", backofficeOp(operator.id) as never);

    const row = lastOf((await backofficeLeadAudit(leadId)).filter((r) => r.after !== null && "status" in r.after && r.after.status === "new_opportunity"));
    expect(row.actorProfileId).toBe(operator.id);
    expect(row.metadata?.source).toBe("backoffice");
    expect(row.metadata?.actorSource).toBe("context");
  });

  it("trocar e-mail do lead pelo operador grava UPDATE de email com o autor", async () => {
    const { BackofficeAdhesionRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/backofficeAdhesion/BackofficeAdhesionRepository"
    );
    const operator = await makeActor("bo-email", "backoffice");
    const leadId = await makeBackofficeLead("Lead e-mail");
    const newEmail = `novo-${randomUUID()}@example.test`;

    await new BackofficeAdhesionRepository().syncLeadAndProfileEmails(
      { leadId, profileId: null, email: newEmail },
      backofficeOp(operator.id) as never,
    );

    const row = lastOf((await backofficeLeadAudit(leadId)).filter((r) => r.after !== null && "email" in r.after));
    expect(row.actorProfileId).toBe(operator.id);
    expect(row.after).toEqual({ email: newEmail });
    expect(row.metadata?.source).toBe("backoffice");
  });

  it("atualizar e-mail do lead (fallback) grava o autor e source backoffice", async () => {
    const { BackofficeAdhesionRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/backofficeAdhesion/BackofficeAdhesionRepository"
    );
    const operator = await makeActor("bo-email2", "backoffice");
    const leadId = await makeBackofficeLead("Lead e-mail 2");
    const newEmail = `fallback-${randomUUID()}@example.test`;

    await new BackofficeAdhesionRepository().updateLeadEmail(leadId, newEmail, backofficeOp(operator.id) as never);

    const row = lastOf((await backofficeLeadAudit(leadId)).filter((r) => r.after !== null && "email" in r.after));
    expect(row.actorProfileId).toBe(operator.id);
    expect(row.metadata?.source).toBe("backoffice");
  });
});

describe("autor e origem — escritas de backoffice_leads_schedule no repositório de agenda", () => {
  it("agendar pelo operador grava CREATE da agenda com o autor e source backoffice", async () => {
    const { BackofficeLeadScheduleRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/backofficeLeadSchedule/BackofficeLeadScheduleRepository"
    );
    const operator = await makeActor("bo-sched-create", "backoffice");
    const leadId = await makeBackofficeLead("Lead agenda");
    scheduleLeadIds.push(leadId);

    await new BackofficeLeadScheduleRepository().create(
      { leadId, date: new Date(Date.now() + 86_400_000), createdByProfileId: operator.id } as never,
      backofficeOp(operator.id) as never,
    );

    const rows = (await readAuditForLead(leadId)).filter((r) => r.metadata?.table === "backoffice_leads_schedule");
    const row = lastOf(rows.filter((r) => r.event === "CREATE"));
    expect(row.actorProfileId).toBe(operator.id);
    expect(row.metadata?.source).toBe("backoffice");
  });

  it("agendar pelo formulário público grava CREATE da agenda com autor nulo e source public_form", async () => {
    const { BackofficeLeadScheduleRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/backofficeLeadSchedule/BackofficeLeadScheduleRepository"
    );
    const leadId = await makeBackofficeLead("Lead agenda público");
    scheduleLeadIds.push(leadId);

    await new BackofficeLeadScheduleRepository().create(
      { leadId, date: new Date(Date.now() + 86_400_000) } as never,
      publicForm as never,
    );

    const rows = (await readAuditForLead(leadId)).filter((r) => r.metadata?.table === "backoffice_leads_schedule");
    const row = lastOf(rows.filter((r) => r.event === "CREATE"));
    expect(row.actorProfileId).toBeNull();
    expect(row.metadata?.source).toBe("public_form");
  });

  it("atualizar e cancelar agenda grava o operador e source backoffice nas linhas da agenda", async () => {
    const { BackofficeLeadScheduleRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/backofficeLeadSchedule/BackofficeLeadScheduleRepository"
    );
    const operator = await makeActor("bo-sched-upd", "backoffice");
    const leadId = await makeBackofficeLead("Lead agenda editar");
    scheduleLeadIds.push(leadId);
    const repo = new BackofficeLeadScheduleRepository();
    const schedule = await repo.create(
      { leadId, date: new Date(Date.now() + 86_400_000) } as never,
      backofficeOp(operator.id) as never,
    );

    await repo.update(schedule.id, { notes: "nova nota" } as never, backofficeOp(operator.id) as never);
    await repo.markCanceled(schedule.id, { canceledByProfileId: operator.id, cancelReason: "teste" }, backofficeOp(operator.id) as never);

    const rows = (await readAuditForLead(leadId)).filter((r) => r.metadata?.table === "backoffice_leads_schedule");
    const update = lastOf(rows.filter((r) => r.event === "UPDATE" && r.after !== null && "notes" in r.after));
    expect(update.actorProfileId).toBe(operator.id);
    expect(update.metadata?.source).toBe("backoffice");
    const cancel = lastOf(rows.filter((r) => r.after !== null && "isCanceled" in r.after));
    expect(cancel.actorProfileId).toBe(operator.id);
    expect(cancel.metadata?.source).toBe("backoffice");
  });
});

describe("autor e origem — repositório de propostas de associado (usuário autenticado, source app)", () => {
  it("criticar proposta grava a tarefa com o autor autenticado e source app", async () => {
    const { associateProposalRepository } = await import(
      "@/app/api/infra/data/repositories/associateProposal/AssociateProposalRepository"
    );
    const scenario = await makeScenario("assoc-crit");
    await associateProposalRepository.ensureProposalArtifacts(scenario.leadId);

    const taskId = await associateProposalRepository.criticizeProposal({
      leadId: scenario.leadId,
      title: "Revisar proposta",
      message: "Ajustar o valor",
      reviewedByProfileId: scenario.manager.id,
      assigneeId: scenario.manager.id,
      createdByProfileId: scenario.manager.id,
      audit: { actorProfileId: scenario.manager.id, source: "app" },
    } as never);

    expect(taskId).not.toBeNull();
    const rows = (await readAuditForLead(scenario.leadId)).filter(
      (r) => r.metadata?.table === "corretor_studio_tasks" && r.event === "CREATE",
    );
    const row = lastOf(rows);
    expect(row.actorProfileId).toBe(scenario.manager.id);
    expect(row.metadata?.source).toBe("app");
  });

  it("registrar venda grava a mudança de status do lead com o autor autenticado e source app", async () => {
    const { associateProposalRepository } = await import(
      "@/app/api/infra/data/repositories/associateProposal/AssociateProposalRepository"
    );
    const scenario = await makeScenario("assoc-sale");

    await associateProposalRepository.registerSale({
      leadId: scenario.leadId,
      reviewedByProfileId: scenario.manager.id,
      operatorName: "Operadora teste",
      salePayload: { operatorName: "Operadora teste" },
      audit: { actorProfileId: scenario.manager.id, source: "app" },
    } as never);

    const rows = (await readAuditForLead(scenario.leadId)).filter(
      (r) => r.after !== null && "status" in r.after && r.after.status === "dps_agreement",
    );
    const row = lastOf(rows);
    expect(row.actorProfileId).toBe(scenario.manager.id);
    expect(row.metadata?.source).toBe("app");
  });

  it("registrar comprovante grava a mudança de status do lead com o autor autenticado e source app", async () => {
    const { associateProposalRepository } = await import(
      "@/app/api/infra/data/repositories/associateProposal/AssociateProposalRepository"
    );
    const scenario = await makeScenario("assoc-proof");
    const attachment = await prisma.leadAttachment.create({
      data: {
        leadId: scenario.leadId,
        fileName: "comprovante.pdf",
        fileUrl: "https://example.test/comprovante.pdf",
        storagePath: "leads/comprovante.pdf",
        fileType: "application/pdf",
        fileSize: 10,
        uploadedBy: scenario.manager.id,
      } as never,
      select: { id: true },
    });

    await associateProposalRepository.uploadPaymentProof(scenario.leadId, attachment.id, {
      actorProfileId: scenario.manager.id,
      source: "app",
    } as never);

    const rows = (await readAuditForLead(scenario.leadId)).filter(
      (r) => r.after !== null && "status" in r.after && r.after.status === "dps_agreement",
    );
    const row = lastOf(rows);
    expect(row.actorProfileId).toBe(scenario.manager.id);
    expect(row.metadata?.source).toBe("app");
  });
});
