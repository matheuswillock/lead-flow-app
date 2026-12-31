import { afterAll, describe, expect, it } from "bun:test";
import {
  captureError,
  cleanupLeadDeletionFixtures,
  dateOf,
  inAuditContext,
  loadPrisma,
  makeActor,
  makeBackofficeLead,
  makeLead,
  makeTeam,
  readAuditForLead,
  readRowJson,
} from "./support";

/**
 * Guard de hard delete: o trigger BEFORE DELETE em corretor_studio_leads e backoffice_leads bloqueia
 * qualquer DELETE (direto, ou em cascata pelo time / pelo perfil master), salvo com
 * app.allow_lead_hard_delete='on' ou durante a purga oficial.
 *
 * RED: hoje não existe trigger, então o DELETE passa e a linha some.
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
const prisma = await loadPrisma();
const BLOCKED = "LEAD_HARD_DELETE_BLOCKED";

/** DELETE com o guard explicitamente desligado. Devolve o erro para o teste afirmar o conteúdo. */
async function deleteWithGuardOff(sql: string, id: string): Promise<Error | null> {
  return captureError(() =>
    prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe("SELECT set_config('app.allow_lead_hard_delete', 'off', true)");
      await tx.$executeRawUnsafe(sql, id);
    }),
  );
}

