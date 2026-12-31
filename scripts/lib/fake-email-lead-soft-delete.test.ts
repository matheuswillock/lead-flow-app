import { describe, expect, it, mock } from "bun:test";

// O módulo de auditoria importa o cliente da aplicação; aqui só interessa o contexto que ele grava.
mock.module("@/app/api/infra/data/prisma", () => ({ prisma: {} }));

const { softDeleteFakeEmailLeads } = await import("./fake-email-lead-soft-delete");

type Call = { step: string; args?: unknown };

/** Transação falsa que registra a ordem das chamadas. Sem `lead.delete`: se o código tentar, falha. */
function buildTx(calls: Call[], options: { updateCount?: number; failOn?: string } = {}) {
  const tx = {
    $queryRaw: mock(async (_strings: TemplateStringsArray, ...values: unknown[]) => {
      calls.push({ step: "audit-context", args: values });
      return [];
    }),
    lead: {
      updateMany: mock(async (args: unknown) => {
        calls.push({ step: "updateMany", args });
        if (options.failOn && JSON.stringify(args).includes(options.failOn)) {
          throw new Error("banco recusou");
        }
        return { count: options.updateCount ?? 1 };
      }),
    },
  };
  return tx;
}

function depsFor(tx: ReturnType<typeof buildTx>) {
  return {
    transaction: async <T>(run: (client: never) => Promise<T>) => run(tx as never),
    now: () => new Date("2026-08-13T12:00:00.000Z"),
  };
}

describe("softDeleteFakeEmailLeads", () => {
  it("move o lead para a lixeira com autor nulo e source 'script' na auditoria", async () => {
    const calls: Call[] = [];
    const tx = buildTx(calls);

    const moved = await softDeleteFakeEmailLeads([{ id: "lead-1", leadCode: "L-1" }], depsFor(tx));

    expect(moved).toBe(1);
    const auditCall = calls.find((call) => call.step === "audit-context");
    expect(auditCall?.args).toContain("script");
    expect(tx.lead.updateMany).toHaveBeenCalledTimes(1);
    const [updateArgs] = tx.lead.updateMany.mock.calls[0] as unknown as [
      { where: Record<string, unknown>; data: Record<string, unknown> },
    ];
    expect(updateArgs.where).toEqual({ id: "lead-1", deletedAt: null });
    expect(updateArgs.data).toEqual({ deletedAt: new Date("2026-08-13T12:00:00.000Z"), deletedByProfileId: null });
  });

  it("grava o contexto de auditoria antes da primeira escrita no lead", async () => {
    const calls: Call[] = [];
    const tx = buildTx(calls);

    await softDeleteFakeEmailLeads([{ id: "lead-1", leadCode: "L-1" }], depsFor(tx));

    expect(calls.map((call) => call.step)).toEqual(["audit-context", "updateMany"]);
  });

  it("nunca apaga a linha: só usa updateMany", async () => {
    const calls: Call[] = [];
    const tx = buildTx(calls);

    await softDeleteFakeEmailLeads([{ id: "lead-1", leadCode: "L-1" }], depsFor(tx));

    expect(Object.keys(tx.lead)).toEqual(["updateMany"]);
  });

  it("lead que já está na lixeira não conta e não é reportado", async () => {
    const calls: Call[] = [];
    const tx = buildTx(calls, { updateCount: 0 });
    const reported: string[] = [];

    const moved = await softDeleteFakeEmailLeads([{ id: "lead-1", leadCode: "L-1" }], {
      ...depsFor(tx),
      onDeleted: (lead) => reported.push(lead.id),
    });

    expect(moved).toBe(0);
    expect(reported).toEqual([]);
  });

  it("uma falha no banco interrompe a limpeza e propaga o erro; os anteriores ficam na lixeira", async () => {
    const calls: Call[] = [];
    const tx = buildTx(calls, { failOn: "lead-2" });

    await expect(
      softDeleteFakeEmailLeads(
        [
          { id: "lead-1", leadCode: "L-1" },
          { id: "lead-2", leadCode: "L-2" },
          { id: "lead-3", leadCode: "L-3" },
        ],
        depsFor(tx),
      ),
    ).rejects.toThrow("banco recusou");

    expect(tx.lead.updateMany).toHaveBeenCalledTimes(2);
  });
});
