/**
 * Lógica pura da restauração em lote e dos corpos de restauração. Sem React e sem I/O: a tela
 * e o serviço do backoffice usam as mesmas regras.
 */
import type { DeletedLeadItem } from "./deletedLeadTypes"

export const FAILED_RESTORE_FALLBACK = "Não foi possível restaurar este lead."

export type BatchRestoreResult = { leadId: string; restored: boolean; message: string | null }

export type BatchRestoreFailure = { leadId: string; message: string }

export type BatchRestoreSummary = {
  outcome: "all_restored" | "partial" | "all_failed"
  restoredCount: number
  failedCount: number
  failures: BatchRestoreFailure[]
  /** Frase para o aviso. Nunca anuncia sucesso total quando houve falha. */
  title: string
}

/** Só leads que a API marca como restauráveis entram na seleção. */
export function selectableLeadIds(items: DeletedLeadItem[]): string[] {
  return items.filter((item) => item.canRestore).map((item) => item.id)
}

export function toggleLeadSelection(selected: ReadonlySet<string>, leadId: string): Set<string> {
  const next = new Set(selected)
  if (next.has(leadId)) next.delete(leadId)
  else next.add(leadId)
  return next
}

/** Se todos os restauráveis da página já estão marcados, desmarca só eles; senão marca todos. */
export function toggleSelectAllRestorable(selected: ReadonlySet<string>, items: DeletedLeadItem[]): Set<string> {
  const restorable = selectableLeadIds(items)
  const allMarked = restorable.length > 0 && restorable.every((id) => selected.has(id))
  const next = new Set(selected)
  for (const id of restorable) {
    if (allMarked) next.delete(id)
    else next.add(id)
  }
  return next
}

/** Depois do lote, continuam marcados só os leads que não voltaram. */
export function keepFailedSelection(failedLeadIds: readonly string[]): Set<string> {
  return new Set(failedLeadIds)
}

function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm
}

export function summarizeBatchRestore(results: BatchRestoreResult[]): BatchRestoreSummary {
  const restored = results.filter((result) => result.restored)
  const failures = results
    .filter((result) => !result.restored)
    .map((result) => ({ leadId: result.leadId, message: result.message ?? FAILED_RESTORE_FALLBACK }))
  const total = results.length
  const restoredCount = restored.length
  const failedCount = failures.length

  if (failedCount === 0) {
    return {
      outcome: "all_restored",
      restoredCount,
      failedCount,
      failures,
      title: `${restoredCount} ${plural(restoredCount, "lead restaurado", "leads restaurados")}.`,
    }
  }
  if (restoredCount === 0) {
    return {
      outcome: "all_failed",
      restoredCount,
      failedCount,
      failures,
      title: "Nenhum lead foi restaurado.",
    }
  }
  return {
    outcome: "partial",
    restoredCount,
    failedCount,
    failures,
    title: `${restoredCount} de ${total} ${plural(total, "lead restaurado", "leads restaurados")}. ${failedCount} ${plural(failedCount, "não voltou", "não voltaram")}.`,
  }
}

export type RestoreRequestBody = { kind: "studio"; teamId: string } | { kind: "backoffice" }

/** Corpo de `POST .../deleted-leads/[id]/restore`. Lead de estúdio sem time não tem corpo válido. */
export function restoreRequestBody(item: Pick<DeletedLeadItem, "kind" | "teamId">): RestoreRequestBody | null {
  if (item.kind === "backoffice") return { kind: "backoffice" }
  if (!item.teamId) return null
  return { kind: "studio", teamId: item.teamId }
}

/** Seleção da página para restaurar em lote. A tela guarda o estado; a tabela e a lista só desenham. */
export type DeletedLeadSelection = {
  selectedIds: ReadonlySet<string>
  onToggle: (leadId: string) => void
  onToggleAll: () => void
}

export type BatchRestoreItem = { leadId: string; kind: "studio" | "backoffice"; teamId?: string }

/** Itens de `POST .../deleted-leads/restore`. Null se algum lead de estúdio não tem time. */
export function batchRestoreItems(items: DeletedLeadItem[]): BatchRestoreItem[] | null {
  const built: BatchRestoreItem[] = []
  for (const item of items) {
    const body = restoreRequestBody(item)
    if (!body) return null
    built.push(body.kind === "studio"
      ? { leadId: item.id, kind: "studio", teamId: body.teamId }
      : { leadId: item.id, kind: "backoffice" })
  }
  return built
}
