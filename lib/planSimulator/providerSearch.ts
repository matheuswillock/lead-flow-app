/**
 * Busca de credenciados sem depender de acento nem de caixa.
 * O Postgres compara com translate() (nativo, sem extensão `unaccent`), então a
 * tabela abaixo precisa ter o mesmo tamanho nas duas listas.
 */
export const ACCENTED_CHARS = "áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ"
export const PLAIN_CHARS = "aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN"

export function normalizeSearchTerm(term: string): string {
  return term.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim()
}

/** Padrão LIKE com os curingas digitados pelo usuário escapados. */
export function toLikePattern(term: string): string {
  return `%${normalizeSearchTerm(term).replace(/[\\%_]/g, "\\$&")}%`
}
