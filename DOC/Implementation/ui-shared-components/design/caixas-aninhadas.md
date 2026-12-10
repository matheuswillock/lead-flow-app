# Entrega 3: caixas aninhadas (lista para aprovação)

Status: **só auditoria, nenhum arquivo de tela foi editado.** Aguarda o usuário escolher o que entra.

Método: varredura do JSX de `app/[supabaseId]` (Card ou elemento com `border` + `rounded` dentro de outro). A varredura acha candidatos; alertas coloridos de erro dentro de card (`border-destructive`) não contam como caixa empilhada, pois comunicam estado. Os casos abaixo foram lidos à mão.

## Piores casos nas telas mais visíveis (proposta, em ordem)

1. **Dashboard, `dashboard/features/container/upcoming-meetings.tsx` (L294 e L305):** `Card` com tabela dentro de `div rounded-md border`. Borda dupla ao redor da tabela. Correção: tirar a borda da tabela e deixar o Card como único contorno.
2. **Associados, `associados/features/container/AssociadosContainer.tsx` (L102 e L137):** `Card` com lista em `div rounded-xl border`. Mesmo padrão do item 1.
3. **Card do lead no board, `board/features/container/LeadCard.tsx` (L179, L367, L372):** avisos dentro do card com borda própria. Correção: manter só o fundo semântico, sem borda.
4. **Conta, `account/page.tsx` (L859):** opções `label rounded-lg border` dentro do formulário em Card. Correção: separar por espaçamento e divisor, sem borda por opção.
5. **Assinatura, `subscription/features/container/EmailCreditsCard.tsx` (L196, L213):** blocos `rounded-lg border` dentro de `Card`.
6. **Notificações, `notifications/features/container/NotificationsContainer.tsx` (L187):** `rounded-lg border border-dashed` dentro de `Card` (estado vazio; deveria ser `Empty`, sem caixa).

Mais frequentes no app, fora do primeiro corte: `StudioWebhookIntegration.tsx` (10 ocorrências), `UserFormDialog.tsx` (8), `PublicFormsContainer.tsx` (5), `CustomDomainCard.tsx` (4), `VariablesPanel.tsx` (4).

## Decisão pedida

Quais itens entram? Recomendo 1, 2, 3 e 6 (efeito visível e baixo risco), um commit.
Cada item exige o gate de design (briefing curto aprovado, `design:check`, render em 375 px e 1440 px).
