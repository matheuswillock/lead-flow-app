import { randomUUID } from "crypto";
import { afterAll, describe, expect, it } from "bun:test";
import {
  captureError,
  cleanupLeadDeletionFixtures,
  dateOf,
  daysBetween,
  inAuditContext,
  loadPrisma,
  makeActor,
  makeTeam,
  readAuditForLead,
  readRowJson,
  scalarInt,
  seedAuditRow,
  trackLeadForCleanup,
} from "./support";

/**
 * Trilha de auditoria por trigger em corretor_studio_audit_logs (entityType LEAD, entityId = id do lead).
 * before/after só com os campos alterados; autor vindo do contexto (GUCs locais à transação); sem
 * contexto, actorSource "unknown"; updatedAt sozinho não gera linha; a tabela é imutável; falha no log
 * desfaz a alteração.
 *
 * RED: hoje não existe trigger de auditoria para leads, então nenhuma linha é gravada.
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
const prisma = await loadPrisma();

afterAll(() => cleanupLeadDeletionFixtures());

async function createLeadWithContext(actorId: string, teamId: string, name: string): Promise<string> {
  const leadId = await inAuditContext(
    { actorProfileId: actorId, source: "app", requestId: "req-audit" },
    async (tx) => {
      const lead = await tx.lead.create({
        data: { leadCode: `AU${randomUUID().replace(/-/g, "").slice(0, 12)}`, managerId: actorId, teamId, name, status: "new_opportunity" },
        select: { id: true },
      });
      return lead.id;
    },
  );
  trackLeadForCleanup(leadId);
  return leadId;
}

describe("trilha de auditoria — corretor_studio_audit_logs", () => {
  it("insert de lead gera CREATE com after completo e autor vindo do contexto", async () => {
    const actor = await makeActor("aud-insert");
    const teamId = await makeTeam(actor.id, "Aud insert");

    const leadId = await createLeadWithContext(actor.id, teamId, "Lead Auditado");

    const created = (await readAuditForLead(leadId)).filter((row) => row.event === "CREATE");
    expect(created).toHaveLength(1);
    expect(created[0]?.actorProfileId).toBe(actor.id);
    expect(created[0]?.metadata?.actorSource).toBe("context");
    expect(created[0]?.metadata?.source).toBe("app");
    expect(created[0]?.metadata?.requestId).toBe("req-audit");
    expect(created[0]?.after?.name).toBe("Lead Auditado");
  });

  it("update grava before e after só com os campos alterados", async () => {
    const actor = await makeActor("aud-update");
    const teamId = await makeTeam(actor.id, "Aud update");
    const leadId = await createLeadWithContext(actor.id, teamId, "Lead Auditado");

    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.lead.update({ where: { id: leadId }, data: { name: "Lead Renomeado" } }),
    );

    const updates = (await readAuditForLead(leadId)).filter((row) => row.event === "UPDATE");
    expect(updates).toHaveLength(1);
    expect(updates[0]?.before).toEqual({ name: "Lead Auditado" });
    expect(updates[0]?.after).toEqual({ name: "Lead Renomeado" });
    expect(updates[0]?.actorProfileId).toBe(actor.id);
  });

  it("mudança de status gera UPDATE com before/after só do status", async () => {
    const actor = await makeActor("aud-status");
    const teamId = await makeTeam(actor.id, "Aud status");
    const leadId = await createLeadWithContext(actor.id, teamId, "Lead status");

    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.lead.update({ where: { id: leadId }, data: { status: "scheduled" } }),
    );

    const statusChanges = (await readAuditForLead(leadId)).filter(
      (row) => row.event === "UPDATE" && row.after !== null && "status" in row.after,
    );
    expect(statusChanges).toHaveLength(1);
    expect(statusChanges[0]?.before).toEqual({ status: "new_opportunity" });
    expect(statusChanges[0]?.after).toEqual({ status: "scheduled" });
    expect(statusChanges[0]?.actorProfileId).toBe(actor.id);
  });

  it("agendamento gera linha de auditoria do lead, com o autor do contexto", async () => {
    const actor = await makeActor("aud-agenda");
    const teamId = await makeTeam(actor.id, "Aud agenda");
    const leadId = await createLeadWithContext(actor.id, teamId, "Lead agenda");

    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.leadsSchedule.create({ data: { leadId, date: new Date(Date.now() + 86_400_000) } }),
    );

    const rows = (await readAuditForLead(leadId)).filter(
      (row) => row.metadata?.table === "corretor_studio_leads_schedule",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.actorProfileId).toBe(actor.id);
    expect(rows[0]?.metadata?.actorSource).toBe("context");
  });

  it("tag gera linha de auditoria do lead, com o autor do contexto", async () => {
    const actor = await makeActor("aud-tag");
    const teamId = await makeTeam(actor.id, "Aud tag");
    const leadId = await createLeadWithContext(actor.id, teamId, "Lead tag");
    const tag = await prisma.leadTag.create({ data: { teamId, name: "Quente", color: "#ff0000" }, select: { id: true } });

    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.leadTagAssignment.create({ data: { leadId, tagId: tag.id } }),
    );

    const rows = (await readAuditForLead(leadId)).filter(
      (row) => row.metadata?.table === "corretor_studio_lead_tag_assignments",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.actorProfileId).toBe(actor.id);
  });

  it("transferência gera linha de auditoria do lead, com o autor do contexto", async () => {
    const actor = await makeActor("aud-transfer");
    const teamId = await makeTeam(actor.id, "Aud origem");
    const otherTeamId = await makeTeam(actor.id, "Aud destino");
    const leadId = await createLeadWithContext(actor.id, teamId, "Lead transferido");

    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.leadTransfer.create({
        data: {
          leadId,
          fromTeamId: teamId,
          toTeamId: otherTeamId,
          transferredByProfileId: actor.id,
          fromManagerId: actor.id,
          toManagerId: actor.id,
        },
      }),
    );

    const rows = (await readAuditForLead(leadId)).filter(
      (row) => row.metadata?.table === "corretor_studio_lead_transfers",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.actorProfileId).toBe(actor.id);
  });

  it("exclusão (deletedAt) gera SOFT_DELETE com action DELETE e before/after dos campos da exclusão", async () => {
    const actor = await makeActor("aud-softdel");
    const teamId = await makeTeam(actor.id, "Aud softdel");
    const leadId = await createLeadWithContext(actor.id, teamId, "Lead excluído");

    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.$executeRawUnsafe(
        `UPDATE corretor_studio_leads SET "deletedAt" = now(), "purgeAfter" = now() + interval '30 days' WHERE id = $1::uuid`,
        leadId,
      ),
    );

    const removed = (await readAuditForLead(leadId)).filter((row) => row.event === "SOFT_DELETE");
    expect(removed).toHaveLength(1);
    expect(removed[0]?.action).toBe("DELETE");
    expect(removed[0]?.actorProfileId).toBe(actor.id);
    expect(removed[0]?.before).toHaveProperty("deletedAt", null);
    expect(removed[0]?.after).toHaveProperty("deletedAt");
    expect(removed[0]?.after?.deletedAt).not.toBeNull();
  });

  it("restauração (deletedAt volta a nulo) gera RESTORE com action UPDATE", async () => {
    const actor = await makeActor("aud-restore");
    const teamId = await makeTeam(actor.id, "Aud restore");
    const leadId = await createLeadWithContext(actor.id, teamId, "Lead restaurado");
    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.$executeRawUnsafe(
        `UPDATE corretor_studio_leads SET "deletedAt" = now(), "purgeAfter" = now() + interval '30 days' WHERE id = $1::uuid`,
        leadId,
      ),
    );

    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.$executeRawUnsafe(
        `UPDATE corretor_studio_leads SET "deletedAt" = NULL, "purgeAfter" = NULL WHERE id = $1::uuid`,
        leadId,
      ),
    );

    const restored = (await readAuditForLead(leadId)).filter((row) => row.event === "RESTORE");
    expect(restored).toHaveLength(1);
    expect(restored[0]?.action).toBe("UPDATE");
    expect(restored[0]?.actorProfileId).toBe(actor.id);
  });

  it("sem contexto, insert e update ficam com actorSource 'unknown' e sem autor", async () => {
    const actor = await makeActor("aud-semctx");
    const teamId = await makeTeam(actor.id, "Aud sem contexto");
    const lead = await prisma.lead.create({
      data: { leadCode: `NC${randomUUID().replace(/-/g, "").slice(0, 12)}`, managerId: actor.id, teamId, name: "Lead sem contexto", status: "new_opportunity" },
      select: { id: true },
    });
    trackLeadForCleanup(lead.id);
    await prisma.lead.update({ where: { id: lead.id }, data: { name: "Lead sem contexto 2" } });

    const rows = await readAuditForLead(lead.id);
    const created = rows.filter((row) => row.event === "CREATE");
    const updated = rows.filter((row) => row.event === "UPDATE");
    expect(created).toHaveLength(1);
    expect(created[0]?.metadata?.actorSource).toBe("unknown");
    expect(created[0]?.actorProfileId).toBeNull();
    expect(updated).toHaveLength(1);
    expect(updated[0]?.metadata?.actorSource).toBe("unknown");
    expect(updated[0]?.actorProfileId).toBeNull();
  });

  it("update só de updatedAt não gera linha; uma mudança real na sequência gera exatamente uma", async () => {
    const actor = await makeActor("aud-updatedat");
    const teamId = await makeTeam(actor.id, "Aud updatedAt");
    const leadId = await createLeadWithContext(actor.id, teamId, "Lead updatedAt");
    const before = (await readAuditForLead(leadId)).length;

    await prisma.$executeRawUnsafe(
      `UPDATE corretor_studio_leads SET "updatedAt" = now() + interval '1 second' WHERE id = $1::uuid`,
      leadId,
    );
    expect((await readAuditForLead(leadId)).length).toBe(before);

    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.lead.update({ where: { id: leadId }, data: { name: "Lead updatedAt 2" } }),
    );
    expect((await readAuditForLead(leadId)).length).toBe(before + 1);
  });

  it("UPDATE e DELETE na auditoria falham com AUDIT_LOG_IMMUTABLE e a linha permanece", async () => {
    const auditRowId = await seedAuditRow(randomUUID());

    const updateError = await captureError(() =>
      prisma.$executeRawUnsafe(
        `UPDATE corretor_studio_audit_logs SET metadata = '{"event":"ADULTERADO"}'::jsonb WHERE id = $1::uuid`,
        auditRowId,
      ),
    );
    const deleteError = await captureError(() =>
      prisma.$executeRawUnsafe("DELETE FROM corretor_studio_audit_logs WHERE id = $1::uuid", auditRowId),
    );

    expect(updateError, "UPDATE na auditoria deveria ser bloqueado").not.toBeNull();
    expect(updateError?.message ?? "").toContain("AUDIT_LOG_IMMUTABLE");
    expect(deleteError, "DELETE na auditoria deveria ser bloqueado").not.toBeNull();
    expect(deleteError?.message ?? "").toContain("AUDIT_LOG_IMMUTABLE");
    expect(
      await scalarInt(
        `SELECT count(*)::int AS n FROM corretor_studio_audit_logs WHERE id = $1::uuid AND metadata->>'event' = 'SEED'`,
        auditRowId,
      ),
    ).toBe(1);
  });

  it("falha ao gravar o log desfaz a alteração do lead (mesma transação)", async () => {
    const actor = await makeActor("aud-rollback");
    const teamId = await makeTeam(actor.id, "Aud rollback");
    const leadId = await createLeadWithContext(actor.id, teamId, "Lead original");

    // Metadado de auditoria inválido: o trigger não consegue gravar o log, e a alteração tem de cair junto.
    const error = await captureError(() =>
      prisma.$transaction(async (tx) => {
        await tx.$queryRawUnsafe("SELECT set_config('app.actor_profile_id', $1, true)", actor.id);
        await tx.$queryRawUnsafe("SELECT set_config('app.audit_metadata', $1, true)", "{json-invalido");
        await tx.lead.update({ where: { id: leadId }, data: { name: "Nome que não pode persistir" } });
      }),
    );

    expect(error, "com o log quebrado, a alteração deveria falhar junto").not.toBeNull();
    const row = await readRowJson("corretor_studio_leads", leadId);
    expect(row?.name).toBe("Lead original");
  });

  it("deletedAt sem purgeAfter: o trigger grava purgeAfter = deletedAt + 30 dias", async () => {
    const actor = await makeActor("aud-purgeafter");
    const teamId = await makeTeam(actor.id, "Aud purgeAfter");
    const leadId = await createLeadWithContext(actor.id, teamId, "Lead sem purgeAfter");

    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.$executeRawUnsafe(`UPDATE corretor_studio_leads SET "deletedAt" = now() WHERE id = $1::uuid`, leadId),
    );

    const row = await readRowJson("corretor_studio_leads", leadId);
    const deletedAt = dateOf(row, "deletedAt");
    const purgeAfter = dateOf(row, "purgeAfter");
    expect(deletedAt).not.toBeNull();
    expect(purgeAfter, "o trigger deveria preencher purgeAfter").not.toBeNull();
    const days = daysBetween(deletedAt!, purgeAfter!);
    expect(days).toBeGreaterThan(29);
    expect(days).toBeLessThan(31);
  });

  it("restaurar zera purgeAfter e deletedByProfileId", async () => {
    const actor = await makeActor("aud-restore-zera");
    const teamId = await makeTeam(actor.id, "Aud restore zera");
    const leadId = await createLeadWithContext(actor.id, teamId, "Lead restaurado zerado");

    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.$executeRawUnsafe(
        `UPDATE corretor_studio_leads SET "deletedAt" = now(), "purgeAfter" = now() + interval '30 days', "deletedByProfileId" = $2::uuid WHERE id = $1::uuid`,
        leadId,
        actor.id,
      ),
    );
    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.$executeRawUnsafe(`UPDATE corretor_studio_leads SET "deletedAt" = NULL WHERE id = $1::uuid`, leadId),
    );

    const row = await readRowJson("corretor_studio_leads", leadId);
    expect(dateOf(row, "deletedAt")).toBeNull();
    expect(row?.purgeAfter ?? null, "restaurar deve zerar purgeAfter").toBeNull();
    expect(row?.deletedByProfileId ?? null, "restaurar deve zerar deletedByProfileId").toBeNull();
  });
});
