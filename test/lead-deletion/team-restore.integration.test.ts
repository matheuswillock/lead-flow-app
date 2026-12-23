import { afterAll, describe, expect, it, mock } from "bun:test";
import { randomUUID } from "crypto";
import {
  cleanupLeadDeletionFixtures,
  dateOf,
  loadPrisma,
  makeActor,
  makeScenario,
  makeTeam,
  readRowJson,
} from "./support";

/**
 * Restaurar time da lixeira: limpa a exclusão, recoloca o master como membro, não religa canais,
 * não restaura leads (isso é o fluxo de leads), não deixa dois times padrão e audita o operador do login.
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
mock.module("server-only", () => ({}));
const prisma = await loadPrisma();

type TeamRow = { deletedAt: Date | null; deletedByProfileId: string | null; isDefault: boolean } | null;

async function readTeam(teamId: string): Promise<TeamRow> {
  const rows = await prisma.$queryRawUnsafe<TeamRow[]>(
    `SELECT "deletedAt", "deletedByProfileId", "isDefault" FROM corretor_studio_teams WHERE id = $1::uuid`,
    teamId,
  );
  return rows[0] ?? null;
}

async function loadUseCase(billingCalls: Array<[string, string]>) {
  const { BackofficeDeletedTeamUseCase } = await import(
    "@/app/api/useCases/backoffice/BackofficeDeletedTeamUseCase"
  );
  const { BackofficeDeletedTeamRepository } = await import(
    "@/app/api/infra/data/repositories/backoffice/deletedTeam/BackofficeDeletedTeamRepository"
  );
  const billing = {
    syncBillingAfterUsageChange: async (masterId: string, reason: string) => {
      billingCalls.push([masterId, reason]);
    },
  };
  return new BackofficeDeletedTeamUseCase(new BackofficeDeletedTeamRepository(), billing);
}

describe("restaurar time da lixeira — banco real", () => {
  afterAll(() => cleanupLeadDeletionFixtures());

  it("excluir e restaurar o time: limpa a exclusão, põe o master de volta, não religa canais e não restaura leads", async () => {
    const { teamRepository } = await import("@/app/api/infra/data/repositories/team/TeamRepository");
    const { leadDeletionRepository } = await import(
      "@/app/api/infra/data/repositories/leadDeletion/LeadDeletionRepository"
    );
    const scenario = await makeScenario("restaura-time");
    const backofficeActor = await makeActor("bo-restaura-time", "backoffice");
    const suffix = randomUUID().slice(0, 8);
    await prisma.teamFormDomain.create({ data: { teamId: scenario.teamId, hostname: `rest-${suffix}.test` } });

    await teamRepository.deleteTeam(scenario.teamId, scenario.master.id);
    expect((await readTeam(scenario.teamId))?.deletedAt).not.toBeNull();

    const billingCalls: Array<[string, string]> = [];
    const useCase = await loadUseCase(billingCalls);
    const output = await useCase.restoreTeam({ teamId: scenario.teamId, actorProfileId: backofficeActor.id });

    expect(output.isValid).toBe(true);
    const team = await readTeam(scenario.teamId);
    expect(team?.deletedAt).toBeNull();
    expect(team?.deletedByProfileId).toBeNull();
    const masterMembership = await prisma.teamMember.findUnique({
      where: { teamId_profileId: { teamId: scenario.teamId, profileId: scenario.master.id } },
      select: { role: true },
    });
    expect(masterMembership?.role).toBe("manager");
    expect(await prisma.teamFormDomain.count({ where: { teamId: scenario.teamId } })).toBe(0);
    expect(billingCalls).toEqual([[scenario.master.id, "add_team"]]);

    const audit = await prisma.backofficeDeletionAuditLog.findFirst({
      where: { entityId: scenario.teamId, action: "restore_team" },
      select: { actorProfileId: true },
    });
    expect(audit?.actorProfileId).toBe(backofficeActor.id);

    const lead = await readRowJson("corretor_studio_leads", scenario.leadId);
    expect(dateOf(lead, "deletedAt"), "o lead continua na lixeira até ser restaurado pelo fluxo de leads").not.toBeNull();
    const restoredLead = await leadDeletionRepository.restore({
      leadId: scenario.leadId,
      teamId: scenario.teamId,
      actorProfileId: scenario.master.id,
      source: "app",
    });
    expect(restoredLead.status).toBe("restored");
    expect(dateOf(await readRowJson("corretor_studio_leads", scenario.leadId), "deletedAt")).toBeNull();
  });

  it("não deixa dois times padrão: o time restaurado perde o padrão se outro time ativo já é o padrão", async () => {
    const { teamRepository } = await import("@/app/api/infra/data/repositories/team/TeamRepository");
    const scenario = await makeScenario("restaura-padrao");
    const backofficeActor = await makeActor("bo-restaura-padrao", "backoffice");
    await prisma.team.update({ where: { id: scenario.teamId }, data: { isDefault: true } });
    await teamRepository.deleteTeam(scenario.teamId, scenario.master.id);
    const currentDefault = await makeTeam(scenario.master.id, "Padrão atual");
    await prisma.team.update({ where: { id: currentDefault }, data: { isDefault: true } });

    const useCase = await loadUseCase([]);
    const output = await useCase.restoreTeam({ teamId: scenario.teamId, actorProfileId: backofficeActor.id });

    expect(output.isValid).toBe(true);
    expect((await readTeam(scenario.teamId))?.isDefault).toBe(false);
    expect((await readTeam(currentDefault))?.isDefault).toBe(true);
  });

  it("time que não está excluído: not_deleted (404), sem nenhuma escrita", async () => {
    const scenario = await makeScenario("restaura-ativo");
    const backofficeActor = await makeActor("bo-restaura-ativo", "backoffice");

    const useCase = await loadUseCase([]);
    const output = await useCase.restoreTeam({ teamId: scenario.teamId, actorProfileId: backofficeActor.id });

    expect(output.isValid).toBe(false);
    expect((output.result as { code?: string } | null)?.code).toBe("not_deleted");
    expect((await readTeam(scenario.teamId))?.deletedAt).toBeNull();
  });

  it("master excluído: master_deleted (409) e o time continua excluído", async () => {
    const { teamRepository } = await import("@/app/api/infra/data/repositories/team/TeamRepository");
    const scenario = await makeScenario("restaura-master-excluido");
    const backofficeActor = await makeActor("bo-restaura-master", "backoffice");
    await teamRepository.deleteTeam(scenario.teamId, scenario.master.id);
    await prisma.profile.update({ where: { id: scenario.master.id }, data: { deletedAt: new Date() } });

    const useCase = await loadUseCase([]);
    const output = await useCase.restoreTeam({ teamId: scenario.teamId, actorProfileId: backofficeActor.id });

    expect(output.isValid).toBe(false);
    expect((output.result as { code?: string } | null)?.code).toBe("master_deleted");
    expect((await readTeam(scenario.teamId))?.deletedAt).not.toBeNull();
  });
});
