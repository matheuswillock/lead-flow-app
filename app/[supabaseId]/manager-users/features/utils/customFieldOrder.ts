import type { LeadCustomFieldDefinitionDTO } from "@/lib/leadCustomFields/types"

type Positioned = Pick<LeadCustomFieldDefinitionDTO, "id" | "displayOrder">

/**
 * Gravações para mover um campo: numera a lista inteira e devolve só o que muda.
 * Assim posições repetidas (campos antigos ou uma gravação que falhou) se corrigem no próximo movimento.
 */
export function planFieldMove(fields: Positioned[], from: number, to: number): Positioned[] {
  const reordered = [...fields]
  const [moved] = reordered.splice(from, 1)
  if (!moved) return []
  reordered.splice(to, 0, moved)
  return reordered
    .map(({ id, displayOrder }, position) => ({ id, displayOrder, position }))
    .filter(({ displayOrder, position }) => displayOrder !== position)
    .map(({ id, position }) => ({ id, displayOrder: position }))
}

/** Posição de um campo novo: depois de todos. */
export function nextFieldPosition(fields: Positioned[]): number {
  return fields.reduce((next, field) => Math.max(next, field.displayOrder + 1), 0)
}
