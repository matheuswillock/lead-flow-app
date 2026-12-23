import { randomUUID } from "node:crypto";

/**
 * Fixtures compartilhadas pelos testes de integracao da exclusao de leads.
 * Cada cenario cria time, membros e leads novos: os testes nao dividem estado
 * de trava entre si. O banco de teste e descartavel, por isso nao ha limpeza.
 *
 * O prisma e o repositorio sao carregados por import dinamico: os modulos
 * novos ainda nao existem nesta fase (RED).
 */

export const T = new Date("2026-12-22T12:00:00.000Z");

export function at(ms: number): Date {
  return new Date(T.getTime() + ms);
}

export type ScenarioProfile = { id: string; email: string };

export type Scenario = {
  teamId: string;
  /** Master do time; tambem aparece como membro gestor (testa deduplicacao do e-mail). */
  master: ScenarioProfile;
  manager: ScenarioProfile;
  operator: ScenarioProfile;
};

export type ScenarioLead = { id: string; leadCode: string; email: string; name: string; phone: string };

// loadPrisma vem do support.ts (outro agente): exige LEAD_DELETION_INTEGRATION_TEST=1 e DATABASE_URL local.
import { loadPrisma } from "./support";

export { loadPrisma };

export async function loadLeadDeletionRepository() {
  const mod = await import("@/app/api/infra/data/repositories/leadDeletion/LeadDeletionRepository");
  return mod.leadDeletionRepository;
}

async function createProfile(label: string): Promise<ScenarioProfile> {
  const prisma = await loadPrisma();
  return prisma.profile.create({
    data: { email: `${label}-${randomUUID()}@example.test`, fullName: `E2E ${label}` },
    select: { id: true, email: true },
  });
}

export async function createScenario(): Promise<Scenario> {
  const prisma = await loadPrisma();
  const master = await createProfile("master");
  const manager = await createProfile("gestor");
  const operator = await createProfile("operador");

  const team = await prisma.team.create({
    data: { name: `Burst ${randomUUID()}`, masterId: master.id },
    select: { id: true },
  });

  await prisma.teamMember.create({
    data: { teamId: team.id, profileId: master.id, role: "manager" },
  });
  await prisma.teamMember.create({
    data: { teamId: team.id, profileId: manager.id, role: "manager" },
  });
  await prisma.teamMember.create({
    data: { teamId: team.id, profileId: operator.id, role: "operator", functions: ["SDR"] },
  });

  return { teamId: team.id, master, manager, operator };
}

export async function createLead(
  scenario: Scenario,
  options: { status?: "new_opportunity" | "scheduled"; email?: string } = {},
): Promise<ScenarioLead> {
  const prisma = await loadPrisma();
  const token = randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
  const lead = await prisma.lead.create({
    data: {
      leadCode: `BRST${token}`,
      managerId: scenario.master.id,
      teamId: scenario.teamId,
      status: options.status ?? "new_opportunity",
      name: `Lead Burst ${token}`,
      email: options.email ?? `lead-${token.toLowerCase()}@example.test`,
      phone: "11999990000",
      createdBy: scenario.manager.id,
      updatedBy: scenario.manager.id,
    },
    select: { id: true, leadCode: true, email: true, name: true, phone: true },
  });
  return { ...lead, email: lead.email ?? "", phone: lead.phone ?? "" };
}

export type LeadState = {
  id: string;
  status: string | null;
  deletedAt: Date | null;
  deletedByProfileId: string | null;
  purgeAfter: Date | null;
};

/**
 * Estado do lead por SQL puro (to_jsonb), para que nenhum teste confie no client da aplicação,
 * cuja extensão esconde leads excluídos. Coluna ainda inexistente vira null, não erro de SQL.
 * Retorna null quando a linha não existe (exclusão definitiva).
 */
export async function leadRow(leadId: string): Promise<LeadState | null> {
  const prisma = await loadPrisma();
  const rows = await prisma.$queryRaw<Array<{ row: Record<string, unknown> }>>`
    SELECT to_jsonb(t) AS row FROM corretor_studio_leads t WHERE t.id = ${leadId}::uuid`;
  const raw = rows[0]?.row;
  if (!raw) return null;
  const date = (value: unknown) => (typeof value === "string" ? new Date(value) : null);
  return {
    id: String(raw.id),
    status: typeof raw.status === "string" ? raw.status : null,
    deletedAt: date(raw.deletedAt),
    deletedByProfileId: typeof raw.deletedByProfileId === "string" ? raw.deletedByProfileId : null,
    purgeAfter: date(raw.purgeAfter),
  };
}

/** Quantos dos ids ainda estao na tabela de leads como excluidos (deletedAt preenchido). */
export async function countSoftDeleted(leadIds: string[]): Promise<number> {
  const states = await Promise.all(leadIds.map((id) => leadRow(id)));
  return states.filter((state) => state?.deletedAt).length;
}

/** Linhas de auditoria de um lead (entityType LEAD), em ordem cronologica. */
export async function auditRowsFor(leadId: string) {
  const prisma = await loadPrisma();
  return prisma.auditLog.findMany({
    where: { entityType: "LEAD", entityId: leadId },
    orderBy: { createdAt: "asc" },
  });
}
