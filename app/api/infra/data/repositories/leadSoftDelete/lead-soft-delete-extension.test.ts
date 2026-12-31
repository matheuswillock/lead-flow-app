import { describe, expect, it } from "bun:test";
import {
  whereMentionsField,
  whereMentionsRelationField,
  withLiveParentLead,
  withLiveRows,
} from "./lead-soft-delete-extension";

describe("whereMentionsField", () => {
  it("reconhece deletedAt no próprio nível, mesmo com null", () => {
    expect(whereMentionsField({ deletedAt: null }, "deletedAt")).toBe(true);
    expect(whereMentionsField({ deletedAt: { not: null } }, "deletedAt")).toBe(true);
  });

  it("reconhece deletedAt dentro de AND, OR e NOT, em objeto ou lista", () => {
    expect(whereMentionsField({ AND: [{ teamId: "t" }, { deletedAt: null }] }, "deletedAt")).toBe(true);
    expect(whereMentionsField({ OR: [{ deletedAt: { not: null } }] }, "deletedAt")).toBe(true);
    expect(whereMentionsField({ NOT: { deletedAt: null } }, "deletedAt")).toBe(true);
    expect(whereMentionsField({ NOT: [{ deletedAt: null }] }, "deletedAt")).toBe(true);
  });

  it("ignora deletedAt com valor undefined e campos sem relação com ele", () => {
    expect(whereMentionsField({ deletedAt: undefined, teamId: "t" }, "deletedAt")).toBe(false);
    expect(whereMentionsField({ teamId: "t" }, "deletedAt")).toBe(false);
    expect(whereMentionsField(undefined, "deletedAt")).toBe(false);
  });

  it("não desce em filtros de relação: deletedAt de outro model não é opt-in", () => {
    expect(whereMentionsField({ lead: { deletedAt: null } }, "deletedAt")).toBe(false);
  });
});

describe("withLiveRows", () => {
  it("sem where, devolve só deletedAt nulo", () => {
    expect<unknown>(withLiveRows(undefined)).toEqual({ deletedAt: null });
  });

  it("preserva os filtros existentes e acrescenta deletedAt nulo", () => {
    expect<unknown>(withLiveRows({ teamId: "t1", status: "scheduled" })).toEqual({
      teamId: "t1",
      status: "scheduled",
      deletedAt: null,
    });
  });

  it("não injeta quando o where já fala de deletedAt (restauração e purga enxergam a lixeira)", () => {
    const explicit = { id: "x", deletedAt: { not: null } };
    expect<unknown>(withLiveRows(explicit)).toBe(explicit);
    const inOr = { OR: [{ deletedAt: null }, { teamId: "t" }] };
    expect<unknown>(withLiveRows(inOr)).toBe(inOr);
  });

  it("injeta mesmo com AND/OR que não falam de deletedAt, sem perder nenhum deles", () => {
    expect<unknown>(withLiveRows({ OR: [{ name: "a" }, { name: "b" }] })).toEqual({
      OR: [{ name: "a" }, { name: "b" }],
      deletedAt: null,
    });
  });
});

describe("whereMentionsRelationField", () => {
  it("reconhece deletedAt dentro do filtro da relação, direto, em is/isNot e em AND", () => {
    expect(whereMentionsRelationField({ lead: { deletedAt: null } }, "lead", "deletedAt")).toBe(true);
    expect(whereMentionsRelationField({ lead: { is: { deletedAt: null } } }, "lead", "deletedAt")).toBe(true);
    expect(whereMentionsRelationField({ lead: { isNot: { deletedAt: null } } }, "lead", "deletedAt")).toBe(true);
    expect(whereMentionsRelationField({ AND: [{ lead: { deletedAt: null } }] }, "lead", "deletedAt")).toBe(true);
  });

  it("não confunde com outra relação nem com o deletedAt do próprio registro", () => {
    expect(whereMentionsRelationField({ lead: { teamId: "t" } }, "lead", "deletedAt")).toBe(false);
    expect(whereMentionsRelationField({ deletedAt: null }, "lead", "deletedAt")).toBe(false);
  });
});

describe("withLiveParentLead", () => {
  const liveLead = { lead: { deletedAt: null } };

  it("sem where, devolve só o filtro do lead pai ativo", () => {
    expect<unknown>(withLiveParentLead(undefined)).toEqual({ AND: [liveLead] });
  });

  it("preserva o filtro de lead já existente e acrescenta o do lead ativo por AND", () => {
    const existing = { lead: { teamId: "t1" }, date: "x" };
    expect<unknown>(withLiveParentLead(existing)).toEqual({
      lead: { teamId: "t1" },
      date: "x",
      AND: [liveLead],
    });
  });

  it("concatena com um AND existente, em lista ou em objeto", () => {
    expect<unknown>(withLiveParentLead({ AND: [{ id: "a" }] })).toEqual({ AND: [{ id: "a" }, liveLead] });
    expect<unknown>(withLiveParentLead({ AND: { id: "a" } })).toEqual({ AND: [{ id: "a" }, liveLead] });
  });

  it("não injeta quando o filtro do lead já fala de deletedAt", () => {
    const explicit = { lead: { deletedAt: { not: null } } };
    expect<unknown>(withLiveParentLead(explicit)).toBe(explicit);
  });
});
