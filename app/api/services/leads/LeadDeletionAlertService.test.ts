import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import * as XLSX from "xlsx";

// RED: app/api/services/leads/LeadDeletionAlertService.ts ainda nao existe.
// Portas falsas em memoria; o import do servico e dinamico dentro de cada teste.

const NOW = new Date("2026-12-22T12:00:00.000Z");
const BURST_ID = "b0000000-0000-4000-8000-000000000001";
const TEAM_NAME = "Time Alfa";
const AUTHORS = ["Ana Souza", "Bia Lima"];
const LEAD_NAME = "Lead Um Pessoal";
const LEAD_PHONE = "11999990777";
const LEAD_EMAIL = "lead.um@example.com";
const RECIPIENT = "gestora@example.com";

type Row = {
  leadId: string;
  leadCode: string;
  name: string;
  phone: string | null;
  email: string | null;
  status: string;
  sdrName: string | null;
  closerName: string | null;
  meetingDate: string | null;
  meetingLink: string | null;
  notes: string | null;
  createdAt: string;
  deletedByName: string;
  deletedAt: string;
  kind: "soft" | "purge";
};

function lead(code: string, overrides: Partial<Row> = {}): Row {
  return {
    leadId: `00000000-0000-4000-8000-0000000000${code.slice(-2)}`,
    leadCode: code,
    name: LEAD_NAME,
    phone: LEAD_PHONE,
    email: LEAD_EMAIL,
    status: "new_opportunity",
    sdrName: null,
    closerName: null,
    meetingDate: null,
    meetingLink: null,
    notes: null,
    createdAt: "2026-12-01T12:00:00.000Z",
    deletedByName: AUTHORS[0]!,
    deletedAt: "2026-12-22T11:00:00.000Z",
    kind: "soft",
    ...overrides,
  };
}

type Claimed = {
  deliveryId: string;
  burstId: string;
  teamId: string;
  teamName: string;
  recipientEmail: string;
  recipientName: string | null;
  attempts: number;
  actorNames: string[];
  rows: Row[];
};

function claim(overrides: Partial<Claimed> = {}): Claimed {
  return {
    deliveryId: "d1",
    burstId: BURST_ID,
    teamId: "team-1",
    teamName: TEAM_NAME,
    recipientEmail: RECIPIENT,
    recipientName: "Gestora",
    attempts: 1,
    actorNames: AUTHORS,
    rows: [lead("LC001"), lead("LC002", { leadId: "00000000-0000-4000-8000-000000000099" })],
    ...overrides,
  };
}

type SendOptions = {
  to: string;
  subject: string;
  html: string;
  attachments: { filename: string; content: Buffer | string }[];
  idempotencyKey: string;
};
type SendResult = { success: boolean; messageId?: string; error?: string };

function fakeDeliveries(claimed: Claimed[]) {
  const sent: unknown[] = [];
  const failed: { deliveryId: string; error: string; nextAttemptAt: Date | null }[] = [];
  return {
    sent,
    failed,
    port: {
      claimPending: async () => claimed,
      markSent: async (input: unknown) => {
        sent.push(input);
      },
      markFailed: async (input: { deliveryId: string; error: string; nextAttemptAt: Date | null }) => {
        failed.push(input);
      },
    },
  };
}

function fakeEmail(script: (options: SendOptions) => Promise<SendResult>) {
  const calls: SendOptions[] = [];
  return {
    calls,
    port: {
      sendEmail: async (options: SendOptions) => {
        calls.push(options);
        return script(options);
      },
    },
  };
}

const OK = async (): Promise<SendResult> => ({ success: true, messageId: "msg-1" });

async function runService(claimed: Claimed[], script: (options: SendOptions) => Promise<SendResult> = OK) {
  const { LeadDeletionAlertService } = await import("./LeadDeletionAlertService");
  const deliveries = fakeDeliveries(claimed);
  const email = fakeEmail(script);
  const service = new LeadDeletionAlertService(deliveries.port as never, email.port as never, () => NOW);
  const result = await service.processPending({ burstId: BURST_ID });
  return { result, deliveries, email };
}

function workbookRows(content: Buffer | string): unknown[][] {
  const workbook = XLSX.read(content, { type: "buffer" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]!]!;
  return XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true }) as unknown[][];
}

let infoSpy: ReturnType<typeof spyOn>;
let errorSpy: ReturnType<typeof spyOn>;

beforeEach(() => {
  infoSpy = spyOn(console, "info").mockImplementation(() => undefined);
  errorSpy = spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  infoSpy.mockRestore();
  errorSpy.mockRestore();
});

