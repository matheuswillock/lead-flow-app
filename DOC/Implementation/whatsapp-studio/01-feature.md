# WhatsApp Studio

## Por que a feature existe

A implementação atual de WhatsApp do Corretor Studio (baseada em `OpenWaWhatsAppProvider` e em um conjunto extenso de tabelas, filas, crons e telas legadas) não funciona de forma confiável e acumula complexidade operacional sem entrega de valor.

O **WhatsApp Studio** nasce para substituir integralmente essa implementação legada por uma integração limpa, simples e confiável usando a **D-API** (`https://api.d-api.cloud`, SDK `d-api-sdk`) via **API não oficial**, oferecendo **1 número de WhatsApp conectado por time** como uma **feature add-on paga em fase Beta**.

## O que a feature implementa

| Fase | Escopo | Estado |
| --- | --- | --- |
| Fase 0 — Remoção do legado | Remoção completa de `OpenWaWhatsAppProvider`, rotas, UseCases, crons, filas, telas legadas e modelos Prisma de WhatsApp antigos | Implementado |
| Fase 1 — Fundação de dados e acesso | Novos modelos enxutos no Prisma, add-on pago (1 número por time), flag Beta e delegação para Manager (`canManageTeamWhatsApp`) | Implementado |
| Fase 2 — Conexão e webhooks D-API | Provisionamento de sessão não oficial, QR Code em tempo real, desconexão/status e webhook único seguro com deduplicação | Implementado |
| Fase 3 — Chat simples e vínculo com lead | Envio/recebimento de mensagens de texto e mídia básica, criação de conversa, listagem por time e vínculo/desvínculo com lead | Pendente |
| Fase 4 — Frontend e entrada pelo lead | Menu lateral WhatsApp Studio, inbox simples, tela/seção de conexão QR, modais de nova conversa e atrelar lead, e ação no card do lead | Pendente |

## Decisões

As decisões de produto e arquitetura estão registradas em [05-decisoes.md](./05-decisoes.md):

- **D1:** Uso exclusivo da D-API com API não oficial (sessão via QR Code) como provedor único.
- **D2:** Limite de 1 número de WhatsApp por time, comercializado como add-on pago em fase Beta.
- **D3:** Remoção total da implementação legada de WhatsApp (`OpenWaWhatsAppProvider` e derivados).
- **D4:** Master conecta via QR Code; número conectado fica compartilhado para todo o time; Manager pode receber delegação explícita para ativar, desativar e configurar.
- **D5:** Escopo inicial restrito a conversa simples (texto e mídia básica), com vínculo opcional a um lead (com marcação visual e botão "Atrelar lead").
- **D6:** Nome do produto na interface: **WhatsApp Studio**, com entrada dedicada na barra lateral e disparo de conversa tanto pelo card do lead quanto pela página do chat.

## Fora de escopo

- API Oficial da Meta (Cloud API / `DApiConnect`).
- Múltiplos números por time.
- Auto-respostas, bots, fluxos automatizados, etiquetas de conversa, campanhas/disparos em massa e newsletters.
- Ligações de voz (VoIP WhatsApp ou URA/WebRTC).
- Sincronização massiva de histórico antigo (`history/full-sync`) ou espelhamento para Radar nesta primeira entrega.
- Multi-atendimento avançado (filas, departamentos, transferência/handoff complexo entre corretores).

## Riscos

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| Instabilidade ou desconexão do aparelho na API não oficial | Time perde envio/recebimento até reconectar | Monitorar `connection.status` (`disconnected`, `logged_out`, `qrcode_timeout`) e exibir alerta claro com botão para gerar novo QR |
| Assinatura HMAC da D-API é opcional e por conta (hoje não validada na rota) | Risco de requisições forjadas no endpoint de webhook | Token secreto por sessão no path + validação de `sessionId`; ligar `X-DAPI-Signature` na conta e validar o corpo bruto |
| Remoção do legado quebrar referências compartilhadas | Falha de build/typecheck em `SendWhatsAppMessageExecutor`, `LeadWhatsAppCard` ou `app-sidebar` | Mapear todas as referências antes da remoção e substituir/limpar no mesmo PR |
| Confusão com `bethania-verification` (verificação de telefone no perfil) | Remoção acidental de fluxo não relacionado ao chat do time | Manter `bethania-verification` explicitamente fora do teardown do WhatsApp Studio |

## Fontes

- Especificação de backend: [spec-backend.md](./spec-backend.md)
- Especificação de frontend e wireframes: [spec-frontend.md](./spec-frontend.md)
- Notas de frontend: [02-frontend.md](./02-frontend.md)
- Notas de backend: [03-backend.md](./03-backend.md)
- Progresso e auditoria: [04-progresso.md](./04-progresso.md)
- Decisões: [05-decisoes.md](./05-decisoes.md)
- Documentação oficial D-API (consultada via MCP `d-api-docs`): `/whatsapp/introducao`, `/whatsapp/webhooks/visao-geral`, `/whatsapp/webhooks/conexao`, `/whatsapp/webhooks/messages-received`, `/whatsapp/webhooks/messages-sent`, `/whatsapp/webhooks/status-de-mensagens`, `/whatsapp/comandos-assincronos` e `/openapi/api-reference/openapi.json`.