describe("guard de hard delete — trigger BEFORE DELETE", () => {
  afterAll(() => cleanupLeadDeletionFixtures());

  it("DELETE direto em corretor_studio_leads falha com LEAD_HARD_DELETE_BLOCKED e a linha continua", async () => {
    const actor = await makeActor("guard-direto");
    const teamId = await makeTeam(actor.id, "Guard direto");
    const leadId = await makeLead(teamId, actor.id);

    const error = await deleteWithGuardOff("DELETE FROM corretor_studio_leads WHERE id = $1::uuid", leadId);

    expect(error, "o DELETE direto deveria ser bloqueado pelo trigger").not.toBeNull();
    expect(error?.message ?? "").toContain(BLOCKED);
    expect(await readRowJson("corretor_studio_leads", leadId)).not.toBeNull();
  });

  it("apagar o time (cascata) é bloqueado e o lead continua", async () => {
    const actor = await makeActor("guard-time");
    const teamId = await makeTeam(actor.id, "Guard cascata time");
    const leadId = await makeLead(teamId, actor.id);

    const error = await deleteWithGuardOff("DELETE FROM corretor_studio_teams WHERE id = $1::uuid", teamId);

    expect(error, "apagar o time não pode levar o lead junto").not.toBeNull();
    expect(error?.message ?? "").toContain(BLOCKED);
    expect(await readRowJson("corretor_studio_leads", leadId)).not.toBeNull();
  });

  it("apagar o perfil master (cascata até time e leads) é bloqueado e o lead continua", async () => {
    const master = await makeActor("guard-master");
    const teamId = await makeTeam(master.id, "Guard cascata master");
    const leadId = await makeLead(teamId, master.id);

    const error = await deleteWithGuardOff("DELETE FROM corretor_studio_profiles WHERE id = $1::uuid", master.id);

    expect(error, "apagar o perfil master não pode levar o lead junto").not.toBeNull();
    expect(error?.message ?? "").toContain(BLOCKED);
    expect(await readRowJson("corretor_studio_leads", leadId)).not.toBeNull();
  });

  it("DELETE direto em backoffice_leads falha com LEAD_HARD_DELETE_BLOCKED e a linha continua", async () => {
    const backofficeLeadId = await makeBackofficeLead("Lead backoffice guard");

    const error = await deleteWithGuardOff("DELETE FROM backoffice_leads WHERE id = $1::uuid", backofficeLeadId);

    expect(error, "o DELETE em backoffice_leads deveria ser bloqueado").not.toBeNull();
    expect(error?.message ?? "").toContain(BLOCKED);
    expect(await readRowJson("backoffice_leads", backofficeLeadId)).not.toBeNull();
  });

  it("controle: com app.allow_lead_hard_delete='on' o DELETE passa, então a barreira é o GUC e nada mais", async () => {
    const actor = await makeActor("guard-controle");
    const teamId = await makeTeam(actor.id, "Guard controle");
    const leadId = await makeLead(teamId, actor.id);

    await prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe("SELECT set_config('app.allow_lead_hard_delete', 'on', true)");
      await tx.$executeRawUnsafe("DELETE FROM corretor_studio_leads WHERE id = $1::uuid", leadId);
    });

    expect(await readRowJson("corretor_studio_leads", leadId)).toBeNull();
  });

  it("purga oficial: lead na lixeira, purge_deleted_lead(manual) remove a linha e grava PURGE", async () => {
    const actor = await makeActor("guard-purga");
    const teamId = await makeTeam(actor.id, "Guard purga");
    const leadId = await makeLead(teamId, actor.id);
    await inAuditContext({ actorProfileId: actor.id, source: "app" }, (tx) =>
      tx.$executeRawUnsafe(
        `UPDATE corretor_studio_leads SET "deletedAt" = now(), "purgeAfter" = now() WHERE id = $1::uuid`,
        leadId,
      ),
    );

    let purged: boolean | undefined;
    const error = await captureError(async () => {
      const rows = await prisma.$transaction(async (tx) => {
        await tx.$queryRawUnsafe("SELECT set_config('app.actor_profile_id', $1, true)", actor.id);
        return tx.$queryRawUnsafe<Array<{ ok: boolean }>>(
          `SELECT public.purge_deleted_lead('corretor_studio_leads', $1::uuid, $2::uuid, 'manual') AS ok`,
          leadId,
          actor.id,
        );
      });
      purged = rows[0]?.ok;
    });

    expect(error, "a função public.purge_deleted_lead deveria existir e rodar").toBeNull();
    expect(purged).toBe(true);
    expect(await readRowJson("corretor_studio_leads", leadId)).toBeNull();
    const events = (await readAuditForLead(leadId)).map((row) => row.event);
    expect(events).toContain("PURGE");
  });

  describe("purge_deleted_lead recusa quando não deve purgar", () => {
    /** Chama a função de purga e devolve o retorno (ou o erro, para o teste afirmar). */
    async function callPurge(
      leadId: string,
      reason: "expired" | "manual",
      actorId: string | null,
    ): Promise<{ error: Error | null; ok: boolean | undefined }> {
      let ok: boolean | undefined;
      const error = await captureError(async () => {
        const rows = await prisma.$queryRawUnsafe<Array<{ ok: boolean }>>(
          `SELECT public.purge_deleted_lead('corretor_studio_leads', $1::uuid, $2::uuid, $3) AS ok`,
          leadId,
          actorId,
          reason,
        );
        ok = rows[0]?.ok;
      });
      return { error, ok };
    }

    /** Lixeira com purgeAfter controlado: `purgeAfterSql` é um literal fixo do teste, nunca entrada externa. */
    async function softDeleteLead(leadId: string, actorId: string, purgeAfterSql: "now()" | "now() + interval '5 days'") {
      await inAuditContext({ actorProfileId: actorId, source: "app" }, (tx) =>
        tx.$executeRawUnsafe(
          `UPDATE corretor_studio_leads SET "deletedAt" = now(), "purgeAfter" = ${purgeAfterSql} WHERE id = $1::uuid`,
          leadId,
        ),
      );
    }

    it("lead ativo: devolve false e a linha continua intacta e ativa", async () => {
      const actor = await makeActor("purga-ativo");
      const teamId = await makeTeam(actor.id, "Purga ativo");
      const leadId = await makeLead(teamId, actor.id);

      const { error, ok } = await callPurge(leadId, "manual", actor.id);

      expect(error, "purge_deleted_lead deveria existir e responder").toBeNull();
      expect(ok).toBe(false);
      const row = await readRowJson("corretor_studio_leads", leadId);
      expect(row, "lead ativo não pode ser purgado").not.toBeNull();
      expect(dateOf(row, "deletedAt")).toBeNull();
    });

    it("expired antes do prazo: devolve false e a linha continua na lixeira", async () => {
      const actor = await makeActor("purga-prazo");
      const teamId = await makeTeam(actor.id, "Purga prazo");
      const leadId = await makeLead(teamId, actor.id);
      await softDeleteLead(leadId, actor.id, "now() + interval '5 days'");

      const { error, ok } = await callPurge(leadId, "expired", null);

      expect(error).toBeNull();
      expect(ok).toBe(false);
      expect(await readRowJson("corretor_studio_leads", leadId), "purga antes do prazo apagou o lead").not.toBeNull();
    });

    it("manual sem autor: devolve false e a linha continua na lixeira", async () => {
      const actor = await makeActor("purga-sem-autor");
      const teamId = await makeTeam(actor.id, "Purga sem autor");
      const leadId = await makeLead(teamId, actor.id);
      await softDeleteLead(leadId, actor.id, "now()");

      const { error, ok } = await callPurge(leadId, "manual", null);

      expect(error).toBeNull();
      expect(ok).toBe(false);
      expect(await readRowJson("corretor_studio_leads", leadId), "purga manual sem autor apagou o lead").not.toBeNull();
    });
  });
});
