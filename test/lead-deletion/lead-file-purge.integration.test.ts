import { describe, expect, it, spyOn } from "bun:test";
import { randomUUID } from "node:crypto";
import { STORAGE_BUCKETS } from "@/lib/supabase/storage";
import {
  createLead,
  createScenario,
  loadLeadDeletionRepository,
  loadPrisma,
  T,
  type Scenario,
  type ScenarioLead,
} from "./burst-support";

// Fila de arquivos da purga: Postgres real e Storage falso (sem mock de banco).
// Os módulos novos são importados dentro dos testes: sem eles, o arquivo falha em vermelho.

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;
const BUCKET = STORAGE_BUCKETS.LEAD_ATTACHMENTS;

class FakeLeadFileStorage {
  readonly objects = new Set<string>();
  readonly removeCalls: string[] = [];
  failNext = 0;
  failAlways = false;
  /** Mensagem do erro lançado pelo Storage (pode trazer o caminho, como o provedor real faz). */
  failMessage: string | null = null;

  async remove(bucket: string, paths: string[]): Promise<void> {
    for (const path of paths) this.removeCalls.push(`${bucket}/${path}`);
    if (this.failMessage !== null) throw new Error(this.failMessage);
    if (this.failAlways || this.failNext > 0) {
      if (this.failNext > 0) this.failNext -= 1;
      throw new Error("Storage indisponível");
    }
    // Arquivo inexistente é apagado sem erro: conta como sucesso.
    for (const path of paths) this.objects.delete(`${bucket}/${path}`);
  }

  put(path: string): void {
    this.objects.add(`${BUCKET}/${path}`);
  }

  has(path: string): boolean {
    return this.objects.has(`${BUCKET}/${path}`);
  }

  callsFor(path: string): number {
    return this.removeCalls.filter((call) => call === `${BUCKET}/${path}`).length;
  }
}

type QueueRow = { bucket: string; path: string; attempts: number; lastError: string | null; nextAttemptAt: Date };

async function queueOf(leadId: string): Promise<QueueRow[]> {
  const prisma = await loadPrisma();
  return prisma.$queryRaw<QueueRow[]>`
    SELECT bucket, path, attempts, "lastError", "nextAttemptAt"
      FROM corretor_studio_lead_file_purges
     WHERE "leadId" = ${leadId}::uuid
     ORDER BY path`;
}

