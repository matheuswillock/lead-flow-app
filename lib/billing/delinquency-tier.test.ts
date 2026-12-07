import { describe, expect, it } from "bun:test";
import {
  DELINQUENCY_CRM_ONLY_AFTER_DAYS,
  resolveEffectiveNextDueDate,
  resolveGraceNotice,
  resolveGraceRemainingDays,
} from "./delinquency-tier";

const NOW = new Date("2026-09-17T12:00:00.000Z");

function daysAgo(days: number): Date {
  return new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);
}

describe("resolveEffectiveNextDueDate — dessincronia Profile × ProfileSubscription (achado codex P1 PR #1198)", () => {
  const older = new Date("2026-08-01T00:00:00.000Z");
  const newer = new Date("2026-09-15T00:00:00.000Z");

  it("ProfileSubscription nula → usa a data do Profile (webhook só atualiza lá)", () => {
    expect(resolveEffectiveNextDueDate(null, newer)).toEqual(newer);
  });

  it("Profile nula → usa a da ProfileSubscription", () => {
    expect(resolveEffectiveNextDueDate(newer, null)).toEqual(newer);
  });

  it("ProfileSubscription velha e Profile fresca → a data é sempre contada a partir da mais antiga", () => {
    expect(resolveEffectiveNextDueDate(older, newer)).toEqual(older);
  });

  it("ProfileSubscription fresca e Profile velha → também vale a mais antiga", () => {
    expect(resolveEffectiveNextDueDate(newer, older)).toEqual(older);
  });

  it("datas iguais → a mesma data", () => {
    expect(resolveEffectiveNextDueDate(older, new Date(older))).toEqual(older);
  });

  it("ambas nulas → null (sem evidência, sem punição)", () => {
    expect(resolveEffectiveNextDueDate(null, null)).toBeNull();
  });
});

describe("resolveGraceNotice", () => {
  const pastDue = (daysLate: number) => ({
    subscriptionStatus: "past_due",
    subscriptionNextDueDate: daysAgo(daysLate),
    now: NOW,
  });

  it("dias 0 a 3 de atraso → aviso do início da carência", () => {
    for (const days of [0, 1, 2, 3]) {
      expect(resolveGraceNotice(pastDue(days))).toBe("grace_started");
    }
  });

  it("dia 4 (último antes do somente leitura) → aviso do último dia", () => {
    expect(resolveGraceNotice(pastDue(DELINQUENCY_CRM_ONLY_AFTER_DAYS - 1))).toBe("grace_last_day");
  });

  it("a partir do dia 5 a carência acabou → nenhum aviso de carência", () => {
    expect(resolveGraceNotice(pastDue(DELINQUENCY_CRM_ONLY_AFTER_DAYS))).toBeNull();
    expect(resolveGraceNotice(pastDue(20))).toBeNull();
  });

  it("resolveGraceRemainingDays devolve a contagem regressiva diária (4..1 e 0 no último dia)", () => {
    expect(resolveGraceRemainingDays(pastDue(1))).toBe(4);
    expect(resolveGraceRemainingDays(pastDue(2))).toBe(3);
    expect(resolveGraceRemainingDays(pastDue(3))).toBe(2);
    expect(resolveGraceRemainingDays(pastDue(4))).toBe(0);
    expect(resolveGraceRemainingDays(pastDue(5))).toBeNull();
  });

  it("vencimento no futuro, status diferente de past_due, sem data ou vitalício → nenhum aviso", () => {
    expect(resolveGraceNotice({ subscriptionStatus: "past_due", subscriptionNextDueDate: daysAgo(-2), now: NOW })).toBeNull();
    expect(resolveGraceNotice({ subscriptionStatus: "active", subscriptionNextDueDate: daysAgo(1), now: NOW })).toBeNull();
    expect(resolveGraceNotice({ subscriptionStatus: "past_due", subscriptionNextDueDate: null, now: NOW })).toBeNull();
    expect(resolveGraceNotice({ ...pastDue(1), hasPermanentSubscription: true })).toBeNull();
  });
});
