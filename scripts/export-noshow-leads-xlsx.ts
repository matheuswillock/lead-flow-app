#!/usr/bin/env tsx
/* eslint-disable no-console */
/**
 * Exporta para Excel os leads com agendamento que estão marcados como No-show.
 * Somente leitura: um findMany, nenhuma escrita.
 *
 * Uso: bun scripts/export-noshow-leads-xlsx.ts [caminho.xlsx]
 * Saída padrão: tmp/leads-noshow-<data>.xlsx (tmp/ é ignorado pelo git; o arquivo tem PII).
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { PrismaClient, type Prisma } from "@prisma/client";
import * as XLSX from "xlsx";

/** Colunas que não agregam ao relatório: segredo de link público e payload técnico. */
const OMITTED_FIELDS = new Set(["publicShareTokenHash", "inviteDispatchLastPayload"]);

export const noShowLeadsQuery = {
  // Inclui no-show sem registro de agendamento (a regra não é garantida pelo sistema); a coluna "tem agendamento" separa.
  where: { status: "no_show", deletedAt: null },
  orderBy: [{ teamId: "asc" }, { meetingDate: "asc" }],
  include: {
    LeadsSchedule: true,
    team: { include: { master: { select: { fullName: true, email: true } } } },
    manager: { select: { fullName: true, email: true } },
    assignee: { select: { fullName: true, email: true } },
    closer: { select: { fullName: true, email: true } },
    creator: { select: { fullName: true, email: true } },
  },
} satisfies Prisma.LeadFindManyArgs;

export type NoShowLead = Prisma.LeadGetPayload<typeof noShowLeadsQuery>;

type Cell = string | number | boolean | null;
type Row = Record<string, Cell>;

function toCell(value: unknown): Cell {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.join("; ");
  if (typeof value === "object") {
    // Decimal do Prisma serializa como string numérica; Json vira texto.
    const text = String(value);
    return text === "[object Object]" ? JSON.stringify(value) : Number(text);
  }
  return value as Cell;
}

/** Achata os campos escalares de um registro, prefixando o nome da coluna. */
function scalars(prefix: string, record: object | null | undefined): Row {
  const row: Row = {};
  for (const [key, value] of Object.entries(record ?? {})) {
    const isRelation = value !== null && typeof value === "object" && !(value instanceof Date)
      && !Array.isArray(value) && !("toFixed" in value);
    if (OMITTED_FIELDS.has(key) || isRelation) continue;
    row[`${prefix} · ${key}`] = toCell(value);
  }
  return row;
}

function person(prefix: string, profile: { fullName: string | null; email: string } | null): Row {
  return { [`${prefix} · nome`]: profile?.fullName ?? null, [`${prefix} · email`]: profile?.email ?? null };
}

/** Uma linha por lead: dados do lead, do agendamento e do time lado a lado. */
export function toExportRow(lead: NoShowLead): Row {
  const { LeadsSchedule, team, manager, assignee, closer, creator, ...leadScalars } = lead;
  return {
    "Lead · tem agendamento": LeadsSchedule.length > 0 ? "sim" : "não",
    ...scalars("Lead", leadScalars),
    ...person("Lead · gestor", manager),
    ...person("Lead · responsável", assignee),
    ...person("Lead · closer", closer),
    ...person("Lead · criado por", creator),
    ...scalars("Agendamento", LeadsSchedule[0]),
    ...scalars("Time", team),
    ...person("Time · dono", team?.master ?? null),
  };
}

export function buildWorkbook(leads: NoShowLead[]): XLSX.WorkBook {
  const rows = leads.map(toExportRow);
  // Os leads podem ter colunas diferentes (time nulo); une os cabeçalhos para manter a ordem.
  // Leads sem agendamento não têm as colunas "Agendamento"; ordena por grupo para elas não irem ao fim.
  const group = (name: string) => (name.startsWith("Agendamento") ? 1 : name.startsWith("Time") ? 2 : 0);
  const header = [...new Set(rows.flatMap((row) => Object.keys(row)))].sort((a, b) => group(a) - group(b));
  const sheet = XLSX.utils.json_to_sheet(rows, { header });
  sheet["!cols"] = header.map((name) => ({ wch: Math.min(Math.max(name.length + 2, 14), 40) }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Leads No-show");
  return workbook;
}

export async function exportNoShowLeads(prisma: PrismaClient, outputPath: string): Promise<number> {
  const leads = await prisma.lead.findMany(noShowLeadsQuery);
  mkdirSync(dirname(outputPath), { recursive: true });
  XLSX.writeFile(buildWorkbook(leads), outputPath);
  return leads.length;
}

if (import.meta.main) {
  const output = process.argv[2] ?? `tmp/leads-noshow-${new Date().toISOString().slice(0, 10)}.xlsx`;
  const prisma = new PrismaClient();
  exportNoShowLeads(prisma, output)
    .then((count) => console.log(`${count} leads exportados para ${output}`))
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