describe("LeadDeletionAlertService: e-mail da serie", () => {
  it("envia um e-mail por entrega, com anexo .xlsx legivel com os leads, autores e time", async () => {
    const { result, email } = await runService([claim()]);

    expect(result).toEqual({ sent: 1, failed: 0 });
    expect(email.calls).toHaveLength(1);
    const [call] = email.calls;
    expect(call!.to).toBe(RECIPIENT);
    expect(call!.attachments).toHaveLength(1);
    expect(call!.attachments[0]!.filename.endsWith(".xlsx")).toBe(true);

    const rows = workbookRows(call!.attachments[0]!.content);
    const codes = rows.map((row) => row[0]);
    expect(codes).toContain("LC001");
    expect(codes).toContain("LC002");

    expect(call!.html).toContain(TEAM_NAME);
    for (const author of AUTHORS) expect(call!.html).toContain(author);
  });

  it("escapa HTML em nomes de time e de autor", async () => {
    const { email } = await runService([
      claim({ teamName: "<script>x</script>", actorNames: ["A & B"] }),
    ]);

    const html = email.calls[0]!.html;
    expect(html).not.toContain("<script>x");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("A &amp; B");
  });

  it("usa idempotencyKey exata: lead-deletion-alert:{burstId}:{deliveryId}", async () => {
    const { email } = await runService([claim({ deliveryId: "d1" })]);

    expect(email.calls[0]!.idempotencyKey).toBe(`lead-deletion-alert:${BURST_ID}:d1`);
  });
});

describe("LeadDeletionAlertService: estados da entrega", () => {
  it("sucesso chama markSent com o providerMessageId e a data de envio", async () => {
    const { result, deliveries } = await runService([claim()]);

    expect(result).toEqual({ sent: 1, failed: 0 });
    expect(deliveries.sent).toEqual([
      { deliveryId: "d1", providerMessageId: "msg-1", sentAt: NOW },
    ]);
    expect(deliveries.failed).toHaveLength(0);
  });

  it("falha retornada pelo provedor chama markFailed com nextAttemptAt no futuro", async () => {
    const { result, deliveries } = await runService([claim()], async () => ({
      success: false,
      error: "429 rate limit",
    }));

    expect(result).toEqual({ sent: 0, failed: 1 });
    expect(deliveries.failed).toHaveLength(1);
    expect(deliveries.failed[0]!.deliveryId).toBe("d1");
    expect(deliveries.failed[0]!.error).toContain("429");
    expect(deliveries.failed[0]!.nextAttemptAt).toBeInstanceOf(Date);
    expect(deliveries.failed[0]!.nextAttemptAt!.getTime()).toBeGreaterThan(NOW.getTime());
  });

  it("excecao lancada pelo provedor tambem chama markFailed com nextAttemptAt no futuro", async () => {
    const { result, deliveries } = await runService([claim()], async () => {
      throw new Error("timeout de conexão");
    });

    expect(result).toEqual({ sent: 0, failed: 1 });
    expect(deliveries.failed[0]!.error).toContain("timeout");
    expect(deliveries.failed[0]!.nextAttemptAt!.getTime()).toBeGreaterThan(NOW.getTime());
  });

  it("na 5a tentativa esgotada, markFailed recebe nextAttemptAt null", async () => {
    const { deliveries } = await runService([claim({ attempts: 5 })], async () => ({
      success: false,
      error: "provedor fora",
    }));

    expect(deliveries.failed).toHaveLength(1);
    expect(deliveries.failed[0]!.nextAttemptAt).toBeNull();
  });

  it("falha em um destinatario nao impede o envio ao outro", async () => {
    const { result, deliveries } = await runService(
      [
        claim({ deliveryId: "d1", recipientEmail: "a@example.com" }),
        claim({ deliveryId: "d2", recipientEmail: "b@example.com" }),
      ],
      async (options) => {
        if (options.to === "a@example.com") throw new Error("falha isolada");
        return { success: true, messageId: "msg-b" };
      },
    );

    expect(result).toEqual({ sent: 1, failed: 1 });
    expect(deliveries.sent).toEqual([{ deliveryId: "d2", providerMessageId: "msg-b", sentAt: NOW }]);
    expect(deliveries.failed.map((item) => item.deliveryId)).toEqual(["d1"]);
  });
});

describe("LeadDeletionAlertService: logs", () => {
  it("emite [LeadDeletionAlert] de attempt, sent e failed em JSON valido, sem dados pessoais", async () => {
    await runService(
      [
        claim({ deliveryId: "d1", recipientEmail: "a@example.com" }),
        claim({ deliveryId: "d2", recipientEmail: "b@example.com" }),
      ],
      async (options) => {
        if (options.to === "a@example.com") return { success: false, error: "recusado" };
        return { success: true, messageId: "msg-b" };
      },
    );

    const calls = [...infoSpy.mock.calls, ...errorSpy.mock.calls] as unknown[][];
    const alertCalls = calls.filter((args) => args[0] === "[LeadDeletionAlert]");
    const payloads = alertCalls.map((args) => JSON.parse(String(args[1])) as Record<string, unknown>);

    const events = payloads.map((payload) => payload.event);
    expect(events).toContain("attempt");
    expect(events).toContain("sent");
    expect(events).toContain("failed");

    const everything = JSON.stringify(calls);
    for (const personal of [LEAD_NAME, LEAD_PHONE, LEAD_EMAIL, RECIPIENT, "a@example.com", ...AUTHORS]) {
      expect(everything).not.toContain(personal);
    }
  });
});
