import { afterAll } from "bun:test";
import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess";

/**
 * Fixtures e helpers dos testes de exclusão de leads (Postgres real, sem mocks de banco).
 *
 * Os testes desta pasta são RED: falham enquanto a correção não existe. Por isso:
 * - colunas e tabelas novas são lidas por SQL puro (`to_jsonb`), porque o Prisma Client ainda não as conhece;
 * - módulos que ainda não existem são importados dentro de cada teste, nunca no topo do arquivo;
 * - nada aqui engole erro: `captureError` devolve o erro para o teste afirmar o conteúdo dele.
 *
 * Gate: LEAD_DELETION_INTEGRATION_TEST=1 e DATABASE_URL apontando para host local. Sem isso o arquivo
 * falha ao carregar, em vez de passar em silêncio.
 */

export const LEAD_DELETION_GATE = "LEAD_DELETION_INTEGRATION_TEST";
export const LEAD_RETENTION_DAYS = 30;
export const DAY_MS = 86_400_000;

export const PERMISSION_DENIED = /42501|permission denied|row-level security/i;

type Db = typeof import("@/app/api/infra/data/prisma").prisma;
export type Tx = Prisma.TransactionClient;

let db: Db | null = null;

/**
 * Com `bun test --isolate` cada arquivo abre o próprio pool, e o processo é um só. Sem fechar, os pools
 * se acumulam e passam do max_connections=50 do Postgres da CI.
 */
async function closePool(): Promise<void> {
  await db?.$disconnect();
}

afterAll(closePool);

function assertLeadDeletionGate(): void {
  const url = process.env.DATABASE_URL ?? "";
  if (process.env[LEAD_DELETION_GATE] !== "1" || url === "") {
    throw new Error(
      `[lead-deletion] defina ${LEAD_DELETION_GATE}=1 e DATABASE_URL. Rode: bun run test:integration:lead-deletion:local`,
    );
  }
  if (!/@(127\.0\.0\.1|localhost|host\.docker\.internal)[:/]/.test(url)) {
    throw new Error("[lead-deletion] abortado: DATABASE_URL não é local. Estes testes escrevem no banco.");
  }
}

/** Carrega o Prisma só depois do gate, para que um `bun test` sem o gate não toque em banco nenhum. */
export async function loadPrisma(): Promise<Db> {
  assertLeadDeletionGate();
  if (!db) {
    const mod = await import("@/app/api/infra/data/prisma");
    db = mod.prisma;
  }
  return db;
}

function client(): Db {
  if (!db) throw new Error("loadPrisma() precisa ser chamado antes dos helpers");
  return db;
}

