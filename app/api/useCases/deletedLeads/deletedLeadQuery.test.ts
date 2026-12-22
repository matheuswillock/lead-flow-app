import { describe, expect, it } from "bun:test";
import {
  addDays,
  backofficeLeadKinds,
  deletedLeadListParamsSchema,
  readDeletedLeadParams,
  saoPauloDay,
  saoPauloDayStart,
  toDeletedLeadListQuery,
} from "./deletedLeadQuery";

const TEAM_SCOPE = { kind: "team", teamId: "11111111-1111-4111-8111-111111111111" } as const;
const NOW = new Date("2026-12-22T15:00:00.000Z"); // 12:00 em São Paulo

describe("deletedLeadListParamsSchema", () => {
  it("aceita os tamanhos de página do contrato", () => {
    for (const size of ["10", "25", "50", "100"]) {
      expect(deletedLeadListParamsSchema.safeParse({ pageSize: size }).success).toBe(true);
    }
  });

  it("recusa tamanho de página fora de 10/25/50/100", () => {
    for (const size of ["15", "0", "101", "abc"]) {
      expect(deletedLeadListParamsSchema.safeParse({ pageSize: size }).success).toBe(false);
    }
  });

  it("recusa data que não existe e período invertido", () => {
    expect(deletedLeadListParamsSchema.safeParse({ from: "2026-02-30" }).success).toBe(false);
    expect(deletedLeadListParamsSchema.safeParse({ from: "2026-12-22", to: "2026-12-21" }).success).toBe(false);
  });

  it("recusa ordenação e origem fora do contrato", () => {
    expect(deletedLeadListParamsSchema.safeParse({ sort: "nome" }).success).toBe(false);
    expect(deletedLeadListParamsSchema.safeParse({ source: "desconhecida" }).success).toBe(false);
  });

  it("recusa id de usuário que não é UUID", () => {
    expect(deletedLeadListParamsSchema.safeParse({ deletedBy: "abc" }).success).toBe(false);
  });
});

describe("readDeletedLeadParams", () => {
  it("descarta parâmetros vazios antes da validação", () => {
    const params = readDeletedLeadParams(new URLSearchParams("q=&from=&pageSize=25"));
    expect(params).toEqual({ pageSize: "25" });
  });
});

describe("toDeletedLeadListQuery", () => {
  it("usa os padrões: página 1, 25 por página, mais recentes primeiro", () => {
    const parsed = deletedLeadListParamsSchema.parse({});
    const query = toDeletedLeadListQuery(parsed, TEAM_SCOPE, NOW);
    expect(query).toMatchObject({ page: 1, pageSize: 25, sort: "deletedAt", dir: "desc", from: null, toExclusive: null });
  });

  it("o último dia do filtro entra inteiro (limite exclusivo no dia seguinte, horário de São Paulo)", () => {
    const parsed = deletedLeadListParamsSchema.parse({ from: "2026-12-01", to: "2026-12-22" });
    const query = toDeletedLeadListQuery(parsed, TEAM_SCOPE, NOW);
    expect(query.from?.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(query.toExclusive?.toISOString()).toBe("2026-12-23T03:00:00.000Z");
  });

  it("'expira em N dias' conta dias de calendário de São Paulo", () => {
    const parsed = deletedLeadListParamsSchema.parse({ expiresInDays: "0" });
    const query = toDeletedLeadListQuery(parsed, TEAM_SCOPE, NOW);
    // Purga antes do início de amanhã (SP): cobre "expira hoje".
    expect(query.purgeBefore?.toISOString()).toBe("2026-12-23T03:00:00.000Z");
  });
});

describe("datas de São Paulo", () => {
  it("saoPauloDay usa o dia de calendário local, não o UTC", () => {
    expect(saoPauloDay(new Date("2026-12-23T02:30:00.000Z"))).toBe("2026-12-22");
  });

  it("saoPauloDayStart e addDays cruzam o mês corretamente", () => {
    expect(saoPauloDayStart("2026-12-31").toISOString()).toBe("2026-12-31T03:00:00.000Z");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("backofficeLeadKinds", () => {
  it("sem parâmetro, mostra os dois tipos", () => {
    expect(backofficeLeadKinds(undefined)).toEqual(["studio", "backoffice"]);
    expect(backofficeLeadKinds("all")).toEqual(["studio", "backoffice"]);
    expect(backofficeLeadKinds("studio")).toEqual(["studio"]);
    expect(backofficeLeadKinds("backoffice")).toEqual(["backoffice"]);
  });
});
