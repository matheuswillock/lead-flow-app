import { randomUUID } from "crypto";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import {
  PERMISSION_DENIED,
  addMember,
  asRole,
  captureError,
  cleanupLeadDeletionFixtures,
  loadPrisma,
  makeActor,
  makeBackofficeLead,
  makeLead,
  makeTeam,
  seedAuditRow,
  type DbRole,
  type Tx,
} from "./support";

/**
 * RLS e grants: anon, operador e gerente (role authenticated) não leem, inserem, alteram nem apagam
 * direto em corretor_studio_leads, backoffice_leads e corretor_studio_audit_logs. TRUNCATE na
 * auditoria não é concedido. Atividades de lead são visíveis só para o próprio time.
 *
 * "Negado" = erro de permissão, ou zero linhas visíveis/afetadas com o estado do banco inalterado.
 * Um erro que não seja de permissão falha o teste.
 *
 * RED: hoje as tabelas têm privilégios padrão do Supabase (ALL para anon/authenticated) e as policies
 * permitem operações que deveriam ser negadas.
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
const prisma = await loadPrisma();

const ctx = {
  teamA: "",
  teamB: "",
  managerId: "",
  managerSid: "",
  operatorSid: "",
  leadA: "",
  leadB: "",
  activityA: "",
  activityB: "",
};

beforeAll(async () => {
  const master = await makeActor("rls-master");
  ctx.teamA = await makeTeam(master.id, "RLS time A");
  ctx.teamB = await makeTeam(master.id, "RLS time B");

  const manager = await makeActor("rls-gerente");
  const operator = await makeActor("rls-operador");
  ctx.managerId = manager.id;
  ctx.managerSid = manager.supabaseId;
  ctx.operatorSid = operator.supabaseId;
  await addMember(ctx.teamA, manager.id, "manager", []);
  await addMember(ctx.teamA, operator.id, "operator", ["SDR"]);

  ctx.leadA = await makeLead(ctx.teamA, manager.id, "RLS lead A");
  ctx.leadB = await makeLead(ctx.teamB, master.id, "RLS lead B");
  ctx.activityA = (
    await prisma.leadActivity.create({
      data: { leadId: ctx.leadA, type: "note", body: "RLS atividade A", createdBy: manager.id },
      select: { id: true },
    })
  ).id;
  ctx.activityB = (
    await prisma.leadActivity.create({
      data: { leadId: ctx.leadB, type: "note", body: "RLS atividade B", createdBy: master.id },
      select: { id: true },
    })
  ).id;
});

afterAll(() => cleanupLeadDeletionFixtures());

type Op = "SELECT" | "INSERT" | "UPDATE" | "DELETE";
type Statement = { sql: string; params: unknown[] };
type TableSpec = {
  name: string;
  target: () => Promise<string>;
  snapshot: { sql: string; params: () => unknown[] };
  statements: Record<Op, (target: string) => Statement>;
};

const TABLES: TableSpec[] = [
  {
    name: "corretor_studio_leads",
    target: () => makeLead(ctx.teamA, ctx.managerId, "RLS alvo"),
    snapshot: {
      sql: `SELECT count(*)::text || '|' || coalesce(string_agg(id::text || ':' || name, ',' ORDER BY id), '') AS s
              FROM corretor_studio_leads WHERE "teamId" = $1::uuid`,
      params: () => [ctx.teamA],
    },
    statements: {
      SELECT: () => ({ sql: `SELECT id FROM corretor_studio_leads WHERE "teamId" = $1::uuid`, params: [ctx.teamA] }),
      INSERT: () => ({
        sql: `INSERT INTO corretor_studio_leads (id, "leadCode", "managerId", "teamId", name, "updatedAt")
              VALUES (gen_random_uuid(), $1, $2::uuid, $3::uuid, 'RLS insert', now())`,
        params: [`RLS-${randomUUID()}`, ctx.managerId, ctx.teamA],
      }),
      UPDATE: (target) => ({ sql: `UPDATE corretor_studio_leads SET name = 'RLS update' WHERE id = $1::uuid`, params: [target] }),
      DELETE: (target) => ({ sql: `DELETE FROM corretor_studio_leads WHERE id = $1::uuid`, params: [target] }),
    },
  },
  {
    name: "backoffice_leads",
    target: () => makeBackofficeLead("RLS-BO alvo"),
    snapshot: {
      sql: `SELECT count(*)::text || '|' || coalesce(string_agg(id::text || ':' || name, ',' ORDER BY id), '') AS s
              FROM backoffice_leads WHERE name LIKE 'RLS-%'`,
      params: () => [],
    },
    statements: {
      SELECT: () => ({ sql: `SELECT id FROM backoffice_leads WHERE name LIKE 'RLS-%'`, params: [] }),
      INSERT: () => ({
        sql: `INSERT INTO backoffice_leads (id, name, "updatedAt") VALUES (gen_random_uuid(), 'RLS-INSERT', now())`,
        params: [],
      }),
      UPDATE: (target) => ({ sql: `UPDATE backoffice_leads SET name = 'RLS-UPDATE' WHERE id = $1::uuid`, params: [target] }),
      DELETE: (target) => ({ sql: `DELETE FROM backoffice_leads WHERE id = $1::uuid`, params: [target] }),
    },
  },
  {
    name: "corretor_studio_audit_logs",
    target: () => seedAuditRow(ctx.leadA),
    snapshot: {
      sql: `SELECT count(*)::text || '|' || coalesce(string_agg(id::text || ':' || metadata::text, ',' ORDER BY id::text), '') AS s
              FROM corretor_studio_audit_logs WHERE "entityId" = $1::uuid`,
      params: () => [ctx.leadA],
    },
    statements: {
      SELECT: () => ({ sql: `SELECT id FROM corretor_studio_audit_logs WHERE "entityId" = $1::uuid`, params: [ctx.leadA] }),
      INSERT: () => ({
        sql: `INSERT INTO corretor_studio_audit_logs (id, "entityType", "entityId", action, metadata, "createdAt")
              VALUES (gen_random_uuid(), 'LEAD', $1::uuid, 'CREATE', '{"event":"RLS-INSERT"}'::jsonb, now())`,
        params: [ctx.leadA],
      }),
      UPDATE: (target) => ({
        sql: `UPDATE corretor_studio_audit_logs SET metadata = '{"event":"RLS-UPDATE"}'::jsonb WHERE id = $1::uuid`,
        params: [target],
      }),
      DELETE: (target) => ({ sql: `DELETE FROM corretor_studio_audit_logs WHERE id = $1::uuid`, params: [target] }),
    },
  },
];

type Subject = { label: string; role: DbRole; supabaseId: () => string | null };
const SUBJECTS: Subject[] = [
  { label: "anon", role: "anon", supabaseId: () => null },
  { label: "operador", role: "authenticated", supabaseId: () => ctx.operatorSid },
  { label: "gerente", role: "authenticated", supabaseId: () => ctx.managerSid },
];

const OPS: Op[] = ["SELECT", "INSERT", "UPDATE", "DELETE"];

async function snapshotOf(table: TableSpec): Promise<string> {
  const rows = await prisma.$queryRawUnsafe<Array<{ s: string }>>(table.snapshot.sql, ...table.snapshot.params());
  return rows[0]?.s ?? "";
}

/** Executa como o papel. SELECT devolve as linhas visíveis; DML devolve as linhas afetadas. */
async function runAs(tx: Tx, op: Op, statement: Statement): Promise<number> {
  if (op === "SELECT") {
    const rows = await tx.$queryRawUnsafe<unknown[]>(statement.sql, ...statement.params);
    return rows.length;
  }
  return tx.$executeRawUnsafe(statement.sql, ...statement.params);
}