/** Erros capturados para o teste afirmar o conteúdo (não há try/catch que esconda falha). */
export async function captureError(run: () => Promise<unknown>): Promise<Error | null> {
  try {
    await run();
    return null;
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

/** Registro do que foi criado, para a limpeza no fim. */
const created = {
  teamIds: [] as string[],
  leadIds: [] as string[],
  backofficeLeadIds: [] as string[],
};

export type Actor = { id: string; supabaseId: string; fullName: string; email: string };

export async function makeActor(label: string, role: "manager" | "operator" | "backoffice" = "manager"): Promise<Actor> {
  const supabaseId = randomUUID();
  const fullName = `Ator ${label}`;
  const profile = await client().profile.create({
    data: { email: `ld-${label}-${randomUUID()}@example.test`, fullName, supabaseId, role },
    select: { id: true, email: true },
  });
  return { id: profile.id, supabaseId, fullName, email: profile.email };
}

export async function makeTeam(masterId: string, name: string): Promise<string> {
  const team = await client().team.create({
    data: { name: `${name} ${randomUUID().slice(0, 8)}`, masterId },
    select: { id: true },
  });
  created.teamIds.push(team.id);
  return team.id;
}

export async function addMember(
  teamId: string,
  profileId: string,
  role: "manager" | "operator",
  functions: Array<"SDR" | "CLOSER">,
): Promise<void> {
  await client().teamMember.create({ data: { teamId, profileId, role, functions } });
}

export async function makeLead(teamId: string, managerId: string, name = "Lead de exclusão"): Promise<string> {
  const lead = await client().lead.create({
    data: { leadCode: `LD${randomUUID().replace(/-/g, "").slice(0, 12)}`, managerId, teamId, name, status: "new_opportunity" },
    select: { id: true },
  });
  created.leadIds.push(lead.id);
  return lead.id;
}

/** Para leads criados à mão dentro de um contexto de auditoria, para entrarem na limpeza. */
export function trackLeadForCleanup(leadId: string): void {
  created.leadIds.push(leadId);
}

export async function makeBackofficeLead(name: string): Promise<string> {
  const row = await client().backofficeLead.create({ data: { name }, select: { id: true } });
  created.backofficeLeadIds.push(row.id);
  return row.id;
}

export type Scenario = {
  master: Actor;
  manager: Actor;
  operator: Actor;
  teamId: string;
  leadId: string;
  scheduleId: string;
  activityId: string;
};

/** Time com master, gerente e operador (SDR), um lead, um agendamento e uma atividade. */
export async function makeScenario(tag: string): Promise<Scenario> {
  const master = await makeActor(`${tag}-master`);
  const manager = await makeActor(`${tag}-manager`);
  const operator = await makeActor(`${tag}-operator`);
  const teamId = await makeTeam(master.id, `Time ${tag}`);
  await addMember(teamId, manager.id, "manager", []);
  await addMember(teamId, operator.id, "operator", ["SDR"]);
  const leadId = await makeLead(teamId, manager.id, `Lead ${tag}`);
  const schedule = await client().leadsSchedule.create({
    data: { leadId, date: new Date(Date.now() + 2 * DAY_MS) },
    select: { id: true },
  });
  const activity = await client().leadActivity.create({
    data: { leadId, type: "note", body: "Ligação de qualificação", createdBy: manager.id },
    select: { id: true },
  });
  return { master, manager, operator, teamId, leadId, scheduleId: schedule.id, activityId: activity.id };
}

/** Acesso no formato que os use cases recebem (mesmo shape usado pelos testes de radar). */
export function teamAccessFor(actor: Actor, teamId: string, role: "manager" | "operator" = "manager"): TeamAccess {
  return {
    supabaseId: actor.supabaseId,
    teamId,
    profileId: actor.id,
    profileEmail: actor.email,
    profileName: actor.fullName,
    isMaster: false,
    managerId: actor.id,
    canCreateAccountUsers: false,
    canManageAccountTeams: false,
    canTransferAccountLeads: false,
    canViewAllTeams: false,
    userTimezone: "America/Sao_Paulo",
    teamMember: { role, functions: [] },
  };
}

/* ---------- contexto de auditoria (GUCs locais à transação, mesmos nomes do contrato) ---------- */

export type AuditContextInput = {
  actorProfileId: string | null;
  source?: string;
  requestId?: string;
  event?: string;
  metadata?: Record<string, unknown>;
};

export async function setAuditContext(tx: Tx, input: AuditContextInput): Promise<void> {
  const values: Array<[string, string]> = [
    ["app.actor_profile_id", input.actorProfileId ?? ""],
    ["app.audit_source", input.source ?? "app"],
    ["app.request_id", input.requestId ?? ""],
    ["app.audit_event", input.event ?? ""],
    ["app.audit_metadata", JSON.stringify(input.metadata ?? {})],
  ];
  for (const [key, value] of values) {
    await tx.$queryRawUnsafe("SELECT set_config($1, $2, true)", key, value);
  }
}

export async function inAuditContext<T>(input: AuditContextInput, run: (tx: Tx) => Promise<T>): Promise<T> {
  return client().$transaction(async (tx) => {
    await setAuditContext(tx, input);
    return run(tx);
  });
}

/* ---------- papel do PostgREST (anon / authenticated) ---------- */

export type DbRole = "anon" | "authenticated";

/**
 * Roda `run` numa transação com `SET LOCAL ROLE` e as claims do JWT, como o PostgREST faria.
 * Define as duas formas de claim (`request.jwt.claims`, que o Supabase atual lê, e `request.jwt.claim.sub`,
 * a forma antiga que o auth.uid() de imagens antigas lê), para que "negado" não passe só porque auth.uid() é nulo.
 */
export async function asRole<T>(role: DbRole, supabaseId: string | null, run: (tx: Tx) => Promise<T>): Promise<T> {
  return client().$transaction(async (tx) => {
    const claims = JSON.stringify(supabaseId ? { sub: supabaseId, role } : { role });
    await tx.$queryRawUnsafe("SELECT set_config('request.jwt.claims', $1, true)", claims);
    await tx.$queryRawUnsafe("SELECT set_config('request.jwt.claim.sub', $1, true)", supabaseId ?? "");
    await tx.$queryRawUnsafe("SELECT set_config('request.jwt.claim.role', $1, true)", role);
    await tx.$executeRawUnsafe(`SET LOCAL ROLE ${role}`);
    return run(tx);
  });
}

/* ---------- leitura por SQL puro (colunas novas ainda não estão no Prisma Client) ---------- */

export type LeadTable = "corretor_studio_leads" | "backoffice_leads";

/** Linha inteira como JSON. Coluna que não existe vira chave ausente (null), não erro de SQL. */
export async function readRowJson(table: LeadTable, id: string): Promise<Record<string, unknown> | null> {
  const rows = await client().$queryRawUnsafe<Array<{ row: Record<string, unknown> }>>(
    `SELECT to_jsonb(t) AS row FROM ${table} t WHERE t.id = $1::uuid`,
    id,
  );
  return rows[0]?.row ?? null;
}

export function dateOf(row: Record<string, unknown> | null, key: string): Date | null {
  const value = row?.[key];
  return typeof value === "string" ? new Date(value) : null;
}

export function daysBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / DAY_MS;
}

export async function countRowsByColumn(
  table: "corretor_studio_leads_schedule" | "corretor_studio_lead_activities",
  column: "leadId",
  value: string,
): Promise<number> {
  const rows = await client().$queryRawUnsafe<Array<{ n: number }>>(
    `SELECT count(*)::int AS n FROM ${table} WHERE "${column}" = $1::uuid`,
    value,
  );
  return rows[0]?.n ?? 0;
}

export type AuditRecord = {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  actorProfileId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  event: string | null;
};

/** Linhas de auditoria de um lead, em ordem. `event` vem de metadata->>'event', como o contrato define. */
export async function readAuditForLead(leadId: string): Promise<AuditRecord[]> {
  return client().$queryRawUnsafe<AuditRecord[]>(
    `SELECT id::text AS id, "entityType"::text AS "entityType", "entityId"::text AS "entityId",
            action::text AS action, "actorProfileId"::text AS "actorProfileId",
            before, after, metadata, metadata->>'event' AS event
       FROM corretor_studio_audit_logs
      WHERE "entityType"::text = 'LEAD' AND "entityId" = $1::uuid
      ORDER BY "createdAt", id`,
    leadId,
  );
}

/** Semeia uma linha de auditoria direto (superusuário), sem depender do trigger. */
export async function seedAuditRow(entityId: string): Promise<string> {
  const rows = await client().$queryRawUnsafe<Array<{ id: string }>>(
    `INSERT INTO corretor_studio_audit_logs (id, "entityType", "entityId", action, metadata, "createdAt")
     VALUES (gen_random_uuid(), 'LEAD', $1::uuid, 'CREATE', '{"event":"SEED"}'::jsonb, now())
     RETURNING id::text AS id`,
    entityId,
  );
  return rows[0]!.id;
}

export async function scalarInt(sql: string, ...params: unknown[]): Promise<number> {
  const rows = await client().$queryRawUnsafe<Array<{ n: number }>>(sql, ...params);
  return rows[0]?.n ?? 0;
}

/** Limpeza: o DELETE de lead só passa com o guard ligado, na mesma transação. */
export async function cleanupLeadDeletionFixtures(): Promise<void> {
  await client().$transaction(async (tx) => {
    await tx.$queryRawUnsafe("SELECT set_config('app.allow_lead_hard_delete', 'on', true)");
    for (const id of created.backofficeLeadIds) {
      await tx.$executeRawUnsafe("DELETE FROM backoffice_leads WHERE id = $1::uuid", id);
    }
    for (const id of created.leadIds) {
      await tx.$executeRawUnsafe("DELETE FROM corretor_studio_leads WHERE id = $1::uuid", id);
    }
    for (const id of created.teamIds) {
      await tx.$executeRawUnsafe("DELETE FROM corretor_studio_teams WHERE id = $1::uuid", id);
    }
  });
  // Roda depois do afterAll deste módulo e reabre a conexão.
  await closePool();
}
