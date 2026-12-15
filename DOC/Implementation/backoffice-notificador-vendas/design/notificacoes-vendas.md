# Briefing: notificador de compras confirmadas no backoffice

Status: **aprovado** (escopo confirmado pelo usuário em 2026-11-27).

Superfície: backoffice. Modo do visitante: **Operate** (o administrador configura a URL do webhook, edita o corpo da mensagem e acompanha entregas).

Tela: `app/backoffice/(app)/notificacoes-vendas/page.tsx` (`BackofficeEventNotifierContainer`).

## 1. Job e público

- **Quem:** administrador do backoffice Corretor Studio (`fullAccess` para edição e disparo de teste; leitura via `getBackofficeAccess()`).
- **Necessidade:** gerenciar em um só lugar o disparo via webhook de compras confirmadas do Corretor Studio (novas vendas, renovações de assinatura e adesões), podendo editar o corpo JSON da mensagem com variáveis dinâmicas (incluindo origem da compra).

## 2. Resultado e prova

- **Ação principal:** salvar configuração (ativar/pausar, URL pública HTTPS, segredo HMAC opcional e template JSON editável) e testar o disparo antes de ativar.
- **Sucesso:** feedback imediato via `sonner`, preview renderizado em JSON válido em tempo real e histórico de entregas com origem, status HTTP e botão de reenvio.

## 3. Direção e limites

- **Exclusivo do backoffice:** sem qualquer vínculo com times/produtos dos clientes.
- **Densidade:** Operate, cards `shadcn` com `FieldGroup`/`Field`, mobile-first a partir de `360px` com alvos de toque `>= 44×44px`.
- **Estados:** loading com `Skeleton`, erro via `Alert`, modo somente leitura quando `!fullAccess`, vazio e tabela de histórico.
