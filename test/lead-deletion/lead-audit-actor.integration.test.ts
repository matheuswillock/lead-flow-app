import { randomUUID } from "crypto";
import { afterAll, describe, expect, it } from "bun:test";
import type { AutomationExecutionContext } from "@/app/api/services/teamAutomation/executors/IAutomationActionExecutor";
import {
  addMember,
  captureError,
  cleanupLeadDeletionFixtures,
  loadPrisma,
  makeActor,
  makeLead,
  makeScenario,
  makeTeam,
  readAuditForLead,
  trackLeadForCleanup,
  type Actor,
  type AuditRecord,
} from "./support";

/**
 * Autor e origem em cada escrita que altera lead ou tabela-filha auditada (corretor_studio_audit_logs).
 *
 * Regra: autor é o profileId autenticado que causou a mudança, passado pela interface até o repositório.
 * Formulário público, automação, webhook, cron e backoffice sem usuário usam actorProfileId nulo com a source
 * certa. Nenhum teste aqui presume autor a partir de master, updatedBy, assignedTo ou closerId.
 *
 * RED: hoje as escritas não recebem o contexto, então a linha sai com actorSource "unknown" (ou sem autor).
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
const prisma = await loadPrisma();

afterAll(() => cleanupLeadDeletionFixtures());

type Ctx = { actorProfileId: string | null; source: string; requestId?: string | null; metadata?: Record<string, unknown> };

const byApp = (actor: Actor): Ctx => ({ actorProfileId: actor.id, source: "app", requestId: "req-actor" });

async function auditFor(leadId: string, table?: string): Promise<AuditRecord[]> {
  const rows = await readAuditForLead(leadId);
  return table ? rows.filter((row) => row.metadata?.table === table) : rows;
}

/** A última linha da tabela (ou do lead) é a da operação que o teste acabou de fazer. */
function lastOf<T>(rows: T[]): T {
  const row = rows[rows.length - 1];
  if (!row) throw new Error("esperava ao menos uma linha de auditoria");
  return row;
}

describe("autor e origem na auditoria — repositórios de lead", () => {
  it("criar lead pelo app grava CREATE com o autor e source app", async () => {
    const { LeadRepository } = await import("@/app/api/infra/data/repositories/lead/LeadRepository");
    const actor = await makeActor("act-create");
    const teamId = await makeTeam(actor.id, "Act create");
    const leadId = randomUUID();
    await new LeadRepository().create(
      { id: leadId, leadCode: `AC${leadId.replace(/-/g, "").slice(0, 10)}`, managerId: actor.id, teamId, name: "Lead criado", status: "new_opportunity" } as never,
      byApp(actor) as never,
    );
    trackLeadForCleanup(leadId);

    const row = lastOf((await auditFor(leadId)).filter((r) => r.event === "CREATE"));
    expect(row.actorProfileId).toBe(actor.id);
    expect(row.metadata?.source).toBe("app");
    expect(row.metadata?.actorSource).toBe("context");
  });

  it("editar lead pelo app grava UPDATE com o autor e source app", async () => {
    const { LeadRepository } = await import("@/app/api/infra/data/repositories/lead/LeadRepository");
    const actor = await makeActor("act-update");
    const teamId = await makeTeam(actor.id, "Act update");
    const leadId = await makeLead(teamId, actor.id, "Antes");

    await new LeadRepository().update(leadId, { name: "Depois" }, byApp(actor) as never);

    const row = lastOf((await auditFor(leadId)).filter((r) => r.event === "UPDATE"));
    expect(row.actorProfileId).toBe(actor.id);
    expect(row.metadata?.source).toBe("app");
    expect(row.before).toEqual({ name: "Antes" });
    expect(row.after).toEqual({ name: "Depois" });
  });

  it("mudar status pelo app grava UPDATE do status com o autor", async () => {
    const { LeadRepository } = await import("@/app/api/infra/data/repositories/lead/LeadRepository");
    const actor = await makeActor("act-status");
    const teamId = await makeTeam(actor.id, "Act status");
    const leadId = await makeLead(teamId, actor.id);

    await new LeadRepository().updateStatus(leadId, "scheduled", byApp(actor) as never);

    const row = lastOf((await auditFor(leadId)).filter((r) => r.after !== null && "status" in r.after));
    expect(row.actorProfileId).toBe(actor.id);
    expect(row.after).toEqual({ status: "scheduled" });
  });

  it("atribuir operador pelo app grava UPDATE de assignedTo com o autor", async () => {
    const { LeadRepository } = await import("@/app/api/infra/data/repositories/lead/LeadRepository");
    const actor = await makeActor("act-assign");
    const operator = await makeActor("act-assign-op");
    const teamId = await makeTeam(actor.id, "Act assign");
    const leadId = await makeLead(teamId, actor.id);

    await new LeadRepository().assignToOperator(leadId, operator.id, byApp(actor) as never);

    const row = lastOf((await auditFor(leadId)).filter((r) => r.after !== null && "assignedTo" in r.after));
    expect(row.actorProfileId).toBe(actor.id);
    expect(row.after).toEqual({ assignedTo: operator.id });
  });

  it("transferir lead entre times grava UPDATE de teamId com o autor", async () => {
    const { LeadRepository } = await import("@/app/api/infra/data/repositories/lead/LeadRepository");
    const actor = await makeActor("act-transfer");
    const origin = await makeTeam(actor.id, "Act origem");
    const destination = await makeTeam(actor.id, "Act destino");
    const leadId = await makeLead(origin, actor.id);

    await new LeadRepository().transferToTeam(leadId, destination, actor.id, null, byApp(actor) as never);

    const row = lastOf((await auditFor(leadId)).filter((r) => r.after !== null && "teamId" in r.after));
    expect(row.actorProfileId).toBe(actor.id);
    expect(row.after?.teamId).toBe(destination);
    expect(row.before?.teamId).toBe(origin);
  });

  it("transferir para outro gerente e limpar flag de transferência gravam o autor", async () => {
    const { LeadRepository } = await import("@/app/api/infra/data/repositories/lead/LeadRepository");
    const actor = await makeActor("act-transfer-mgr");
    const newManager = await makeActor("act-transfer-mgr2");
    const teamId = await makeTeam(actor.id, "Act mgr");
    const leadId = await makeLead(teamId, actor.id);

    await new LeadRepository().transferToManager(leadId, newManager.id, byApp(actor) as never, "teste");
    await new LeadRepository().clearTransferFlag(leadId, byApp(actor) as never);

    const rows = await auditFor(leadId);
    const managerChange = rows.filter((r) => r.after !== null && "managerId" in r.after);
    expect(managerChange.length).toBeGreaterThan(0);
    expect(lastOf(managerChange).actorProfileId).toBe(actor.id);
  });
});

