import { afterAll, describe, expect, it, mock } from "bun:test";
import { cleanupLeadDeletionFixtures, loadPrisma, makeScenario } from "./support";

/**
 * Time grande: cada lead excluído grava uma linha de auditoria pelo trigger. A transação precisa de
 * timeout de 30 s e maxWait de 10 s (o padrão do Prisma é 5 s).
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
mock.module("server-only", () => ({}));
const prisma = await loadPrisma();
const LEAD_COUNT = 1000;

describe("tempo de transação na exclusão de time grande", () => {
  afterAll(() => cleanupLeadDeletionFixtures());

  it("exclusão de time com 1.000 leads termina dentro de 30 s e manda todos para a lixeira", async () => {
    const { teamRepository } = await import("@/app/api/infra/data/repositories/team/TeamRepository");
    const scenario = await makeScenario("tempo-mil");
    const batch = `${Date.now()}`;

    await prisma.$executeRawUnsafe(
      `INSERT INTO corretor_studio_leads (id, "leadCode", "managerId", "teamId", name, status, "createdAt", "updatedAt")
       SELECT gen_random_uuid(), 'LTM' || $3 || '-' || g, $1::uuid, $2::uuid, 'Lead em lote ' || g,
              'new_opportunity', now(), now()
       FROM generate_series(1, $4::int) AS g`,
      scenario.manager.id,
      scenario.teamId,
      batch,
      LEAD_COUNT,
    );

    const started = performance.now();
    await teamRepository.deleteTeam(scenario.teamId, scenario.master.id);
    const elapsedMs = performance.now() - started;
    console.info(`[team-deletion-timing] ${LEAD_COUNT + 1} leads excluídos em ${elapsedMs.toFixed(0)} ms`);

    expect(elapsedMs).toBeLessThan(30_000);
    const trashed = await prisma.$queryRawUnsafe<Array<{ n: number }>>(
      `SELECT count(*)::int AS n FROM corretor_studio_leads WHERE "teamId" = $1::uuid AND "deletedAt" IS NOT NULL`,
      scenario.teamId,
    );
    expect(trashed[0]?.n).toBe(LEAD_COUNT + 1);
  }, 120_000);

  it("a transação de exclusão de time aguenta mais de 5 s (timeout padrão do Prisma): linha do time presa por 6 s e a exclusão conclui", async () => {
    const { teamRepository } = await import("@/app/api/infra/data/repositories/team/TeamRepository");
    const scenario = await makeScenario("tempo-trava");

    // Outra transação segura a linha do time por 6 s. A exclusão espera nessa linha: com o timeout
    // padrão de 5 s ela seria abortada; com 30 s conclui quando a trava é solta.
    let releaseHolder!: () => void;
    const holderLocked = new Promise<void>((resolve) => {
      releaseHolder = resolve;
    });
    let lockReady!: () => void;
    const lockAcquired = new Promise<void>((resolve) => {
      lockReady = resolve;
    });
    const holder = prisma.$transaction(
      async (tx) => {
        await tx.$queryRawUnsafe(`SELECT id FROM corretor_studio_teams WHERE id = $1::uuid FOR UPDATE`, scenario.teamId);
        lockReady();
        await Promise.race([holderLocked, new Promise((resolve) => setTimeout(resolve, 6_000))]);
      },
      { timeout: 30_000 },
    );

    await lockAcquired;
    const deletion = teamRepository.deleteTeam(scenario.teamId, scenario.master.id).then(
      () => null,
      (error: unknown) => error,
    );
    setTimeout(() => releaseHolder(), 6_000);
    await holder;

    expect(await deletion, "a exclusão foi abortada pelo timeout").toBeNull();
    const row = await prisma.$queryRawUnsafe<Array<{ deletedAt: Date | null }>>(
      `SELECT "deletedAt" FROM corretor_studio_teams WHERE id = $1::uuid`,
      scenario.teamId,
    );
    expect(row[0]?.deletedAt).not.toBeNull();
  }, 60_000);
});
