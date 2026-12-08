import { describe, expect, test } from "bun:test";

import {
  canEnterNoShow,
  NO_SHOW_REQUIRES_SCHEDULE_MESSAGE,
  statusAfterScheduleCancel,
} from "./lead-meeting";

describe("regra: No Show exige agendamento", () => {
  test("cancelar o agendamento devolve scheduled e no_show para Nova oportunidade", () => {
    expect(statusAfterScheduleCancel("scheduled")).toBe("new_opportunity");
    expect(statusAfterScheduleCancel("no_show")).toBe("new_opportunity");
  });

  test("cancelar o agendamento não mexe nos demais status", () => {
    for (const status of ["new_opportunity", "pricingRequest", "offerNegotiation", "contract_finalized"]) {
      expect(statusAfterScheduleCancel(status)).toBe(status);
    }
  });

  test("só entra em no_show quem tem agendamento", () => {
    expect(canEnterNoShow({ hasSchedule: true })).toBe(true);
    expect(canEnterNoShow({ hasSchedule: false })).toBe(false);
    expect(NO_SHOW_REQUIRES_SCHEDULE_MESSAGE).toContain("agendamento");
  });
});
