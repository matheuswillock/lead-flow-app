/**
 * A D-API pode devolver o mesmo id de mensagem com caixa diferente entre o retorno do envio
 * e o webhook `messages.sent` (que às vezes vem em maiúsculas). Toda comparação e persistência
 * de `externalMessageId` passa por aqui para a deduplicação não depender da caixa.
 */
export function normalizeExternalMessageId(id: string): string {
  return id.trim().toUpperCase()
}
