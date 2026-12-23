import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test";
import {
  LEAD_RETENTION_DAYS,
  addMember,
  cleanupLeadDeletionFixtures,
  countRowsByColumn,
  dateOf,
  daysBetween,
  loadPrisma,
  makeActor,
  makeBackofficeLead,
  makeLead,
  makeScenario,
  readAuditForLead,
  readRowJson,
  teamAccessFor,
} from "./support";

/**
 * Cada caminho de exclusão chama o código real. Depois de excluir, o lead continua no banco
 * (deletedAt, purgeAfter ~30 dias), o agendamento e as atividades continuam, e a auditoria registra o
 * autor certo.
 *
 * RED: hoje os caminhos fazem DELETE de verdade (cascata ou deleteWithSchedule), então a linha some.
 * Módulos novos (leadDeletionRepository, accountDeletionRepository) são importados dentro do teste.
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
// `server-only` lança fora do bundler do Next — mesmo padrão dos testes de rota.
mock.module("server-only", () => ({}));
const prisma = await loadPrisma();
const IMPORT_TIMEOUT_MS = 60_000;

/** Lead fica na lixeira: linha presente, deletedAt gravado, purgeAfter ~30 dias depois. */
async function expectLeadKeptInTrash(leadId: string): Promise<void> {
  const row = await readRowJson("corretor_studio_leads", leadId);
  expect(row, "a linha do lead sumiu do banco (hard delete)").not.toBeNull();
  const deletedAt = dateOf(row, "deletedAt");
  const purgeAfter = dateOf(row, "purgeAfter");
  expect(deletedAt, "deletedAt não foi gravado").not.toBeNull();
  expect(purgeAfter, "purgeAfter não foi gravado").not.toBeNull();
  const days = daysBetween(deletedAt!, purgeAfter!);
  expect(days).toBeGreaterThan(LEAD_RETENTION_DAYS - 1);
  expect(days).toBeLessThan(LEAD_RETENTION_DAYS + 1);
}

async function expectChildrenKept(leadId: string): Promise<void> {
  expect(await countRowsByColumn("corretor_studio_leads_schedule", "leadId", leadId)).toBe(1);
  expect(await countRowsByColumn("corretor_studio_lead_activities", "leadId", leadId)).toBe(1);
}

async function softDeleteEvents(leadId: string) {
  return (await readAuditForLead(leadId)).filter((row) => row.event === "SOFT_DELETE");
}

