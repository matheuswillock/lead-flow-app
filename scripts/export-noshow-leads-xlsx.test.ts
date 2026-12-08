import { describe, expect, test } from "bun:test";
import * as XLSX from "xlsx";

import { buildWorkbook, noShowLeadsQuery, toExportRow, type NoShowLead } from "./export-noshow-leads-xlsx";

const person = { fullName: "Ana", email: "ana@example.com" };

function makeLead(overrides: Record<string, unknown> = {}): NoShowLead {
  return {
    id: "lead-1",
    name: "Maria",
    status: "no_show",
    currentValue: { toFixed: () => "", toString: () => "1234.50" },
    meetingDate: new Date("2026-12-01T13:00:00.000Z"),
    manager: person,
    assignee: null,
    closer: person,
    creator: null,
    LeadsSchedule: [{
      id: "s-1",
      noShowCount: 2,
      extraGuests: ["a@x.com", "b@x.com"],
      publicShareTokenHash: "segredo",
      inviteDispatchLastPayload: { a: 1 },
    }],
    team: { id: "t-1", name: "Time Alfa", master: person },
    ...overrides,
  } as unknown as NoShowLead;
}

describe("export de leads no-show", () => {
  test("filtra no-show com agendamento e sem leads excluídos", () => {
    expect(noShowLeadsQuery.where).toEqual({ status: "no_show", deletedAt: null });
  });

  test("junta lead, agendamento e time na mesma linha", () => {
    const row = toExportRow(makeLead());
    expect(row["Lead · name"]).toBe("Maria");
    expect(row["Lead · currentValue"]).toBe(1234.5);
    expect(row["Lead · meetingDate"]).toBe("2026-12-01T13:00:00.000Z");
    expect(row["Lead · gestor · email"]).toBe("ana@example.com");
    expect(row["Agendamento · noShowCount"]).toBe(2);
    expect(row["Agendamento · extraGuests"]).toBe("a@x.com; b@x.com");
    expect(row["Time · name"]).toBe("Time Alfa");
    expect(row["Time · dono · nome"]).toBe("Ana");
  });

  test("omite segredo do link público e payload técnico", () => {
    const keys = Object.keys(toExportRow(makeLead()));
    expect(keys.some((key) => key.includes("publicShareTokenHash"))).toBe(false);
    expect(keys.some((key) => key.includes("inviteDispatchLastPayload"))).toBe(false);
  });

  test("lead sem time não quebra e o arquivo tem uma linha por lead", () => {
    const workbook = buildWorkbook([makeLead(), makeLead({ id: "lead-2", team: null })]);
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets["Leads No-show"]);
    expect(rows).toHaveLength(2);
  });

  test("lead sem agendamento é marcado e as colunas de agendamento ficam antes das de time", () => {
    const rows = [makeLead({ id: "sem", LeadsSchedule: [] }), makeLead()];
    expect(toExportRow(rows[0])["Lead · tem agendamento"]).toBe("não");
    expect(toExportRow(rows[1])["Lead · tem agendamento"]).toBe("sim");
    const header = (XLSX.utils.sheet_to_json(buildWorkbook(rows).Sheets["Leads No-show"], { header: 1 })[0] as string[]);
    expect(header.indexOf("Agendamento · id")).toBeLessThan(header.indexOf("Time · id"));
  });
});
