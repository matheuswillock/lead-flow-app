import { describe, it } from "bun:test"

/**
 * Casos pendentes: o código de filtros da listagem e de resposta citada ainda não existe
 * nesta branch (as sessões wa-backend e wa-rotas os implementam em paralelo). Quando o parser
 * e o caso de uso existirem, troque cada `it.todo` por um teste real.
 *
 * Hoje o repositório só aceita `search` e `leadId` (WhatsAppStudioRepository.listConversations),
 * e nenhum caso de uso lê `quotedMessageId` para enviar.
 */

describe("filtros da listagem de conversas (parser pendente)", () => {
  it.todo("separa valores por vírgula: leadStatuses=new_opportunity,proposal vira ['new_opportunity','proposal']", () => {})
  it.todo("'none' vira filtro explícito de conversas sem lead status, sem ser tratado como texto literal", () => {})
  it.todo("ignora valores vazios: 'a,,b,' vira ['a','b']", () => {})
  it.todo("leadStatuses com valor fora do enum LeadStatus responde 400, não ignora em silêncio", () => {})
  it.todo("responsibleProfileId=none filtra conversas sem responsável", () => {})
})

describe("resposta citada (caso de uso pendente)", () => {
  it.todo("quotedMessageId de mensagem de outra conversa do mesmo time responde 400 e não envia ao provider", () => {})
  it.todo("quotedMessageId de mensagem de outro time responde 404 (não vaza existência)", () => {})
  it.todo("quotedMessageId da mesma conversa grava quotedMessageId e quotedExternalMessageId na mensagem nova", () => {})
})
