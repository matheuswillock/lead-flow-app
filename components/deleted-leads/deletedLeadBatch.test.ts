import { describe, expect, it } from "bun:test"
import {
  batchRestoreItems,
  keepFailedSelection,
  restoreRequestBody,
  selectableLeadIds,
  summarizeBatchRestore,
  toggleLeadSelection,
  toggleSelectAllRestorable,
} from "./deletedLeadBatch"
import type { DeletedLeadItem } from "./deletedLeadTypes"

function item(overrides: Partial<DeletedLeadItem> & { id: string }): DeletedLeadItem {
  return {
    kind: "studio",
    teamId: "11111111-1111-4111-8111-111111111111",
    teamName: "Time A",
    teamDeleted: false,
    leadCode: null,
    name: "Lead",
    phone: null,
    email: null,
    status: null,
    source: null,
    deletedAt: "2026-12-22T12:00:00.000Z",
    purgeAfter: null,
    daysUntilPurge: null,
    deletedByName: null,
    sdrName: null,
    sdrAvatarUrl: null,
    closerName: null,
    closerAvatarUrl: null,
    merged: false,
    mergedIntoLeadId: null,
    mergedIntoLeadCode: null,
    canRestore: true,
    ...overrides,
  }
}

describe("seleção para restaurar em lote", () => {
  const page = [
    item({ id: "a", canRestore: true }),
    item({ id: "b", canRestore: false, merged: true }),
    item({ id: "c", canRestore: true }),
  ]

  it("só entram leads restauráveis (mesclado e time excluído ficam de fora)", () => {
    expect(selectableLeadIds(page)).toEqual(["a", "c"])
  });

  it("marcar e desmarcar uma linha", () => {
    const marked = toggleLeadSelection(new Set(), "a")
    expect([...marked]).toEqual(["a"])
    expect([...toggleLeadSelection(marked, "a")]).toEqual([])
  });

  it("selecionar todos da página marca só os restauráveis; de novo limpa só eles", () => {
    const all = toggleSelectAllRestorable(new Set(), page)
    expect([...all].sort()).toEqual(["a", "c"])
    const cleared = toggleSelectAllRestorable(all, page)
    expect([...cleared]).toEqual([])
  });

  it("após o lote, mantém selecionados só os que falharam", () => {
    expect([...keepFailedSelection(["a", "c"])].sort()).toEqual(["a", "c"])
    expect([...keepFailedSelection([])]).toEqual([])
  });
})

describe("resumo do lote", () => {
  it("tudo ok: diz quantos voltaram e não lista falhas", () => {
    const summary = summarizeBatchRestore([
      { leadId: "a", restored: true, message: null },
      { leadId: "b", restored: true, message: null },
    ])
    expect(summary.outcome).toBe("all_restored")
    expect(summary.restoredCount).toBe(2)
    expect(summary.failures).toEqual([])
    expect(summary.title).toBe("2 leads restaurados.")
  })

  it("parcial: diz quantos voltaram e lista cada falha com o motivo da API", () => {
    const summary = summarizeBatchRestore([
      { leadId: "a", restored: true, message: null },
      { leadId: "b", restored: false, message: "Já existe um lead ativo com este e-mail." },
      { leadId: "c", restored: false, message: null },
    ])
    expect(summary.outcome).toBe("partial")
    expect(summary.restoredCount).toBe(1)
    expect(summary.failedCount).toBe(2)
    expect(summary.failures).toEqual([
      { leadId: "b", message: "Já existe um lead ativo com este e-mail." },
      { leadId: "c", message: "Não foi possível restaurar este lead." },
    ])
    expect(summary.title).toBe("1 de 3 leads restaurados. 2 não voltaram.")
  })

  it("tudo falhou: nunca anuncia sucesso", () => {
    const summary = summarizeBatchRestore([{ leadId: "a", restored: false, message: "Time excluído." }])
    expect(summary.outcome).toBe("all_failed")
    expect(summary.restoredCount).toBe(0)
    expect(summary.title).toBe("Nenhum lead foi restaurado.")
  })
})

describe("corpo da restauração por tipo", () => {
  it("lead de estúdio leva o time", () => {
    expect(restoreRequestBody({ kind: "studio", teamId: "t1" })).toEqual({ kind: "studio", teamId: "t1" })
  })

  it("lead de backoffice não leva time", () => {
    expect(restoreRequestBody({ kind: "backoffice", teamId: null })).toEqual({ kind: "backoffice" })
  })

  it("lead de estúdio sem time não gera corpo", () => {
    expect(restoreRequestBody({ kind: "studio", teamId: null })).toBeNull()
  })

  it("lote: cada item leva o seu tipo e o time quando for de estúdio", () => {
    const items = batchRestoreItems([
      item({ id: "a", kind: "studio", teamId: "t1" }),
      item({ id: "b", kind: "backoffice", teamId: null }),
    ])
    expect(items).toEqual([
      { leadId: "a", kind: "studio", teamId: "t1" },
      { leadId: "b", kind: "backoffice" },
    ])
  })

  it("lote com estúdio sem time não é montado", () => {
    expect(batchRestoreItems([item({ id: "a", kind: "studio", teamId: null })])).toBeNull()
  })
})
