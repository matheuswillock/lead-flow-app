import { describe, expect, it } from "bun:test";
import * as XLSX from "xlsx";

// RED: lib/leads/lead-deletion-report.ts ainda nao existe. O import e dinamico
// dentro de cada teste; a falha esperada e "Cannot find module".

const SHEET = "Leads excluídos";
const HEADERS = [
  "Código",
  "Nome",
  "Telefone",
  "E-mail",
  "SDR",
  "Closer",
  "Data da reunião",
  "Link da reunião",
  "Notas",
  "Status",
  "Criado em",
  "Excluído por",
  "Excluído em",
  "Tipo",
  "Lead ID",
];
const COL = { code: 0, name: 1, phone: 2, excludedAt: 12 };

type SnapshotRow = {
  leadId: string;
  leadCode: string;
  name: string;
  phone: string | null;
  email: string | null;
  status: string;
  sdrName: string | null;
  closerName: string | null;
  meetingDate: string | null;
  meetingLink: string | null;
  notes: string | null;
  createdAt: string;
  deletedByName: string;
  deletedAt: string;
  kind: "soft" | "purge";
};

function snapshot(overrides: Partial<SnapshotRow> = {}): SnapshotRow {
  return {
    leadId: "00000000-0000-4000-8000-000000000001",
    leadCode: "LC001",
    name: "Maria Silva",
    phone: "11999990000",
    email: "maria@example.com",
    status: "new_opportunity",
    sdrName: null,
    closerName: null,
    meetingDate: null,
    meetingLink: null,
    notes: null,
    createdAt: "2026-12-01T12:00:00.000Z",
    deletedByName: "Gestora Ana",
    deletedAt: "2026-12-20T12:00:00.000Z",
    kind: "soft",
    ...overrides,
  };
}

async function buildReport(rows: SnapshotRow[]): Promise<Buffer> {
  const { buildLeadDeletionReport } = await import("./lead-deletion-report");
  return buildLeadDeletionReport(rows) as Buffer;
}

function openWorkbook(buffer: Buffer) {
  return XLSX.read(buffer, { type: "buffer" });
}

/** Linhas da aba como matriz, valores crus (strings ficam strings). */
function sheetRows(buffer: Buffer): unknown[][] {
  const workbook = openWorkbook(buffer);
  const sheet = workbook.Sheets[SHEET];
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null }) as unknown[][];
}

describe("buildLeadDeletionReport (Excel de exclusoes)", () => {
  it("cria a aba 'Leads excluídos' com os cabecalhos na ordem da planilha", async () => {
    const buffer = await buildReport([snapshot()]);

    expect(openWorkbook(buffer).SheetNames).toContain(SHEET);
    expect(sheetRows(buffer)[0]).toEqual(HEADERS);
  });

  it("tem uma linha por lead, alem do cabecalho", async () => {
    const buffer = await buildReport([
      snapshot({ leadId: "00000000-0000-4000-8000-000000000001", leadCode: "LC001" }),
      snapshot({ leadId: "00000000-0000-4000-8000-000000000002", leadCode: "LC002" }),
      snapshot({ leadId: "00000000-0000-4000-8000-000000000003", leadCode: "LC003" }),
    ]);

    const rows = sheetRows(buffer);
    expect(rows).toHaveLength(4);
    expect(rows.slice(1).map((row) => row[COL.code])).toEqual(["LC001", "LC002", "LC003"]);
  });

  it("telefone e sempre texto: preserva +55 e zeros a esquerda", async () => {
    const buffer = await buildReport([
      snapshot({ leadCode: "LC010", phone: "+5511999990000" }),
      snapshot({ leadCode: "LC011", phone: "01199990000", leadId: "00000000-0000-4000-8000-000000000002" }),
    ]);

    const workbook = openWorkbook(buffer);
    const sheet = workbook.Sheets[SHEET]!;
    expect(sheet["C2"]?.t).toBe("s");
    expect(sheet["C2"]?.v).toBe("+5511999990000");
    expect(sheet["C3"]?.t).toBe("s");
    expect(sheet["C3"]?.v).toBe("01199990000");
  });

  it("preserva acentos e cedilha no nome", async () => {
    const buffer = await buildReport([snapshot({ name: "José Ação Ñandú" })]);

    expect(sheetRows(buffer)[1]?.[COL.name]).toBe("José Ação Ñandú");
  });

  it("data de exclusao em Brasilia: 22/12 02:30 UTC vira 21/12 23:30", async () => {
    const buffer = await buildReport([snapshot({ deletedAt: "2026-12-22T02:30:00.000Z" })]);

    const shown = String(sheetRows(buffer)[1]?.[COL.excludedAt]);
    expect(shown).toContain("21/12/2026");
    expect(shown).toContain("23:30");
    expect(shown).not.toContain("22/12/2026");
  });

  it("nota maior que o limite de celula do Excel e cortada, sem impedir a planilha", async () => {
    const buffer = await buildReport([snapshot({ notes: "n".repeat(40_000) })]);

    const notes = String(sheetRows(buffer)[1]?.[8]);
    expect(notes.length).toBeLessThanOrEqual(32_767);
    expect(notes.endsWith("[texto cortado]")).toBe(true);
  });

  it("neutraliza texto iniciado por = + - @ TAB e CR com apostrofo", async () => {
    const dangerous = ["=HYPERLINK(\"http://x\")", "+ação", "-SOMA(A1)", "@x", "\tTAB", "\rCR"];
    const buffer = await buildReport(
      dangerous.map((name, index) =>
        snapshot({
          leadId: `00000000-0000-4000-8000-00000000010${index}`,
          leadCode: `LCN${index}`,
          name,
        }),
      ),
    );

    const rows = sheetRows(buffer).slice(1);
    dangerous.forEach((original, index) => {
      const cell = String(rows[index]?.[COL.name]);
      expect(cell.startsWith("'")).toBe(true);
      expect(cell.slice(1)).toBe(original);
    });
  });
});