describe("RLS e grants — acesso direto negado para anon e authenticated", () => {
  for (const table of TABLES) {
    for (const subject of SUBJECTS) {
      for (const op of OPS) {
        it(`${subject.label}: ${op} em ${table.name} é negado`, async () => {
          const target = op === "UPDATE" || op === "DELETE" ? await table.target() : "";
          const statement = table.statements[op](target);
          const before = await snapshotOf(table);

          let affected = 0;
          const error = await captureError(async () => {
            affected = await asRole(subject.role, subject.supabaseId(), (tx) => runAs(tx, op, statement));
          });

          if (error) expect(error.message, `erro inesperado em ${op}`).toMatch(PERMISSION_DENIED);
          expect(affected, `${subject.label} viu ou alterou linhas de ${table.name} via ${op}`).toBe(0);
          expect(await snapshotOf(table), `${subject.label} alterou o estado de ${table.name} via ${op}`).toBe(before);
        });
      }
    }
  }

  it("TRUNCATE na auditoria não é concedido a anon nem a authenticated", async () => {
    const rows = await prisma.$queryRawUnsafe<Array<{ role: string; granted: boolean }>>(
      `SELECT r.role, has_table_privilege(r.role, 'corretor_studio_audit_logs', 'TRUNCATE') AS granted
         FROM (VALUES ('anon'), ('authenticated')) AS r(role)`,
    );
    expect(rows.filter((row) => row.granted).map((row) => row.role)).toEqual([]);
  });
});