async function queueHasPath(path: string): Promise<boolean> {
  const prisma = await loadPrisma();
  const rows = await prisma.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM corretor_studio_lead_file_purges WHERE path = ${path}`;
  return (rows[0]?.n ?? 0) > 0;
}

async function attach(scenario: Scenario, leadId: string, storagePath: string): Promise<void> {
  const prisma = await loadPrisma();
  await prisma.leadAttachment.create({
    data: {
      leadId,
      fileName: "contrato.pdf",
      fileUrl: "https://example.test/arquivo",
      storagePath,
      fileType: "application/pdf",
      fileSize: 10,
      uploadedBy: scenario.manager.id,
    },
  });
}

async function softDelete(scenario: Scenario, lead: ScenarioLead, now = T): Promise<void> {
  const repo = await loadLeadDeletionRepository();
  const result = await repo.softDelete({
    leadId: lead.id,
    teamId: scenario.teamId,
    actorProfileId: scenario.manager.id,
    source: "app",
    now,
  });
  if (result.status !== "deleted") throw new Error(`softDelete recusado: ${result.status}`);
}

async function purgeNow(scenario: Scenario, lead: ScenarioLead, confirmLeadCode = lead.leadCode) {
  const repo = await loadLeadDeletionRepository();
  return repo.purgeNow({
    leadId: lead.id,
    teamId: scenario.teamId,
    actorProfileId: scenario.manager.id,
    confirmLeadCode,
    now: T,
  });
}

async function loadService(storage: FakeLeadFileStorage, clock: () => Date) {
  const serviceModule = await import("@/app/api/services/leads/LeadFilePurgeService");
  const repoModule = await import("@/app/api/infra/data/repositories/leadFilePurge/LeadFilePurgeRepository");
  return new serviceModule.LeadFilePurgeService(repoModule.leadFilePurgeRepository, storage, clock);
}

function storagePathOf(leadId: string, name: string): string {
  return `${leadId}/${randomUUID()}-${name}`;
}

describe("fila de arquivos da purga: enfileiramento na mesma transação", () => {
  it("purgeNow enfileira o arquivo do lead; removePending apaga do Storage e esvazia a fila", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const path = storagePathOf(lead.id, "proposta.pdf");
    await attach(scenario, lead.id, path);
    await softDelete(scenario, lead);

    const purged = await purgeNow(scenario, lead);
    expect(purged.status).toBe("purged");

    const queued = await queueOf(lead.id);
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ bucket: BUCKET, path, attempts: 0, lastError: null });

    const storage = new FakeLeadFileStorage();
    storage.put(path);
    const service = await loadService(storage, () => T);
    const result = await service.removePending({ leadId: lead.id });

    expect(result).toEqual({ removed: 1, failed: 0 });
    expect(storage.has(path)).toBe(false);
    expect(await queueOf(lead.id)).toHaveLength(0);
  });

  it("purga recusada (código errado) não enfileira nada", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    await attach(scenario, lead.id, storagePathOf(lead.id, "recusa.pdf"));
    await softDelete(scenario, lead);

    const purged = await purgeNow(scenario, lead, "CODIGO-ERRADO");

    expect(purged.status).toBe("code_mismatch");
    expect(await queueOf(lead.id)).toHaveLength(0);
  });

  it("purgeExpired antes do prazo não enfileira nada; no prazo enfileira o arquivo", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const path = storagePathOf(lead.id, "vencido.pdf");
    await attach(scenario, lead.id, path);
    // Exclusão no passado: a função de purga compara purgeAfter com o now() real do banco.
    const deletedAt = new Date(T.getTime() - 40 * DAY_MS);
    await softDelete(scenario, lead, deletedAt);
    const purgeAfter = new Date(deletedAt.getTime() + 30 * DAY_MS);
    const repo = await loadLeadDeletionRepository();

    const early = await repo.purgeExpired({ now: new Date(purgeAfter.getTime() - DAY_MS), limit: 100 });
    expect(early.purged.map((item) => item.id)).not.toContain(lead.id);
    expect(await queueOf(lead.id)).toHaveLength(0);

    const due = await repo.purgeExpired({ now: T, limit: 100 });
    expect(due.purged.map((item) => item.id)).toContain(lead.id);
    expect(await queueOf(lead.id)).toHaveLength(1);
  });
});

describe("arquivo compartilhado (mesclagem ou cópia)", () => {
  it("arquivo usado por outro lead não entra na fila; entra quando o último lead que o usa é purgado", async () => {
    const scenario = await createScenario();
    const leadA = await createLead(scenario);
    const leadB = await createLead(scenario);
    const shared = storagePathOf(leadA.id, "compartilhado.pdf");
    await attach(scenario, leadA.id, shared);
    await attach(scenario, leadB.id, shared);

    await softDelete(scenario, leadA);
    expect((await purgeNow(scenario, leadA)).status).toBe("purged");
    expect(await queueHasPath(shared)).toBe(false);

    await softDelete(scenario, leadB);
    expect((await purgeNow(scenario, leadB)).status).toBe("purged");
    expect(await queueHasPath(shared)).toBe(true);
    expect((await queueOf(leadB.id)).map((row) => row.path)).toEqual([shared]);
  });
});

describe("removePending: Storage, nova tentativa e reexecução", () => {
  it("falha do Storage mantém o arquivo na fila com tentativa; a nova tentativa o apaga", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const path = storagePathOf(lead.id, "falha.pdf");
    await attach(scenario, lead.id, path);
    await softDelete(scenario, lead);
    await purgeNow(scenario, lead);

    const storage = new FakeLeadFileStorage();
    storage.put(path);
    storage.failNext = 1;
    let clock = T;
    const service = await loadService(storage, () => clock);

    expect(await service.removePending({ leadId: lead.id })).toEqual({ removed: 0, failed: 1 });
    const afterFailure = await queueOf(lead.id);
    expect(afterFailure).toHaveLength(1);
    expect(afterFailure[0].attempts).toBe(1);
    expect(afterFailure[0].lastError).not.toBeNull();
    expect(afterFailure[0].nextAttemptAt.getTime()).toBeGreaterThan(clock.getTime());
    expect(storage.has(path)).toBe(true);

    clock = new Date(T.getTime() + 2 * HOUR_MS);
    expect(await service.removePending({ leadId: lead.id })).toEqual({ removed: 1, failed: 0 });
    expect(storage.has(path)).toBe(false);
    expect(await queueOf(lead.id)).toHaveLength(0);
  });

  it("após 10 tentativas o arquivo continua na fila, com intervalo de 24 h e erro registrado", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const path = storagePathOf(lead.id, "persistente.pdf");
    await attach(scenario, lead.id, path);
    await softDelete(scenario, lead);
    await purgeNow(scenario, lead);

    const storage = new FakeLeadFileStorage();
    storage.put(path);
    storage.failAlways = true;
    let clock = T;
    const service = await loadService(storage, () => clock);

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      expect(await service.removePending({ leadId: lead.id })).toEqual({ removed: 0, failed: 1 });
      clock = new Date(clock.getTime() + 25 * HOUR_MS);
    }
    const [row] = await queueOf(lead.id);
    expect(row.attempts).toBe(10);
    expect(row.lastError).not.toBeNull();
    // A última falha (a 10ª) reagenda 24 h à frente, a partir do instante dela.
    const lastFailureAt = new Date(clock.getTime() - 25 * HOUR_MS);
    expect(row.nextAttemptAt.getTime() - lastFailureAt.getTime()).toBe(24 * HOUR_MS);
    expect(storage.has(path)).toBe(true);
  });

  it("reexecução não apaga de novo nem altera a fila", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const path = storagePathOf(lead.id, "reexec.pdf");
    await attach(scenario, lead.id, path);
    await softDelete(scenario, lead);
    await purgeNow(scenario, lead);

    const storage = new FakeLeadFileStorage();
    storage.put(path);
    const service = await loadService(storage, () => T);
    await service.removePending({ leadId: lead.id });
    expect(await service.removePending({ leadId: lead.id })).toEqual({ removed: 0, failed: 0 });

    const repo = await loadLeadDeletionRepository();
    const again = await repo.purgeExpired({ now: new Date(T.getTime() + 60 * DAY_MS), limit: 100 });
    expect(again.purged.map((item) => item.id)).not.toContain(lead.id);
    expect(storage.callsFor(path)).toBe(1);
    expect(await queueOf(lead.id)).toHaveLength(0);
  });

  it("duas execuções concorrentes apagam cada arquivo uma única vez (SKIP LOCKED / arrendamento)", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const paths = [storagePathOf(lead.id, "a.pdf"), storagePathOf(lead.id, "b.pdf"), storagePathOf(lead.id, "c.pdf")];
    for (const path of paths) await attach(scenario, lead.id, path);
    await softDelete(scenario, lead);
    await purgeNow(scenario, lead);

    const storage = new FakeLeadFileStorage();
    for (const path of paths) storage.put(path);
    const service = await loadService(storage, () => T);

    const [first, second] = await Promise.all([
      service.removePending({ leadId: lead.id }),
      service.removePending({ leadId: lead.id }),
    ]);

    expect(first.removed + second.removed).toBe(3);
    expect(first.failed + second.failed).toBe(0);
    for (const path of paths) expect(storage.callsFor(path)).toBe(1);
    expect(await queueOf(lead.id)).toHaveLength(0);
  });
});

describe("retenção do snapshot de alerta (varredura diária)", () => {
  it("zera o snapshot de rajada com alerta disparado sem entrega pendente, após o ciclo; mantém quando há entrega pendente", async () => {
    const scenario = await createScenario();
    const prisma = await loadPrisma();
    const pausedUntil = new Date(T.getTime() - 2 * HOUR_MS);
    const snapshot = [{ leadId: randomUUID(), kind: "soft" }];
    const finished = await prisma.leadDeletionBurst.create({
      data: { teamId: scenario.teamId, seriesNumber: 1, openedAt: pausedUntil, pausedUntil, leadIds: [], actorProfileIds: [], snapshot, alertTriggered: true },
      select: { id: true },
    });
    await prisma.leadDeletionAlertDelivery.create({
      data: { burstId: finished.id, teamId: scenario.teamId, recipientEmail: `fim-${randomUUID()}@example.test`, status: "sent", nextAttemptAt: pausedUntil, sentAt: pausedUntil },
    });
    const waiting = await prisma.leadDeletionBurst.create({
      data: { teamId: scenario.teamId, seriesNumber: 2, openedAt: pausedUntil, pausedUntil, leadIds: [], actorProfileIds: [], snapshot, alertTriggered: true },
      select: { id: true },
    });
    await prisma.leadDeletionAlertDelivery.create({
      data: { burstId: waiting.id, teamId: scenario.teamId, recipientEmail: `espera-${randomUUID()}@example.test`, status: "pending", nextAttemptAt: pausedUntil },
    });

    const repo = await loadLeadDeletionRepository();
    await repo.purgeExpired({ now: T, limit: 10 });

    const rows = await prisma.$queryRaw<{ id: string; cleared: boolean }[]>`
      SELECT id::text AS id, snapshot IS NULL AS cleared
        FROM corretor_studio_lead_deletion_bursts
       WHERE id IN (${finished.id}::uuid, ${waiting.id}::uuid)`;
    const byId = new Map(rows.map((row) => [row.id, row.cleared]));
    expect(byId.get(finished.id)).toBe(true);
    expect(byId.get(waiting.id)).toBe(false);
  });
});

describe("lead de backoffice com adesão: é anonimizado, não apagado, e não trava a fila", () => {
  it("vencido com adesão é processado uma única vez e a linha continua no banco; o vencido sem adesão é apagado", async () => {
    const prisma = await loadPrisma();
    const deletedAt = new Date(T.getTime() - 40 * DAY_MS);
    const purgeAfter = new Date(deletedAt.getTime() + 30 * DAY_MS);
    const withAdhesion = await prisma.backofficeLead.create({
      data: { name: `BO com adesão ${randomUUID()}`, deletedAt, purgeAfter },
      select: { id: true },
    });
    const withoutAdhesion = await prisma.backofficeLead.create({
      data: { name: `BO sem adesão ${randomUUID()}`, deletedAt, purgeAfter },
      select: { id: true },
    });
    await prisma.$executeRaw`
      INSERT INTO backoffice_adhesions (id, "leadId", "fullName", phone, cycle, "monthlyBaseAmount",
        "monthlyExtraTeamsAmount", "monthlyExtraUsersAmount", "monthlyTotalAmount", "totalAmount",
        "tokenHash", "tokenPreview", "expiresAt", "updatedAt")
      VALUES (gen_random_uuid(), ${withAdhesion.id}::uuid, 'Adesão teste', '11999990000',
        (SELECT e.enumlabel::backoffice_adhesion_billing_cycle
           FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
          WHERE t.typname = 'backoffice_adhesion_billing_cycle' ORDER BY e.enumsortorder LIMIT 1),
        0, 0, 0, 0, 0, ${randomUUID()}, 'tok', now() + interval '1 day', now())`;

    const repo = await loadLeadDeletionRepository();
    const result = await repo.purgeExpired({ now: T, limit: 1000 });

    expect(result.purged.map((item) => item.id)).toContain(withoutAdhesion.id);
    expect(result.purged.map((item) => item.id)).toContain(withAdhesion.id);
    const again = await repo.purgeExpired({ now: T, limit: 1000 });
    expect([...again.purged, ...again.failed].map((item) => item.id)).not.toContain(withAdhesion.id);
    expect(result.failed.map((item) => item.id)).not.toContain(withAdhesion.id);
    const remaining = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM backoffice_leads WHERE id = ${withAdhesion.id}::uuid`;
    expect(remaining[0]?.n).toBe(1);
  });
});

