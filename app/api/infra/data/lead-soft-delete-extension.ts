import type { PrismaClient } from "@prisma/client";

/**
 * Lixeira de leads no client Prisma.
 *
 * Lead e BackofficeLead ficam na lixeira (deletedAt preenchido) por 30 dias antes da purga. Esta
 * extensão faz com que nenhuma leitura ou escrita comum enxergue esses registros por engano:
 * - Lead/BackofficeLead recebem `deletedAt: null` nas leituras e nas escritas por chave.
 * - Agendamento, carteira, finalização e tarefas só valem se o lead pai estiver ativo.
 * - delete/deleteMany são bloqueados: a remoção física acontece só pela purga do banco.
 *
 * Um where que já fala de `deletedAt` (no próprio nível ou dentro de AND/OR/NOT) desliga a injeção:
 * é assim que a restauração e a purga enxergam a lixeira. Filtros de relação não contam como
 * opt-in, porque `deletedAt` de outro model não diz nada sobre este.
 */

const LOGICAL_KEYS = ["AND", "OR", "NOT"] as const;
const SINGLE_RELATION_KEYS = ["is", "isNot"] as const;

export class LeadPhysicalDeleteBlockedError extends Error {
  constructor(model: "Lead" | "BackofficeLead") {
    super(
      `${model}: exclusão física bloqueada. Use o soft delete (lixeira de 30 dias) em vez de delete/deleteMany.`,
    );
    this.name = "LeadPhysicalDeleteBlockedError";
  }
}

export class LeadInTrashError extends Error {
  constructor(model: "Lead" | "BackofficeLead") {
    super(
      `${model} está na lixeira: não é possível criar ou atualizar por upsert um registro excluído. Restaure-o antes.`,
    );
    this.name = "LeadInTrashError";
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Date);
}