describe("RLS — atividades de lead seguem o time", () => {
  const members: Array<{ label: string; supabaseId: () => string }> = [
    { label: "operador", supabaseId: () => ctx.operatorSid },
    { label: "gerente", supabaseId: () => ctx.managerSid },
  ];

  for (const member of members) {
    it(`${member.label} (membro do time) enxerga as atividades dos leads do próprio time e nenhuma de outro time`, async () => {
      const rows = await asRole("authenticated", member.supabaseId(), (tx) =>
        tx.$queryRawUnsafe<Array<{ id: string; leadId: string }>>(
          `SELECT id::text AS id, "leadId"::text AS "leadId"
             FROM corretor_studio_lead_activities
            WHERE "leadId" IN ($1::uuid, $2::uuid)`,
          ctx.leadA,
          ctx.leadB,
        ),
      );

      expect(rows.map((row) => row.id)).toContain(ctx.activityA);
      expect(rows.map((row) => row.id)).not.toContain(ctx.activityB);
    });
  }
});

describe("RLS — controle: auth.uid() reflete as claims de asRole", () => {
  it("authenticated: auth.uid() é exatamente o supabaseId informado", async () => {
    const uid = await asRole("authenticated", ctx.managerSid, (tx) =>
      tx.$queryRawUnsafe<Array<{ uid: string | null }>>("SELECT auth.uid()::text AS uid"),
    );
    expect(uid[0]?.uid).toBe(ctx.managerSid);
  });

  it("anon: auth.uid() é nulo", async () => {
    const uid = await asRole("anon", null, (tx) =>
      tx.$queryRawUnsafe<Array<{ uid: string | null }>>("SELECT auth.uid()::text AS uid"),
    );
    expect(uid[0]?.uid ?? null).toBeNull();
  });
});

/** Grants e RLS da tabela: privilégios de anon/authenticated e se a RLS está ligada. */
async function grantsOf(table: string): Promise<{ rls: boolean | undefined; granted: string }> {
  const rows = await prisma.$queryRawUnsafe<Array<{ rls: boolean; granted: string }>>(
    `SELECT c.relrowsecurity AS rls,
            COALESCE((
              SELECT string_agg(r.role || ':' || p.priv, ',' ORDER BY r.role, p.priv)
                FROM (VALUES ('anon'), ('authenticated')) AS r(role)
               CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) AS p(priv)
               WHERE has_table_privilege(r.role, $1, p.priv)
            ), '') AS granted
       FROM pg_class c
      WHERE c.oid = to_regclass($1)`,
    table,
  );
  return { rls: rows[0]?.rls, granted: rows[0]?.granted ?? "" };
}

describe("grants — tabelas de lead sem acesso direto para anon e authenticated", () => {
  const LOCKED_TABLES = [
    "corretor_studio_leads",
    "backoffice_leads",
    "corretor_studio_leads_schedule",
    "corretor_studio_lead_finalized_holders",
    "corretor_studio_lead_finalized_dependents",
    "corretor_studio_lead_proposal_reviews",
    "corretor_studio_lead_required_documents",
    "corretor_studio_task_assignees",
    "backoffice_leads_schedule",
    "backoffice_lead_offers",
    "corretor_studio_lead_finalized",
    "corretor_studio_lead_portfolio",
    "corretor_studio_lead_transfers",
    "corretor_studio_lead_tags",
    "corretor_studio_lead_tag_assignments",
    "corretor_studio_lead_attachments",
    "corretor_studio_lead_custom_field_values",
    "corretor_studio_lead_document_requests",
    "corretor_studio_lead_document_request_items",
    "corretor_studio_tasks",
    "corretor_studio_lead_file_purges",
    "corretor_studio_public_schedule_rsvp_links",
    "corretor_studio_public_schedule_event_outbox",
  ];

  for (const table of LOCKED_TABLES) {
    it(`${table}: RLS ligado e nenhum privilégio para anon nem authenticated`, async () => {
      const { rls, granted } = await grantsOf(table);
      expect(rls, `RLS desligado em ${table}`).toBe(true);
      expect(granted).toBe("");
    });
  }
});

describe("grants — atividades e reações: só SELECT, e só para authenticated", () => {
  for (const table of ["corretor_studio_lead_activities", "corretor_studio_lead_activity_reactions"]) {
    it(`${table}: RLS ligado; anon sem nada; authenticated só SELECT`, async () => {
      const { rls, granted } = await grantsOf(table);
      expect(rls, `RLS desligado em ${table}`).toBe(true);
      expect(granted).toBe("authenticated:SELECT");
    });
  }
});
