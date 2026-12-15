import { beforeEach, describe, expect, it, mock } from "bun:test";

type FindManyArgs = { where: Record<string, unknown> };

const findManyMock = mock(async (_args: FindManyArgs) => []);
const countMock = mock(async (_args: FindManyArgs) => 0);

mock.module("@/app/api/infra/data/prisma", () => ({
  prisma: {
    lead: {
      findMany: findManyMock,
      count: countMock,
    },
    $transaction: async <T>(ops: Promise<T>[]) => Promise.all(ops),
  },
}));

const { LeadRepository } = await import("./LeadRepository");

describe("LeadRepository.findAllByTeamId — combinação de filtros AND", () => {
  beforeEach(() => {
    findManyMock.mockClear();
    countMock.mockClear();
  });

  it("preserva search junto com janela de calendário e filtros de campos customizados", async () => {
    const start = new Date("2026-12-01T00:00:00Z");
    const end = new Date("2026-12-31T23:59:59Z");

    await new LeadRepository().findAllByTeamId("team-1", {
      search: "Maria",
      calendarWindowStart: start,
      calendarWindowEnd: end,
      customFieldFilters: [
        { definitionId: "def-1", operator: "contains", value: "vip" },
      ],
    });

    const where = findManyMock.mock.calls[0]?.[0].where;
    const andClauses = where?.AND as Record<string, unknown>[] | undefined;
    expect(Array.isArray(andClauses)).toBe(true);
    expect(andClauses).toHaveLength(3);
    expect(andClauses?.[0]).toHaveProperty("OR");
    expect(andClauses?.[1]).toHaveProperty("OR");
    expect(andClauses?.[2]).toHaveProperty("customFieldValues");
  });
});