describe("autor e origem — agenda, finalização, tags, campos, tarefas, anexos", () => {
  it("agendar grava a linha da agenda com o autor", async () => {
    const { LeadScheduleRepository } = await import("@/app/api/infra/data/repositories/leadSchedule/LeadScheduleRepository");
    const scenario = await makeScenario("act-agenda");
    // makeScenario já agenda um lead; a agenda é 1 por lead, então este teste usa um lead sem agenda.
    const leadId = await makeLead(scenario.teamId, scenario.manager.id, "Lead para agendar");

    await new LeadScheduleRepository().create(
      { leadId, date: new Date(Date.now() + 3 * 86_400_000) },
      byApp(scenario.manager) as never,
    );

    const rows = (await auditFor(leadId, "corretor_studio_leads_schedule")).filter((r) => r.event === "CREATE");
    expect(rows.length).toBeGreaterThan(0);
    expect(lastOf(rows).actorProfileId).toBe(scenario.manager.id);
  });

  it("cancelar agenda grava a remoção da linha com o autor", async () => {
    const { LeadScheduleRepository } = await import("@/app/api/infra/data/repositories/leadSchedule/LeadScheduleRepository");
    const scenario = await makeScenario("act-cancel");

    await new LeadScheduleRepository().delete(scenario.scheduleId, byApp(scenario.manager) as never);

    const rows = await auditFor(scenario.leadId, "corretor_studio_leads_schedule");
    const removal = rows.filter((r) => r.action === "DELETE");
    expect(removal.length).toBeGreaterThan(0);
    expect(lastOf(removal).actorProfileId).toBe(scenario.manager.id);
  });

  it("finalizar grava a linha de finalização com o autor", async () => {
    const { LeadFinalizedRepository } = await import("@/app/api/infra/data/repositories/leadFinalized/LeadFinalizedRepository");
    const scenario = await makeScenario("act-final");
    const now = new Date();

    await new LeadFinalizedRepository().create(
      { leadId: scenario.leadId, finalizedAt: now, startDateAt: now, duration: 30, amount: 1000 } as never,
      byApp(scenario.manager) as never,
    );

    const rows = await auditFor(scenario.leadId, "corretor_studio_lead_finalized");
    expect(rows.length).toBeGreaterThan(0);
    expect(lastOf(rows).actorProfileId).toBe(scenario.manager.id);
  });

  it("aplicar e remover tag grava o autor nas linhas de atribuição", async () => {
    const { leadTagUseCase } = await import("@/app/api/useCases/leads/LeadTagUseCase");
    const scenario = await makeScenario("act-tag");
    const tag = await prisma.leadTag.create({ data: { teamId: scenario.teamId, name: "Quente", color: "#ff0000" }, select: { id: true } });

    await leadTagUseCase.applyTagToLead(scenario.leadId, tag.id, scenario.teamId, byApp(scenario.manager) as never);
    await leadTagUseCase.removeTagFromLead(scenario.leadId, tag.id, scenario.teamId, byApp(scenario.manager) as never);

    const rows = await auditFor(scenario.leadId, "corretor_studio_lead_tag_assignments");
    expect(rows.length).toBe(2);
    for (const row of rows) expect(row.actorProfileId).toBe(scenario.manager.id);
  });

  it("gravar valor de campo personalizado grava o autor na linha do valor", async () => {
    const { LeadCustomFieldRepository } = await import("@/app/api/infra/data/repositories/leadCustomField/LeadCustomFieldRepository");
    const scenario = await makeScenario("act-field");
    const definition = await prisma.leadCustomFieldDefinition.create({
      data: { teamId: scenario.teamId, createdBy: scenario.manager.id, key: `k${randomUUID().slice(0, 6)}`, label: "Orçamento", type: "text" },
      select: { id: true },
    });

    await new LeadCustomFieldRepository().upsertValuesForLead(
      scenario.leadId,
      [{ definitionId: definition.id, value: "R$ 10" }],
      byApp(scenario.manager) as never,
    );

    const rows = await auditFor(scenario.leadId, "corretor_studio_lead_custom_field_values");
    expect(rows.length).toBeGreaterThan(0);
    expect(lastOf(rows).actorProfileId).toBe(scenario.manager.id);
  });

  it("criar tarefa grava o autor na atividade e na linha da tarefa", async () => {
    const { taskRepository } = await import("@/app/api/infra/data/repositories/task/TaskRepository");
    const scenario = await makeScenario("act-task");

    await taskRepository.createActivityAndTask(
      {
        leadId: scenario.leadId,
        title: "Ligar amanhã",
        taskType: "call",
        body: "Retornar contato",
        isUrgent: false,
        startAt: null,
        endAt: null,
        createdBy: scenario.manager.id,
        assigneeProfileIds: [],
        activityDto: {
          leadId: scenario.leadId,
          body: "Retornar contato",
          createdBy: scenario.manager.id,
          title: "Ligar amanhã",
          taskType: "call",
          isUrgent: false,
          assigneeProfileIds: [],
        },
      } as never,
      byApp(scenario.manager) as never,
    );

    const rows = await auditFor(scenario.leadId, "corretor_studio_tasks");
    expect(rows.length).toBeGreaterThan(0);
    expect(lastOf(rows).actorProfileId).toBe(scenario.manager.id);
  });

  it("anexo gravado pelo app grava o autor na linha do anexo", async () => {
    const { LeadAttachmentRepository } = await import("@/app/api/infra/data/repositories/leadAttachment/LeadAttachmentRepository");
    const scenario = await makeScenario("act-attach");

    await new LeadAttachmentRepository().create(
      {
        leadId: scenario.leadId,
        fileName: "proposta.pdf",
        fileUrl: "https://example.test/proposta.pdf",
        storagePath: "leads/proposta.pdf",
        fileType: "application/pdf",
        fileSize: 10,
        uploadedBy: scenario.manager.id,
      } as never,
      byApp(scenario.manager) as never,
    );

    const rows = await auditFor(scenario.leadId, "corretor_studio_lead_attachments");
    expect(rows.length).toBeGreaterThan(0);
    expect(lastOf(rows).actorProfileId).toBe(scenario.manager.id);
  });
});

