import { describe, expect, it } from "bun:test";
import * as XLSX from "xlsx";
import {
  at,
  createLead,
  createScenario,
  loadLeadDeletionRepository,
  loadPrisma,
  type Scenario,
  type ScenarioLead,
} from "./burst-support";

// RED: o adaptador de entregas, a composicao do envio e o servico ainda nao estao ligados ao
// repositorio real. Banco: Postgres do stack de testes (LEAD_DELETION_INTEGRATION_TEST=1).
// E-mail: sempre falso. Nenhum envio real pode sair daqui.

const MINUTE_MS = 60_000;
const SERIES_STEP_MS = 40 * MINUTE_MS;

type EmailCall = {
  to: string;
  subject: string;
  html: string;
  attachments: { filename: string; content: Buffer | string }[];
  idempotencyKey: string;
};
type EmailOutcome = { success: boolean; messageId?: string; error?: string };

function fakeEmail(outcome: (call: EmailCall) => EmailOutcome = () => ({ success: true, messageId: "msg-ok" })) {
  const calls: EmailCall[] = [];
  return {
    calls,
    port: {
      async sendEmail(options: EmailCall) {
        calls.push(options);
        return outcome(options);
      },
    },
  };
}

async function loadAlertComposition() {
  return import("@/app/api/useCases/leads/leadDeletionAlerts");
}

/** Abre 3 séries de 5 exclusões (15 leads). A 3ª série dispara o alerta e devolve o burstId dela. */
async function openThreeSeries(scenario: Scenario, leads: ScenarioLead[]) {
  const repo = await loadLeadDeletionRepository();
  let alertBurstId: string | null = null;
  for (let series = 0; series < 3; series += 1) {
    const base = series * SERIES_STEP_MS;
    for (let index = 0; index < 5; index += 1) {
      const result = await repo.softDelete({
        leadId: leads[series * 5 + index].id,
        teamId: scenario.teamId,
        actorProfileId: scenario.manager.id,
        source: "app",
        now: at(base + index * MINUTE_MS),
      });
      if (result.status !== "deleted") throw new Error(`exclusão inesperada: ${result.status}`);
      if (index === 4 && result.series?.sendAlertEmail) alertBurstId = result.series.burstId;
    }
  }
  if (!alertBurstId) throw new Error("a 3ª série não gerou alerta");
  return alertBurstId;
}

async function createLeads(scenario: Scenario, count: number) {
  const leads: ScenarioLead[] = [];
  for (let index = 0; index < count; index += 1) leads.push(await createLead(scenario));
  return leads;
}

async function burstSnapshot(burstId: string): Promise<unknown> {
  const prisma = await loadPrisma();
  const burst = await prisma.leadDeletionBurst.findUnique({ where: { id: burstId }, select: { snapshot: true } });
  return burst?.snapshot ?? null;
}

