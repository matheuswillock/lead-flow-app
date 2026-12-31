import { describe, expect, it } from "bun:test";

// RED: lib/leads/lead-deletion-policy.ts ainda nao existe. O import e dinamico
// dentro de cada teste para que a falha seja o comportamento ausente, e nao um
// erro de compilacao do arquivo de teste.

const MIN = 60_000;
const SEC = 1_000;
const PAUSE_MS = 15 * MIN;
const SERIES_RESET_MS = 60 * MIN;
const T0 = new Date("2026-12-22T12:00:00.000Z");

type GuardState = {
  recentDeletionTimes: Date[];
  pausedUntil: Date | null;
  consecutiveSeries: number;
};

type Decision = {
  status: "paused" | "allowed";
  opensSeries?: boolean;
  seriesNumber?: number;
  sendAlertEmail?: boolean;
  pausedUntil?: Date;
  retryAfterSeconds?: number;
  next?: GuardState;
};

function emptyState(): GuardState {
  return { recentDeletionTimes: [], pausedUntil: null, consecutiveSeries: 0 };
}

function at(base: Date, ms: number): Date {
  return new Date(base.getTime() + ms);
}

async function evaluate(state: GuardState, now: Date): Promise<Decision> {
  const { evaluateLeadDeletion } = await import("./lead-deletion-policy");
  return evaluateLeadDeletion(state, now) as unknown as Decision;
}

/** Registra `count` exclusoes, uma por segundo, a partir de `start`. */
async function deleteBurst(state: GuardState, start: Date, count: number) {
  const decisions: Decision[] = [];
  let current = state;
  for (let index = 0; index < count; index += 1) {
    const decision = await evaluate(current, at(start, index * SEC));
    decisions.push(decision);
    if (decision.next) current = decision.next;
  }
  return { decisions, state: current };
}

/** Abre uma serie com 5 exclusoes a partir de `start`; a 5a e a que abre a serie. */
async function openSeries(state: GuardState, start: Date) {
  const { decisions, state: next } = await deleteBurst(state, start, 5);
  const opening = decisions[4] as Decision;
  return { opening, decisions, state: next };
}

describe("exclusoes abaixo do limite", () => {
  it("4 exclusoes em 5 minutos nao pausam nem abrem serie", async () => {
    const { decisions } = await deleteBurst(emptyState(), T0, 4);

    for (const decision of decisions) {
      expect(decision.status).toBe("allowed");
      expect(decision.opensSeries).toBe(false);
    }
  });
});

describe("abertura da serie e pausa", () => {
  it("a 5a exclusao conclui, abre a serie 1 e pausa o time por 15 minutos", async () => {
    const { opening } = await openSeries(emptyState(), T0);

    expect(opening.status).toBe("allowed");
    expect(opening.opensSeries).toBe(true);
    expect(opening.seriesNumber).toBe(1);
    expect(opening.sendAlertEmail).toBe(false);
    expect(opening.next?.pausedUntil).toEqual(at(T0, 4 * SEC + PAUSE_MS));
    expect(opening.next?.recentDeletionTimes).toEqual([]);
  });

  it("a 6a exclusao durante a pausa e recusada com retryAfterSeconds correto", async () => {
    const { opening, state } = await openSeries(emptyState(), T0);
    const pausedUntil = opening.next?.pausedUntil as Date;

    // 60 s depois da abertura restam 14 min = 840 s.
    const sixth = await evaluate(state, at(pausedUntil, -(PAUSE_MS - MIN)));

    expect(sixth.status).toBe("paused");
    expect(sixth.pausedUntil).toEqual(pausedUntil);
    expect(sixth.retryAfterSeconds).toBe(840);
  });
});

/** Quatro exclusoes no mesmo instante T0: as quatro saem da janela juntas. */
async function fourAtT0(): Promise<GuardState> {
  let state = emptyState();
  for (let index = 0; index < 4; index += 1) {
    const decision = await evaluate(state, T0);
    expect(decision.opensSeries).toBe(false);
    state = decision.next as GuardState;
  }
  return state;
}

describe("janela de 5 minutos", () => {
  it("exclusoes feitas exatamente 5 minutos antes ainda contam na janela", async () => {
    const state = await fourAtT0();
    const fifth = await evaluate(state, at(T0, 5 * MIN));

    expect(fifth.status).toBe("allowed");
    expect(fifth.opensSeries).toBe(true);
    expect(fifth.seriesNumber).toBe(1);
  });

  it("exclusoes com mais de 5 minutos saem da janela e nao contam", async () => {
    const state = await fourAtT0();
    const fifth = await evaluate(state, at(T0, 5 * MIN + 1));

    expect(fifth.status).toBe("allowed");
    expect(fifth.opensSeries).toBe(false);
    expect(fifth.next?.recentDeletionTimes).toHaveLength(1);
  });
});