describe("autor nulo e origem — fluxos sem usuário autenticado", () => {
  it("formulário público atualiza o lead com autor nulo e source public_form", async () => {
    const { publicFormsRepository } = await import("@/app/api/infra/data/repositories/publicForms/PublicFormsRepository");
    const scenario = await makeScenario("act-public");

    await publicFormsRepository.updateLead(scenario.leadId, { notes: "vindo do formulário" }, {
      actorProfileId: null,
      source: "public_form",
    } as never);

    const row = lastOf((await auditFor(scenario.leadId)).filter((r) => r.after !== null && "notes" in r.after));
    expect(row.actorProfileId).toBeNull();
    expect(row.metadata?.source).toBe("public_form");
  });

  it("automação atribui operador com autor nulo e source automation", async () => {
    const { AssignOperatorExecutor } = await import("@/app/api/services/teamAutomation/executors/AssignOperatorExecutor");
    const scenario = await makeScenario("act-automation");
    const newOperator = await makeActor("act-automation-op");
    await addMember(scenario.teamId, newOperator.id, "operator", ["SDR"]);

    const ctx = {
      rule: { id: randomUUID(), name: "Regra teste" },
      lead: { id: scenario.leadId, teamId: scenario.teamId, name: "Lead", assignedTo: null },
      triggerConfig: {},
      actionConfig: { assignStrategy: "specific_operator", operatorProfileId: newOperator.id },
    } as unknown as AutomationExecutionContext;
    await new AssignOperatorExecutor().execute(ctx);

    const row = lastOf((await auditFor(scenario.leadId)).filter((r) => r.after !== null && "assignedTo" in r.after));
    expect(row.actorProfileId).toBeNull();
    expect(row.metadata?.source).toBe("automation");
  });

  it("criar lead via MCP grava source mcp com o autor autenticado", async () => {
    const { LeadRepository } = await import("@/app/api/infra/data/repositories/lead/LeadRepository");
    const actor = await makeActor("act-mcp");
    const teamId = await makeTeam(actor.id, "Act mcp");
    const leadId = randomUUID();
    await new LeadRepository().create(
      { id: leadId, leadCode: `MC${leadId.replace(/-/g, "").slice(0, 10)}`, managerId: actor.id, teamId, name: "Lead MCP", status: "new_opportunity" } as never,
      { actorProfileId: actor.id, source: "mcp" } as never,
    );
    trackLeadForCleanup(leadId);

    const row = lastOf((await auditFor(leadId)).filter((r) => r.event === "CREATE"));
    expect(row.actorProfileId).toBe(actor.id);
    expect(row.metadata?.source).toBe("mcp");
  });

  it("lead do backoffice criado e atualizado grava o operador do backoffice e source backoffice", async () => {
    const { BackofficeLeadRepository } = await import("@/app/api/infra/data/repositories/backoffice/backofficeLead/BackofficeLeadRepository");
    const operator = await makeActor("act-bo", "backoffice");
    const repository = new BackofficeLeadRepository();
    const created = await repository.create({ name: "Lead backoffice" }, { actorProfileId: operator.id, source: "backoffice" } as never);
    const leadId = created.id;
    trackLeadForCleanup(leadId);

    await repository.update(leadId, { name: "Lead backoffice 2" }, { actorProfileId: operator.id, source: "backoffice" } as never);

    const rows = await readAuditForLead(leadId);
    expect(lastOf(rows.filter((r) => r.event === "CREATE")).actorProfileId).toBe(operator.id);
    expect(lastOf(rows.filter((r) => r.event === "UPDATE")).actorProfileId).toBe(operator.id);
    expect(lastOf(rows).metadata?.source).toBe("backoffice");
  });
});