describe("entrega do alerta de exclusão (Postgres real, e-mail falso)", () => {
  it("3 séries geram 2 envios (gestor e master deduplicado) com Excel de 15 linhas", async () => {
    const scenario = await createScenario();
    const leads = await createLeads(scenario, 15);
    const burstId = await openThreeSeries(scenario, leads);
    const { createLeadDeletionAlertService } = await loadAlertComposition();

    const email = fakeEmail();
    const service = createLeadDeletionAlertService(email.port, () => at(SERIES_STEP_MS * 2 + 10 * MINUTE_MS));
    const totals = await service.processPending({ burstId });

    expect(totals).toEqual({ sent: 2, failed: 0 });
    expect(email.calls.map((call) => call.to).sort()).toEqual(
      [scenario.master.email, scenario.manager.email].sort(),
    );

    const workbook = XLSX.read(email.calls[0].attachments[0].content, { type: "buffer" });
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[workbook.SheetNames[0]]);
    expect(rows).toHaveLength(15);
    const codes = rows.map((row) => String(row["Código"])).sort();
    expect(codes).toEqual(leads.map((lead) => lead.leadCode).sort());

    expect(email.calls[0].html).toContain("E2E gestor");

    const prisma = await loadPrisma();
    const deliveries = await prisma.leadDeletionAlertDelivery.findMany({ where: { burstId } });
    expect(deliveries.map((delivery) => delivery.status)).toEqual(["sent", "sent"]);
    expect(deliveries.every((delivery) => delivery.attempts === 1 && delivery.providerMessageId === "msg-ok")).toBe(true);
    expect(deliveries.every((delivery) => delivery.sentAt instanceof Date)).toBe(true);
  });

  it("dois processamentos simultâneos não duplicam a entrega", async () => {
    const scenario = await createScenario();
    const leads = await createLeads(scenario, 15);
    const burstId = await openThreeSeries(scenario, leads);
    const { createLeadDeletionAlertService } = await loadAlertComposition();

    const email = fakeEmail();
    const clock = () => at(SERIES_STEP_MS * 2 + 10 * MINUTE_MS);
    const first = createLeadDeletionAlertService(email.port, clock);
    const second = createLeadDeletionAlertService(email.port, clock);
    await Promise.all([first.processPending({ burstId }), second.processPending({ burstId })]);

    expect(email.calls).toHaveLength(2);
    expect(new Set(email.calls.map((call) => call.idempotencyKey)).size).toBe(2);
  });

  it("falha reagenda, esgota as tentativas e não envia de novo depois de failed", async () => {
    const scenario = await createScenario();
    const leads = await createLeads(scenario, 15);
    const burstId = await openThreeSeries(scenario, leads);
    const { createLeadDeletionAlertService } = await loadAlertComposition();
    const prisma = await loadPrisma();

    let clock = at(SERIES_STEP_MS * 2 + 10 * MINUTE_MS);
    const email = fakeEmail(() => ({ success: false, error: "provedor recusou" }));
    const service = createLeadDeletionAlertService(email.port, () => clock);

    await service.processPending({ burstId });
    const afterFirst = await prisma.leadDeletionAlertDelivery.findFirst({ where: { burstId } });
    expect(afterFirst?.status).toBe("pending");
    expect(afterFirst?.attempts).toBe(1);
    expect(afterFirst?.lastError).toContain("provedor recusou");
    expect(afterFirst!.nextAttemptAt.getTime()).toBeGreaterThan(clock.getTime());

    for (let round = 0; round < 4; round += 1) {
      clock = new Date(clock.getTime() + 24 * 60 * MINUTE_MS);
      await service.processPending({ burstId });
    }
    const exhausted = await prisma.leadDeletionAlertDelivery.findMany({ where: { burstId } });
    expect(exhausted.map((delivery) => delivery.status)).toEqual(["failed", "failed"]);
    expect(exhausted.every((delivery) => delivery.attempts === 5)).toBe(true);
    expect(email.calls).toHaveLength(10);

    clock = new Date(clock.getTime() + 24 * 60 * MINUTE_MS);
    await service.processPending({ burstId });
    expect(email.calls).toHaveLength(10);
  });

  it("entrega presa em sending há mais de 10 minutos é retomada; recente não é", async () => {
    const scenario = await createScenario();
    const leads = await createLeads(scenario, 15);
    const burstId = await openThreeSeries(scenario, leads);
    const { createLeadDeletionAlertService } = await loadAlertComposition();
    const prisma = await loadPrisma();

    const now = at(SERIES_STEP_MS * 2 + 30 * MINUTE_MS);
    const [stale, recent] = await prisma.leadDeletionAlertDelivery.findMany({
      where: { burstId },
      orderBy: { recipientEmail: "asc" },
    });
    await prisma.$executeRaw`UPDATE corretor_studio_lead_deletion_alert_deliveries
      SET status = 'sending', attempts = 1, "updatedAt" = ${new Date(now.getTime() - 20 * MINUTE_MS)}
      WHERE id = ${stale.id}::uuid`;
    await prisma.$executeRaw`UPDATE corretor_studio_lead_deletion_alert_deliveries
      SET status = 'sending', attempts = 1, "updatedAt" = ${new Date(now.getTime() - 2 * MINUTE_MS)}
      WHERE id = ${recent.id}::uuid`;

    const email = fakeEmail();
    const service = createLeadDeletionAlertService(email.port, () => now);
    const totals = await service.processPending({ burstId });

    expect(totals).toEqual({ sent: 1, failed: 0 });
    expect(email.calls.map((call) => call.to)).toEqual([stale.recipientEmail]);
    const resumed = await prisma.leadDeletionAlertDelivery.findUnique({ where: { id: stale.id } });
    expect(resumed?.status).toBe("sent");
    expect(resumed?.attempts).toBe(2);
    const untouched = await prisma.leadDeletionAlertDelivery.findUnique({ where: { id: recent.id } });
    expect(untouched?.status).toBe("sending");
    expect(untouched?.attempts).toBe(1);
  });

  it("sending presa que já esgotou as tentativas vira failed, sem novo envio", async () => {
    const scenario = await createScenario();
    const leads = await createLeads(scenario, 15);
    const burstId = await openThreeSeries(scenario, leads);
    const { createLeadDeletionAlertService } = await loadAlertComposition();
    const prisma = await loadPrisma();

    const now = at(SERIES_STEP_MS * 2 + 30 * MINUTE_MS);
    const [stuck] = await prisma.leadDeletionAlertDelivery.findMany({ where: { burstId }, orderBy: { recipientEmail: "asc" } });
    await prisma.$executeRaw`UPDATE corretor_studio_lead_deletion_alert_deliveries
      SET status = 'sending', attempts = 5, "updatedAt" = ${new Date(now.getTime() - 30 * MINUTE_MS)}
      WHERE id = ${stuck.id}::uuid`;

    const email = fakeEmail();
    await createLeadDeletionAlertService(email.port, () => now).processPending({ burstId });

    const row = await prisma.leadDeletionAlertDelivery.findUnique({ where: { id: stuck.id } });
    expect(row?.status).toBe("failed");
    expect(email.calls.map((call) => call.to)).not.toContain(stuck.recipientEmail);
  });

  it("o snapshot da rajada só some quando todas as entregas terminaram", async () => {
    const scenario = await createScenario();
    const leads = await createLeads(scenario, 15);
    const burstId = await openThreeSeries(scenario, leads);
    const { createLeadDeletionAlertService } = await loadAlertComposition();

    let clock = at(SERIES_STEP_MS * 2 + 10 * MINUTE_MS);
    const failingFirst = fakeEmail((call) =>
      call.to === scenario.manager.email ? { success: false, error: "indisponível" } : { success: true, messageId: "m1" },
    );
    await createLeadDeletionAlertService(failingFirst.port, () => clock).processPending({ burstId });
    expect(await burstSnapshot(burstId)).not.toBeNull();

    clock = new Date(clock.getTime() + 24 * 60 * MINUTE_MS);
    const okNow = fakeEmail();
    await createLeadDeletionAlertService(okNow.port, () => clock).processPending({ burstId });
    expect(okNow.calls.map((call) => call.to)).toEqual([scenario.manager.email]);
    expect(await burstSnapshot(burstId)).toBeNull();
  });

  it("logs do envio não contêm nome, e-mail nem telefone", async () => {
    const scenario = await createScenario();
    const leads = await createLeads(scenario, 15);
    const burstId = await openThreeSeries(scenario, leads);
    const { createLeadDeletionAlertService } = await loadAlertComposition();

    const captured: string[] = [];
    const originals = { info: console.info, error: console.error, warn: console.warn };
    const capture = (...args: unknown[]) => {
      captured.push(args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg))).join(" "));
    };
    console.info = capture;
    console.error = capture;
    console.warn = capture;
    try {
      const email = fakeEmail((call) =>
        call.to === scenario.manager.email
          ? { success: false, error: `falha para ${call.to}` }
          : { success: true, messageId: "m2" },
      );
      await createLeadDeletionAlertService(email.port, () => at(SERIES_STEP_MS * 2 + 10 * MINUTE_MS)).processPending({
        burstId,
      });
    } finally {
      console.info = originals.info;
      console.error = originals.error;
      console.warn = originals.warn;
    }

    const output = captured.join("\n");
    expect(output).toContain("[LeadDeletionAlert]");
    const forbidden = [
      scenario.master.email,
      scenario.manager.email,
      "E2E gestor",
      "E2E master",
      "Lead Burst",
      "@example.test",
      "11999990000",
      ...leads.map((lead) => lead.email),
      ...leads.map((lead) => lead.name),
      ...leads.map((lead) => lead.phone),
    ];
    for (const value of forbidden) {
      expect(output).not.toContain(value);
    }
  });
});
