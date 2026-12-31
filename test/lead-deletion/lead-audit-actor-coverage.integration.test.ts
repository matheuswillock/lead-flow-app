import { randomUUID } from "crypto";
import { afterAll, describe, expect, it, mock } from "bun:test";
import {
  addMember,
  cleanupLeadDeletionFixtures,
  loadPrisma,
  makeActor,
  makeLead,
  makeTeam,
  readAuditForLead,
  type AuditRecord,
} from "./support";

/**
 * Escritas de lead fora dos repositórios de lead: troca de master da conta, saída de membro do time e
 * alerta de remarcação. Cada uma precisa registrar quem causou a mudança, ou autor nulo se foi o webhook.
 */
mock.module("server-only", () => ({}));
const prisma = await loadPrisma();

afterAll(() => cleanupLeadDeletionFixtures());

async function updatesOf(leadId: string, field: string): Promise<AuditRecord[]> {
  const rows = await readAuditForLead(leadId);
  return rows.filter((row) => row.action === "UPDATE" && row.after !== null && field in row.after);
}

function authorOf(row: AuditRecord | undefined) {
  return { actorProfileId: row?.actorProfileId, source: row?.metadata?.source };
}

describe("autor e origem — escritas de lead fora dos repositórios de lead", () => {
  it("trocar o master da conta grava o operador do backoffice, não o master antigo nem o novo", async () => {
    const { backofficeMasterTransferUseCase } = await import(
      "@/app/api/useCases/backoffice/BackofficeMasterTransferUseCase"
    );
    const operator = await makeActor("mt-operator", "backoffice");
    const master = await makeActor("mt-master");
    const candidate = await makeActor("mt-candidate");
    await prisma.profile.update({ where: { id: master.id }, data: { isMaster: true } });
    const teamId = await makeTeam(master.id, "Troca de master");
    await addMember(teamId, candidate.id, "operator", []);
    const leadId = await makeLead(teamId, master.id, "Lead da conta");

    const output = await backofficeMasterTransferUseCase.execute({
      masterId: master.id,
      newMasterId: candidate.id,
      confirmEmail: candidate.email,
      actor: { profileId: operator.id, backofficeEmail: operator.email },
    });

    expect(output.errorMessages).toEqual([]);
    const updates = await updatesOf(leadId, "managerId");
    expect(updates).toHaveLength(1);
    expect(authorOf(updates[0])).toEqual({ actorProfileId: operator.id, source: "backoffice" });
  });

  it("remover membro do time grava quem removeu na liberação dos leads", async () => {
    const { MemberRemovalFollowUpService } = await import(
      "@/app/api/services/memberRemoval/MemberRemovalFollowUpService"
    );
    const master = await makeActor("mr-master");
    const removed = await makeActor("mr-removed", "operator");
    const teamId = await makeTeam(master.id, "Saída de membro");
    const leadId = await makeLead(teamId, master.id, "Lead do removido");
    await prisma.lead.update({ where: { id: leadId }, data: { assignedTo: removed.id, closerId: removed.id } });
    const before = new Set((await readAuditForLead(leadId)).map((row) => row.id));

    const result = await new MemberRemovalFollowUpService(undefined, () => {}).handle({
      teamId,
      removedProfileId: removed.id,
      audit: { actorProfileId: master.id, source: "app" },
    });

    expect(result.releasedLeads).toBe(1);
    const releases = (await readAuditForLead(leadId)).filter((row) => !before.has(row.id));
    expect(releases).toHaveLength(2);
    for (const row of releases) {
      expect(authorOf(row)).toEqual({ actorProfileId: master.id, source: "app" });
    }
  });

  it("alerta de remarcação do webhook grava origem webhook sem inventar autor", async () => {
    const { leadRescheduleAlertRepository } = await import(
      "@/app/api/infra/data/repositories/leadRescheduleAlert/LeadRescheduleAlertRepository"
    );
    const master = await makeActor("ra-master");
    const teamId = await makeTeam(master.id, "Alerta de remarcação");
    const leadId = await makeLead(teamId, master.id, "Lead sem horário");

    await leadRescheduleAlertRepository.open(
      { teamId, leadId, reasonCode: "schedule_conflict", suggestedSlots: [], sourceEventId: randomUUID() },
      { actorProfileId: null, source: "webhook" },
    );

    const updates = await updatesOf(leadId, "needsReschedule");
    expect(updates).toHaveLength(1);
    expect(authorOf(updates[0])).toEqual({ actorProfileId: null, source: "webhook" });
  });
});