describe("contexto não vaza e falha desfaz tudo", () => {
  it("escrita sem contexto logo depois de uma com contexto grava 'unknown', não o autor anterior", async () => {
    const { LeadRepository } = await import("@/app/api/infra/data/repositories/lead/LeadRepository");
    const actor = await makeActor("act-leak");
    const teamId = await makeTeam(actor.id, "Act leak");
    const leadId = await makeLead(teamId, actor.id);

    await new LeadRepository().update(leadId, { name: "Com contexto" }, byApp(actor) as never);
    await prisma.lead.update({ where: { id: leadId }, data: { name: "Sem contexto" } });

    const updates = (await readAuditForLead(leadId)).filter((r) => r.event === "UPDATE");
    const last = lastOf(updates);
    expect(last.after).toEqual({ name: "Sem contexto" });
    expect(last.metadata?.actorSource).toBe("unknown");
    expect(last.actorProfileId).toBeNull();
  });

  it("falha no meio da operação desfaz a mudança do lead e a linha de auditoria", async () => {
    const { LeadScheduleRepository } = await import("@/app/api/infra/data/repositories/leadSchedule/LeadScheduleRepository");
    const actor = await makeActor("act-rollback");
    const teamId = await makeTeam(actor.id, "Act rollback");
    const leadId = await makeLead(teamId, actor.id, "Lead original");
    const before = (await readAuditForLead(leadId)).length;

    const error = await captureError(() =>
      prisma.$transaction(async (tx) => {
        await new LeadScheduleRepository().upsertByLeadIdWithTx(
          tx,
          leadId,
          { leadId, date: new Date(Date.now() + 86_400_000) },
          byApp(actor) as never,
        );
        await tx.lead.update({ where: { id: leadId }, data: { name: "Não pode persistir" } });
        throw new Error("falha proposital no meio da operação");
      }),
    );

    expect(error?.message).toBe("falha proposital no meio da operação");
    expect((await readAuditForLead(leadId)).length).toBe(before);
    const agenda = await prisma.$queryRawUnsafe<Array<{ n: number }>>(
      `SELECT count(*)::int AS n FROM corretor_studio_leads_schedule WHERE "leadId" = $1::uuid`,
      leadId,
    );
    expect(agenda[0]?.n ?? 0).toBe(0);
    const nameRow = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
      `SELECT name FROM corretor_studio_leads WHERE id = $1::uuid`,
      leadId,
    );
    expect(nameRow[0]?.name).toBe("Lead original");
  });
});
