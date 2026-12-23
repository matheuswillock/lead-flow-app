/**
 * Foco do teclado ao fechar o painel ou um diálogo. O painel abre por clique na linha (não há Trigger do Radix),
 * então o Radix não sabe para onde devolver o foco: a tela escolhe o destino.
 */

export const DELETED_LEADS_TITLE_ID = "deleted-leads-title"
export const DELETED_LEADS_BATCH_TRIGGER_SELECTOR = "[data-deleted-leads-batch-trigger]"
const LEAD_TRIGGER_ATTRIBUTE = "data-deleted-lead-trigger"
const OPEN_OVERLAY_SELECTOR = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]'

export function deletedLeadTriggerSelector(leadId: string): string {
  return `[${LEAD_TRIGGER_ATTRIBUTE}="${leadId}"]`
}

/** Visível = tem caixa de layout. Tabela e lista do celular ficam no DOM juntas; só uma aparece por vez. */
export function pickVisible<T extends { getClientRects(): ArrayLike<unknown> }>(candidates: ArrayLike<T>): T | undefined {
  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index]
    if (candidate.getClientRects().length > 0) return candidate
  }
  return undefined
}

/** Foca o gatilho visível; sem gatilho (lead restaurado ou excluído), foca o título da página. */
export function focusDeletedLeadTarget(triggerSelector: string | null): void {
  const triggers: ArrayLike<HTMLElement> = triggerSelector ? document.querySelectorAll<HTMLElement>(triggerSelector) : []
  const target = pickVisible(triggers) ?? document.getElementById(DELETED_LEADS_TITLE_ID)
  target?.focus()
}

/**
 * Chamado quando um painel ou diálogo termina de sair. Se outro já está aberto, quem abriu cuida do foco.
 * A checagem é feita no DOM porque o Radix chama isto depois do desmonte, com o estado de antes.
 */
export function focusAfterOverlayClosed(triggerSelector: string | null): void {
  if (document.querySelector(OPEN_OVERLAY_SELECTOR)) return
  focusDeletedLeadTarget(triggerSelector)
}

export function focusLeadAfterOverlayClosed(leadId: string | null): void {
  focusAfterOverlayClosed(leadId ? deletedLeadTriggerSelector(leadId) : null)
}
