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
| Controle de acesso (add-on pago, Beta e delegação `canManageTeamWhatsApp`) | Não iniciado | Não iniciado | Não iniciado |
| Navegação lateral (`WhatsApp Studio [Beta]`) e paywall | Não iniciado | Não iniciado | Não iniciado |
| Conexão QR Code D-API e configurações do time | Não iniciado | Não iniciado | Não iniciado |
| Webhook D-API (conexão, mensagens e status com idempotência) | Não iniciado | — | Não iniciado |
| Inbox simples (texto e mídia básica) | Não iniciado | Não iniciado | Não iniciado |
| Modal "Nova conversa" (por Lead ou número) | Não iniciado | Não iniciado | Não iniciado |
| Vínculo com Lead (badge em tela + modal "Atrelar lead") | Não iniciado | Não iniciado | Não iniciado |
| Ação no Card do Lead (`LeadDialog` -> WhatsApp Studio) | Não iniciado | Não iniciado | Não iniciado |