describe("fim da pausa", () => {
  it("no instante exato do fim a pausa libera; um ms antes ainda pausa", async () => {
    const { opening, state } = await openSeries(emptyState(), T0);
    const pausedUntil = opening.next?.pausedUntil as Date;

    const justBefore = await evaluate(state, at(pausedUntil, -1));
    const exactly = await evaluate(state, pausedUntil);

    expect(justBefore.status).toBe("paused");
    expect(exactly.status).toBe("allowed");
    expect(exactly.opensSeries).toBe(false);
  });
});

describe("series seguidas", () => {
  it("series 1, 2 e 3 seguidas: e-mail so na 3a e contagem zerada depois", async () => {
    const first = await openSeries(emptyState(), T0);
    expect(first.opening.seriesNumber).toBe(1);
    expect(first.opening.sendAlertEmail).toBe(false);
    expect(first.opening.next?.consecutiveSeries).toBe(1);

    const release1 = first.opening.next?.pausedUntil as Date;
    const second = await openSeries(first.state, release1);
    expect(second.opening.seriesNumber).toBe(2);
    expect(second.opening.sendAlertEmail).toBe(false);
    expect(second.opening.next?.consecutiveSeries).toBe(2);

    const release2 = second.opening.next?.pausedUntil as Date;
    const third = await openSeries(second.state, release2);
    expect(third.opening.seriesNumber).toBe(3);
    expect(third.opening.sendAlertEmail).toBe(true);
    expect(third.opening.next?.consecutiveSeries).toBe(0);

    const release3 = third.opening.next?.pausedUntil as Date;
    const fourth = await openSeries(third.state, release3);
    expect(fourth.opening.seriesNumber).toBe(1);
    expect(fourth.opening.sendAlertEmail).toBe(false);
  });

  it("serie aberta exatamente 60 minutos apos o fim da pausa ainda e seguida", async () => {
    const first = await openSeries(emptyState(), T0);
    const release = first.opening.next?.pausedUntil as Date;

    // A 5a exclusao cai exatamente em release + 60 min.
    const second = await openSeries(first.state, at(release, SERIES_RESET_MS - 4 * SEC));

    expect(second.opening.opensSeries).toBe(true);
    expect(second.opening.seriesNumber).toBe(2);
  });

  it("serie aberta mais de 60 minutos apos o fim da pausa volta a ser a no 1", async () => {
    const first = await openSeries(emptyState(), T0);
    const release = first.opening.next?.pausedUntil as Date;

    // A 5a exclusao cai 1 ms depois de release + 60 min.
    const second = await openSeries(
      first.state,
      at(release, SERIES_RESET_MS + 1 - 4 * SEC),
    );

    expect(second.opening.opensSeries).toBe(true);
    expect(second.opening.seriesNumber).toBe(1);
  });
});

describe("computePurgeAfter", () => {
  it("soma exatamente 30 dias ao momento da exclusao", async () => {
    const { computePurgeAfter } = await import("./lead-deletion-policy");

    const deletedAt = new Date("2026-12-01T12:00:00.000Z");

    expect(computePurgeAfter(deletedAt)).toEqual(new Date("2026-12-31T12:00:00.000Z"));
  });
});

describe("daysUntilPurge em America/Sao_Paulo", () => {
  it("perto da meia-noite conta pelo dia de Brasilia, nao pelo dia UTC", async () => {
    const { daysUntilPurge } = await import("./lead-deletion-policy");

    // now: 21/12 23:30 em Brasilia (22/12 02:30 UTC).
    // purgeAfter: 22/12 00:30 em Brasilia (22/12 03:30 UTC). Pelo calendario de Brasilia faltam 1 dia.
    const now = new Date("2026-12-22T02:30:00.000Z");
    const purgeAfter = new Date("2026-12-22T03:30:00.000Z");

    expect(daysUntilPurge(purgeAfter, now)).toBe(1);
  });

  it("no ultimo dia retorna 0", async () => {
    const { daysUntilPurge } = await import("./lead-deletion-policy");

    // now: 22/12 09:00 em Brasilia. purgeAfter: 22/12 20:30 em Brasilia.
    const now = new Date("2026-12-22T12:00:00.000Z");
    const purgeAfter = new Date("2026-12-22T23:30:00.000Z");

    expect(daysUntilPurge(purgeAfter, now)).toBe(0);
  });

  it("dia 29 restam 1 dia e recem-excluido restam 30", async () => {
    const { daysUntilPurge, computePurgeAfter } = await import("./lead-deletion-policy");

    const deletedAt = new Date("2026-12-01T12:00:00.000Z");
    const purgeAfter = computePurgeAfter(deletedAt);

    expect(daysUntilPurge(purgeAfter, deletedAt)).toBe(30);
    expect(daysUntilPurge(purgeAfter, new Date("2026-12-30T12:00:00.000Z"))).toBe(1);
  });

  it("nunca e negativo quando o prazo ja passou", async () => {
    const { daysUntilPurge } = await import("./lead-deletion-policy");

    const purgeAfter = new Date("2026-12-31T12:00:00.000Z");

    expect(daysUntilPurge(purgeAfter, new Date("2027-01-05T12:00:00.000Z"))).toBe(0);
    expect(daysUntilPurge(purgeAfter, new Date("2026-12-31T12:05:00.000Z"))).toBe(0);
  });
});
