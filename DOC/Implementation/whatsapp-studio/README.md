# WhatsApp Studio — Documentação de implementação

Documentação da nova integração de WhatsApp do Corretor Studio utilizando a **D-API** (API não oficial, 1 número por time, add-on pago em fase Beta), substituindo integralmente a implementação legada.

## Documentos

- Visão geral, escopo e riscos: [01-feature.md](./01-feature.md)
- SPEC de backend (regras de negócio, contratos D-API, dados e testes): [spec-backend.md](./spec-backend.md)
- SPEC de frontend e wireframes de baixa fidelidade: [spec-frontend.md](./spec-frontend.md)
- Notas e gates de backend: [03-backend.md](./03-backend.md)
- Notas e gates de frontend: [02-frontend.md](./02-frontend.md)
- Progresso, auditoria e gates raiz: [04-progresso.md](./04-progresso.md)
- Registro de decisões: [05-decisoes.md](./05-decisoes.md)

## Estado das SPECs por capacidade

| Tela ou capacidade | Backend | Frontend | Integração funcional |
| --- | --- | --- | --- |
| Remoção da implementação legada (`OpenWaWhatsAppProvider` e derivados) | Implementado | Implementado | Implementado |
| Controle de acesso (add-on pago, Beta e delegação `canManageTeamWhatsApp`) | Implementado | Implementado | Parcial |
| Navegação lateral (`WhatsApp Studio [Beta]`) e paywall | Implementado | Implementado | Parcial |
| Conexão QR Code D-API e configurações do time | Implementado | Implementado | Parcial |
| Webhook D-API (conexão, mensagens e status com idempotência) | Implementado | — | Implementado |
| Inbox simples (texto e mídia básica) | Implementado | Implementado | Parcial |
| Modal "Nova conversa" (por Lead ou número) | Implementado | Implementado | Parcial |
| Vínculo com Lead (badge em tela + modal "Atrelar lead") | Implementado | Implementado | Parcial |
| Ação no Card do Lead (`LeadDialog` -> WhatsApp Studio) | Implementado | Implementado | Parcial |
| Arquivamento de mídia recebida (fila + bucket privado) | Implementado | — | Parcial |
| Validação HMAC do webhook (`X-DAPI-Signature`) | Implementado | — | Parcial |

**Integração funcional "Parcial":** os fluxos têm testes unitários e specs E2E, mas ainda não foram exercitados contra a D-API real com um número de teste nem inspecionados visualmente.