describe("privacidade: o erro do Storage não expõe caminho nem nome do arquivo", () => {
  it("console e lastError não contêm o caminho nem o nome original do arquivo", async () => {
    const scenario = await createScenario();
    const lead = await createLead(scenario);
    const name = `contrato-maria-silva-${randomUUID()}`;
    const path = `${lead.id}/${randomUUID()}-${name}.pdf`;
    await attach(scenario, lead.id, path);
    await softDelete(scenario, lead);
    await purgeNow(scenario, lead);

    const storage = new FakeLeadFileStorage();
    storage.put(path);
    storage.failMessage = `Storage recusou o caminho ${path}`;
    const logs: string[] = [];
    const errorSpy = spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      logs.push(args.map((arg) => String(arg)).join(" "));
    });
    try {
      const service = await loadService(storage, () => T);
      expect(await service.removePending({ leadId: lead.id })).toEqual({ removed: 0, failed: 1 });
    } finally {
      errorSpy.mockRestore();
    }

    const [row] = await queueOf(lead.id);
    expect(row.lastError).not.toBeNull();
    expect(logs.length).toBeGreaterThan(0);
    for (const text of [...logs, row.lastError ?? ""]) {
      expect(text).not.toContain(path);
      expect(text).not.toContain(name);
    }
  });
});
