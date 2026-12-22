import type {
  DeletedLeadFilterOptions,
  DeletedLeadListScope,
  ILeadDeletionRepository,
} from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository"
import { Output } from "@/lib/output"
import {
  DEFAULT_DELETED_LEAD_PAGE_SIZE,
  toDeletedLeadListQuery,
  type DeletedLeadListParams,
} from "./deletedLeadQuery"
import { toDeletedLeadView, type DeletedLeadView } from "./deletedLeadView"

export type DeletedLeadListPayload = {
  items: DeletedLeadView[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  sort: string
  dir: string
  /** Opções dos filtros de quem excluiu, SDR e closer, no escopo inteiro (sem os filtros aplicados). */
  options: DeletedLeadFilterOptions
  /** ISO do fim da pausa de exclusões do time, enquanto ela vale. Null sem pausa e fora do escopo de time. */
  deletionPausedUntil: string | null
}

export type ListDeletedLeadsDependencies = {
  repository: Pick<ILeadDeletionRepository, "list" | "getDeletionPausedUntil">
  now?: () => Date
}

/**
 * Lixeira paginada. Opções dos filtros vêm no mesmo payload: são poucos perfis (DISTINCT) e a tela
 * precisa delas na primeira renderização, então um endpoint à parte só adicionaria uma ida à rede.
 */
export class ListDeletedLeadsUseCase {
  constructor(private readonly deps: ListDeletedLeadsDependencies) {}

  async execute(input: { scope: DeletedLeadListScope; params: DeletedLeadListParams }): Promise<Output> {
    const now = this.deps.now?.() ?? new Date()
    const result = await this.deps.repository.list(toDeletedLeadListQuery(input.params, input.scope, now))
    const pageSize = input.params.pageSize ?? DEFAULT_DELETED_LEAD_PAGE_SIZE
    const page = input.params.page ?? 1
    const pausedUntil =
      input.scope.kind === "team"
        ? await this.deps.repository.getDeletionPausedUntil({ teamId: input.scope.teamId, now })
        : null

    return new Output(true, [], [], {
      deletionPausedUntil: pausedUntil ? pausedUntil.toISOString() : null,
      items: result.items.map((row) => toDeletedLeadView(row, now)),
      page,
      pageSize,
      total: result.total,
      totalPages: Math.max(1, Math.ceil(result.total / pageSize)),
      sort: input.params.sort ?? "deletedAt",
      dir: input.params.dir ?? "desc",
      options: result.options,
    } satisfies DeletedLeadListPayload)
  }
}
