import { describe, expect, it } from "bun:test";
import { formatIsoDate, formatMonthShort, parseDecimalInput, toDecimalInput } from "./format";

describe("formatação das comissões", () => {
  it("lê valor em reais nos formatos que o gestor digita", () => {
    expect(parseDecimalInput("1.500,50")).toBe(1500.5);
    expect(parseDecimalInput("1500.5")).toBe(1500.5);
    expect(parseDecimalInput("280")).toBe(280);
    expect(Number.isNaN(parseDecimalInput(""))).toBe(true);
    expect(Number.isNaN(parseDecimalInput("abc"))).toBe(true);
  });

  it("volta o número para o campo com vírgula", () => {
    expect(toDecimalInput(12.5)).toBe("12,5");
    expect(toDecimalInput(null)).toBe("");
  });

  it("mostra mês e data no padrão brasileiro", () => {
    expect(formatMonthShort("2027-01")).toBe("jan/27");
    expect(formatIsoDate("2026-11-10")).toBe("10/11/2026");
  });
});