function childFilters(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

/** Verdadeiro quando `where` filtra `field` neste nível ou dentro de AND/OR/NOT. */
export function whereMentionsField(where: unknown, field: string): boolean {
  if (!isPlainObject(where)) return false;
  if (where[field] !== undefined) return true;
  return LOGICAL_KEYS.some((key) =>
    childFilters(where[key]).some((child) => whereMentionsField(child, field)),
  );
}

function relationFilterMentions(filter: unknown, field: string): boolean {
  if (whereMentionsField(filter, field)) return true;
  if (!isPlainObject(filter)) return false;
  return SINGLE_RELATION_KEYS.some((key) => whereMentionsField(filter[key], field));
}

/** Verdadeiro quando o filtro da relação `relation` (em qualquer nível lógico) fala de `field`. */
export function whereMentionsRelationField(where: unknown, relation: string, field: string): boolean {
  if (!isPlainObject(where)) return false;
  if (where[relation] !== undefined && relationFilterMentions(where[relation], field)) return true;
  return LOGICAL_KEYS.some((key) =>
    childFilters(where[key]).some((child) => whereMentionsRelationField(child, relation, field)),
  );
}

/** where de Lead/BackofficeLead com `deletedAt: null`, salvo se o chamador já falou de deletedAt. */
export function withLiveRows<W extends object | undefined>(where: W): W {
  if (whereMentionsField(where, "deletedAt")) return where;
  return { ...where, deletedAt: null };
}

const LIVE_LEAD_FILTER = { lead: { deletedAt: null } };

/**
 * where de agendamento/carteira/finalização/tarefa com o lead pai ativo. Entra por AND para não
 * sobrescrever um filtro de `lead` que o chamador já tenha colocado.
 */
export function withLiveParentLead<W extends object | undefined>(where: W): W {
  if (whereMentionsRelationField(where, "lead", "deletedAt")) return where;
  const existingAnd = isPlainObject(where) ? where.AND : undefined;
  return { ...where, AND: [...childFilters(existingAnd), LIVE_LEAD_FILTER] };
}

async function assertUpsertTargetNotTrashed<U extends object>(
  where: U,
  findTrashed: (trashedWhere: U & { deletedAt: { not: null } }) => Promise<unknown>,
  model: "Lead" | "BackofficeLead",
): Promise<void> {
  if (whereMentionsField(where, "deletedAt")) return;
  const trashed = await findTrashed({ ...where, deletedAt: { not: null } });
  if (trashed) throw new LeadInTrashError(model);
}

/**
 * Cria o client com a lixeira aplicada. Use no singleton e nos clients de cron: a extensão vale
 * também dentro de `$transaction` (interativa e em lista), porque o tx herda as hooks.
 * Devolve o tipo PrismaClient: a extensão só mexe em consultas, não no formato dos dados, e o tipo
 * inferido de `$extends` não serve onde se espera Prisma.TransactionClient. `$on` não existe no
 * client estendido: registre eventos no client base.
 */
export function withLeadSoftDelete(base: PrismaClient): PrismaClient {
  const extended = base.$extends({
    name: "lead-soft-delete",
    query: {
      lead: {
        findMany: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        findFirst: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        findFirstOrThrow: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        findUnique: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        findUniqueOrThrow: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        count: ({ args, query }) => query({ ...args, where: withLiveRows(args?.where) }),
        aggregate: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        groupBy: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        update: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        updateMany: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        upsert: async ({ args, query }) => {
          await assertUpsertTargetNotTrashed(
            args.where,
            (trashedWhere) => base.lead.findUnique({ where: trashedWhere, select: { id: true } }),
            "Lead",
          );
          return query({ ...args, where: withLiveRows(args.where) });
        },
        delete: async () => {
          throw new LeadPhysicalDeleteBlockedError("Lead");
        },
        deleteMany: async () => {
          throw new LeadPhysicalDeleteBlockedError("Lead");
        },
      },
      backofficeLead: {
        findMany: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        findFirst: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        findFirstOrThrow: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        findUnique: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        findUniqueOrThrow: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        count: ({ args, query }) => query({ ...args, where: withLiveRows(args?.where) }),
        aggregate: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        groupBy: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        update: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        updateMany: ({ args, query }) => query({ ...args, where: withLiveRows(args.where) }),
        upsert: async ({ args, query }) => {
          await assertUpsertTargetNotTrashed(
            args.where,
            (trashedWhere) => base.backofficeLead.findUnique({ where: trashedWhere, select: { id: true } }),
            "BackofficeLead",
          );
          return query({ ...args, where: withLiveRows(args.where) });
        },
        delete: async () => {
          throw new LeadPhysicalDeleteBlockedError("BackofficeLead");
        },
        deleteMany: async () => {
          throw new LeadPhysicalDeleteBlockedError("BackofficeLead");
        },
      },
      leadsSchedule: {
        findMany: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        findFirst: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        findFirstOrThrow: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        findUnique: ({ args, query }) => query({ ...args, where: withLiveParentLead(args.where) }),
        findUniqueOrThrow: ({ args, query }) => query({ ...args, where: withLiveParentLead(args.where) }),
        count: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        aggregate: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        groupBy: ({ args, query }) => query({ ...args, where: withLiveParentLead(args.where) }),
      },
      leadPortfolio: {
        findMany: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        findFirst: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        findFirstOrThrow: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        findUnique: ({ args, query }) => query({ ...args, where: withLiveParentLead(args.where) }),
        findUniqueOrThrow: ({ args, query }) => query({ ...args, where: withLiveParentLead(args.where) }),
        count: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        aggregate: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        groupBy: ({ args, query }) => query({ ...args, where: withLiveParentLead(args.where) }),
      },
      leadFinalized: {
        findMany: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        findFirst: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        findFirstOrThrow: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        findUnique: ({ args, query }) => query({ ...args, where: withLiveParentLead(args.where) }),
        findUniqueOrThrow: ({ args, query }) => query({ ...args, where: withLiveParentLead(args.where) }),
        count: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        aggregate: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        groupBy: ({ args, query }) => query({ ...args, where: withLiveParentLead(args.where) }),
      },
      task: {
        findMany: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        findFirst: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        findFirstOrThrow: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        findUnique: ({ args, query }) => query({ ...args, where: withLiveParentLead(args.where) }),
        findUniqueOrThrow: ({ args, query }) => query({ ...args, where: withLiveParentLead(args.where) }),
        count: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        aggregate: ({ args, query }) => query({ ...args, where: withLiveParentLead(args?.where) }),
        groupBy: ({ args, query }) => query({ ...args, where: withLiveParentLead(args.where) }),
      },
    },
  });
  return extended as unknown as PrismaClient;
}
