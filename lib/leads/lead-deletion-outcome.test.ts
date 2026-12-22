import { describe, expect, it } from "bun:test";

// RED: lib/leads/lead-deletion-outcome.ts ainda nao existe. Import dinamico por teste, como nos
// demais testes de lib/leads, para a falha ser o comportamento ausente.

const FALLBACK = "Não foi possível excluir o lead. Tente novamente.";
const PAUSED_UNTIL_ISO = "2026-12-22T15:05:00.000Z";

describe("refreshAfterLeadDeleted", () => {
  it("atualização que falha depois da exclusão: devolve aviso e registra o erro, sem dizer que a exclusão falhou", async () => {
    const { refreshAfterLeadDeleted, LEAD_DELETED_REFRESH_WARNING } = await import("./lead-deletion-outcome");
    const failure = new Error("lista indisponível");
    const logged: unknown[] = [];

    const warning = await refreshAfterLeadDeleted(
      async () => {
        throw failure;
      },
      (error) => logged.push(error),
    );

    expect(warning).toBe(LEAD_DELETED_REFRESH_WARNING);
    expect(LEAD_DELETED_REFRESH_WARNING).toContain("foi excluído");
    expect(LEAD_DELETED_REFRESH_WARNING).toContain("Atualize a página");
    expect(LEAD_DELETED_REFRESH_WARNING).not.toContain("falhou");
    expect(logged).toEqual([failure]);
  });

  it("atualização bem-sucedida: sem aviso e sem erro registrado", async () => {
    const { refreshAfterLeadDeleted } = await import("./lead-deletion-outcome");
    const logged: unknown[] = [];

    expect(await refreshAfterLeadDeleted(() => undefined, (error) => logged.push(error))).toBeNull();
    expect(logged).toEqual([]);
  });
});

describe("toLeadDeleteOutcome", () => {
  it("exclusão comum (200 sem série): sem aviso de pausa", async () => {
    const { toLeadDeleteOutcome } = await import("./lead-deletion-outcome");

    expect(
      toLeadDeleteOutcome(
        200,
        { isValid: true, errorMessages: [], successMessages: ["ok"], result: { status: "deleted", purgeAfter: null, series: null } },
        FALLBACK,
      ),
    ).toEqual({ kind: "deleted", pauseNotice: null });
  });

  it("exclusão que abre a pausa (200 com série): devolve o aviso com o horário", async () => {
    const { toLeadDeleteOutcome } = await import("./lead-deletion-outcome");

    expect(
      toLeadDeleteOutcome(
        200,
        {
          isValid: true,
          errorMessages: [],
          successMessages: ["ok"],
          result: {
            status: "deleted",
            purgeAfter: null,
            series: { burstId: "b1", seriesNumber: 1, pausedUntil: PAUSED_UNTIL_ISO, sendAlertEmail: false },
          },
        },
        FALLBACK,
      ),
    ).toEqual({
      kind: "deleted",
      pauseNotice: "Exclusões pausadas até 12:05. O time excluiu 5 leads em 5 minutos.",
    });
  });

  it("pausa (429): mantém o lead e mostra a mensagem de pausa com o horário", async () => {
    const { toLeadDeleteOutcome } = await import("./lead-deletion-outcome");

    expect(
      toLeadDeleteOutcome(
        429,
        {
          isValid: false,
          errorMessages: ["Exclusão de leads pausada até 12:05: o time excluiu 5 leads em 5 minutos."],
          successMessages: [],
          result: { status: "paused", pausedUntil: PAUSED_UNTIL_ISO, retryAfterSeconds: 600 },
        },
        FALLBACK,
      ),
    ).toEqual({
      kind: "paused",
      message: "Exclusões pausadas até 12:05. O time excluiu 5 leads em 5 minutos.",
    });
  });

  it("erro da API: mostra errorMessages[0]", async () => {
    const { toLeadDeleteOutcome } = await import("./lead-deletion-outcome");

    expect(
      toLeadDeleteOutcome(
        400,
        { isValid: false, errorMessages: ["Você só pode deletar leads que você criou"], successMessages: [], result: null },
        FALLBACK,
      ),
    ).toEqual({ kind: "error", message: "Você só pode deletar leads que você criou" });
  });

  it("resposta sem corpo utilizável: usa a mensagem de reserva", async () => {
    const { toLeadDeleteOutcome } = await import("./lead-deletion-outcome");

    expect(toLeadDeleteOutcome(500, null, FALLBACK)).toEqual({ kind: "error", message: FALLBACK });
  });
});