describe("caminhos de exclusão — lead continua no banco com autor registrado", () => {
  // O grafo do use case de leads é grande: carregado aqui para o import não consumir o tempo do 1º teste.
  beforeAll(async () => {
    await import("@/app/api/useCases/leads/leadUseCaseInstance");
  }, IMPORT_TIMEOUT_MS);

  afterAll(() => cleanupLeadDeletionFixtures());

  it("leadDeletionRepository.softDelete: deixa a linha com deletedAt/purgeAfter, mantém agenda e atividades e audita o autor", async () => {
    const { leadDeletionRepository } = await import(
      "@/app/api/infra/data/repositories/leadDeletion/LeadDeletionRepository"
    );
    const scenario = await makeScenario("softdelete");

    const result = await leadDeletionRepository.softDelete({
      leadId: scenario.leadId,
      teamId: scenario.teamId,
      actorProfileId: scenario.manager.id,
      source: "app",
    });

    expect(result.status).toBe("deleted");
    await expectLeadKeptInTrash(scenario.leadId);
    await expectChildrenKept(scenario.leadId);
    const soft = await softDeleteEvents(scenario.leadId);
    expect(soft).toHaveLength(1);
    expect(soft[0]?.actorProfileId).toBe(scenario.manager.id);
    expect(soft[0]?.metadata?.actorSource).toBe("context");
  });

  it("botão (leadUseCase.deleteLead): lead na lixeira, agenda e atividade mantidas, autor = manager, source 'app'", async () => {
    // O cenário não tem googleEventId: o ramo do Google Calendar em LeadUseCase.deleteLead não é executado.
    const { leadUseCase } = await import("@/app/api/useCases/leads/leadUseCaseInstance");
    const scenario = await makeScenario("botao");

    const output = await leadUseCase.deleteLead(scenario.manager.supabaseId, scenario.leadId, {
      source: "app",
      teamId: scenario.teamId,
    });

    expect(output.isValid).toBe(true);
    await expectLeadKeptInTrash(scenario.leadId);
    await expectChildrenKept(scenario.leadId);
    const soft = await softDeleteEvents(scenario.leadId);
    expect(soft).toHaveLength(1);
    expect(soft[0]?.actorProfileId).toBe(scenario.manager.id);
    expect(soft[0]?.metadata?.source).toBe("app");
  });

  it("botão: operador que não criou o lead é recusado e o lead segue ativo", async () => {
    const { leadUseCase } = await import("@/app/api/useCases/leads/leadUseCaseInstance");
    const scenario = await makeScenario("botao-operador");
    const outsider = await makeActor("operador-de-fora", "operator");
    await addMember(scenario.teamId, outsider.id, "operator", ["SDR"]);

    const output = await leadUseCase.deleteLead(outsider.supabaseId, scenario.leadId, {
      source: "app",
      teamId: scenario.teamId,
    });

    expect(output.isValid).toBe(false);
    const row = await readRowJson("corretor_studio_leads", scenario.leadId);
    expect(row, "o lead recusado não pode sumir").not.toBeNull();
    expect(dateOf(row, "deletedAt")).toBeNull();
    expect(await softDeleteEvents(scenario.leadId)).toHaveLength(0);
  });

  it("MCP (leadUseCase.deleteLead com source 'mcp' e reason): lead na lixeira, metadata.source 'mcp' e motivo registrado", async () => {
    // Nenhum teste existente monta o handler studio_delete_lead (registerCrmTools). Por isso este teste
    // exercita o mesmo use case que o handler chama, com as opções que ele passará.
    const { leadUseCase } = await import("@/app/api/useCases/leads/leadUseCaseInstance");
    const scenario = await makeScenario("mcp");

    const output = await leadUseCase.deleteLead(scenario.manager.supabaseId, scenario.leadId, {
      source: "mcp",
      teamId: scenario.teamId,
      reason: "duplicado confirmado pelo usuário",
    });

    expect(output.isValid).toBe(true);
    await expectLeadKeptInTrash(scenario.leadId);
    const soft = await softDeleteEvents(scenario.leadId);
    expect(soft).toHaveLength(1);
    expect(soft[0]?.metadata?.source).toBe("mcp");
    expect(soft[0]?.metadata?.reason).toBe("duplicado confirmado pelo usuário");
  });

  it("mesclagem (MergeLeadsUseCase): o lead de origem fica na lixeira com evento MERGE do autor, e o alvo segue intacto", async () => {
    const { MergeLeadsUseCase } = await import("@/app/api/useCases/leads/MergeLeadsUseCase");
    const scenario = await makeScenario("merge");
    const sourceLeadId = await makeLead(scenario.teamId, scenario.manager.id, "Lead duplicado");

    const output = await new MergeLeadsUseCase().execute(teamAccessFor(scenario.manager, scenario.teamId), {
      targetLeadId: scenario.leadId,
      sourceLeadId,
    });

    expect(output.isValid).toBe(true);
    await expectLeadKeptInTrash(sourceLeadId);
    const target = await readRowJson("corretor_studio_leads", scenario.leadId);
    expect(target).not.toBeNull();
    expect(dateOf(target, "deletedAt")).toBeNull();
    const merged = (await readAuditForLead(sourceLeadId)).filter((row) => row.event === "MERGE");
    expect(merged).toHaveLength(1);
    expect(merged[0]?.actorProfileId).toBe(scenario.manager.id);
    expect(merged[0]?.metadata?.mergedIntoLeadId).toBe(scenario.leadId);
  });

  it("exclusão de time (TeamManagementUseCase.deleteTeam): leads na lixeira com autor = quem excluiu o time", async () => {
    const { TeamManagementUseCase } = await import("@/app/api/useCases/teamManagement/TeamManagementUseCase");
    const { teamRepository } = await import("@/app/api/infra/data/repositories/team/TeamRepository");
    const { profileRepository } = await import("@/app/api/infra/data/repositories/profile/ProfileRepository");
    const scenario = await makeScenario("team-usecase");

    const output = await new TeamManagementUseCase(teamRepository, profileRepository).deleteTeam(
      scenario.teamId,
      scenario.master.id,
    );

    expect(output.isValid).toBe(true);
    await expectLeadKeptInTrash(scenario.leadId);
    await expectChildrenKept(scenario.leadId);
    const soft = await softDeleteEvents(scenario.leadId);
    expect(soft).toHaveLength(1);
    expect(soft[0]?.actorProfileId).toBe(scenario.master.id);
  });

  it("exclusão de time pelo backoffice (BackofficePlatformUsersRepository.deleteTeam): o autor é o operador do backoffice, não o master", async () => {
    const { BackofficePlatformUsersRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/PlatformUsersRepository/BackofficePlatformUsersRepository"
    );
    const scenario = await makeScenario("bo-team");
    const backofficeActor = await makeActor("bo-operador-time", "backoffice");

    await new BackofficePlatformUsersRepository().deleteTeam(scenario.teamId, scenario.master.id, backofficeActor.id);

    await expectLeadKeptInTrash(scenario.leadId);
    await expectChildrenKept(scenario.leadId);
    const soft = await softDeleteEvents(scenario.leadId);
    expect(soft).toHaveLength(1);
    expect(soft[0]?.actorProfileId).toBe(backofficeActor.id);
    expect(soft[0]?.actorProfileId).not.toBe(scenario.master.id);
  });

  it("backoffice deleteMasterUserWithAllMembers: leads dos times do master ficam na lixeira, autor = operador do backoffice", async () => {
    const { BackofficePlatformUsersRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/PlatformUsersRepository/BackofficePlatformUsersRepository"
    );
    const scenario = await makeScenario("bo-master-all");
    await prisma.profile.update({ where: { id: scenario.master.id }, data: { isMaster: true } });
    const backofficeActor = await makeActor("bo-operador-master", "backoffice");

    await new BackofficePlatformUsersRepository().deleteMasterUserWithAllMembers(
      scenario.master.id,
      backofficeActor.id,
    );

    await expectLeadKeptInTrash(scenario.leadId);
    const soft = await softDeleteEvents(scenario.leadId);
    expect(soft).toHaveLength(1);
    expect(soft[0]?.actorProfileId).toBe(backofficeActor.id);
  });

  it("backoffice softDeleteTeamCascade: leads com purgeAfter e uma linha de auditoria por lead, autor = operador do backoffice", async () => {
    const { BackofficeMemberRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/MemberRepository/BackofficeMemberRepository"
    );
    const scenario = await makeScenario("bo-cascata");
    const backofficeActor = await makeActor("bo-operador-cascata", "backoffice");

    await new BackofficeMemberRepository().softDeleteTeamCascade(scenario.teamId, backofficeActor.id, null);

    await expectLeadKeptInTrash(scenario.leadId);
    const soft = await softDeleteEvents(scenario.leadId);
    expect(soft).toHaveLength(1);
    expect(soft[0]?.actorProfileId).toBe(backofficeActor.id);
  });

  it("exclusão da própria conta de master (accountDeletionRepository.softDeleteAccount): leads do time na lixeira, autor = o próprio master", async () => {
    const { accountDeletionRepository } = await import(
      "@/app/api/infra/data/repositories/accountDeletion/AccountDeletionRepository"
    );
    const scenario = await makeScenario("conta-master");
    await prisma.profile.update({ where: { id: scenario.master.id }, data: { isMaster: true } });

    await accountDeletionRepository.softDeleteAccount({
      profileId: scenario.master.id,
      actorProfileId: scenario.master.id,
    });

    await expectLeadKeptInTrash(scenario.leadId);
    const soft = await softDeleteEvents(scenario.leadId);
    expect(soft).toHaveLength(1);
    expect(soft[0]?.actorProfileId).toBe(scenario.master.id);
  });

  it("exclusão da própria conta de operador (accountDeletionRepository.softDeleteAccount): lead atribuído continua ATIVO, sem responsável", async () => {
    const { accountDeletionRepository } = await import(
      "@/app/api/infra/data/repositories/accountDeletion/AccountDeletionRepository"
    );
    const scenario = await makeScenario("conta-operador");
    const operator = await makeActor("conta-operador-atribuido", "operator");
    await addMember(scenario.teamId, operator.id, "operator", ["SDR"]);
    const assignedLeadId = await makeLead(scenario.teamId, scenario.manager.id, "Lead atribuído ao operador");
    await prisma.lead.update({ where: { id: assignedLeadId }, data: { assignedTo: operator.id } });

    await accountDeletionRepository.softDeleteAccount({ profileId: operator.id, actorProfileId: operator.id });

    const row = await readRowJson("corretor_studio_leads", assignedLeadId);
    expect(row, "o lead do operador não pode sumir").not.toBeNull();
    expect(dateOf(row, "deletedAt"), "o lead deve continuar ATIVO no time").toBeNull();
    expect(row?.assignedTo ?? null, "o responsável deve ser limpo").toBeNull();
    expect(row?.teamId).toBe(scenario.teamId);
  });

  it("hoje, pela rota DELETE /api/v1/profiles/{supabaseId} (rota real, Supabase mockado): o lead do master não pode sumir", async () => {
    // Único mock: o cliente Supabase (senha e Auth admin). A rota DELETE não chama connection() nem
    // assertProfileOwnership (eles só existem em GET/PUT), e o master deste cenário não tem assinatura Asaas.
    const fakeSupabase = {
      auth: {
        signInWithPassword: async () => ({ data: {}, error: null }),
        getUser: async () => ({ data: { user: null }, error: null }),
        admin: { deleteUser: async () => ({ error: null }) },
      },
    };
    mock.module("@/lib/supabase/server", () => ({
      createSupabaseServer: async () => fakeSupabase,
      createSupabaseAdmin: () => fakeSupabase,
    }));

    const { DELETE } = await import("@/app/api/v1/profiles/[supabaseId]/route");
    const { NextRequest } = await import("next/server");
    const scenario = await makeScenario("rota-master");
    await prisma.profile.update({ where: { id: scenario.master.id }, data: { isMaster: true } });

    const response = await DELETE(
      new NextRequest(`http://localhost/api/v1/profiles/${scenario.master.supabaseId}`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: "senha-de-teste" }),
      }),
      { params: Promise.resolve({ supabaseId: scenario.master.supabaseId }) },
    );

    expect(response.status).toBe(200);
    await expectLeadKeptInTrash(scenario.leadId);
  });

  it("BackofficeLeadRepository.delete(id, { actorProfileId }): deletedByProfileId é exatamente esse ator", async () => {
    const { BackofficeLeadRepository } = await import(
      "@/app/api/infra/data/repositories/backoffice/backofficeLead/BackofficeLeadRepository"
    );
    const backofficeLeadId = await makeBackofficeLead("Lead backoffice excluído");
    const backofficeActor = await makeActor("bo-lead-delete", "backoffice");

    await new BackofficeLeadRepository().delete(backofficeLeadId, { actorProfileId: backofficeActor.id });

    const row = await readRowJson("backoffice_leads", backofficeLeadId);
    expect(row, "a linha do lead de backoffice sumiu do banco (hard delete)").not.toBeNull();
    expect(dateOf(row, "deletedAt"), "deletedAt não foi gravado").not.toBeNull();
    expect(dateOf(row, "purgeAfter"), "purgeAfter não foi gravado").not.toBeNull();
    expect(row?.deletedByProfileId).toBe(backofficeActor.id);
  });
});
