# Briefing de Design — Redesign da página de Notificações e link de lead em reuniões pendentes

- **Status:** aprovado pelo dono no chat em 2026-12-14 (opções recomendadas: remoção da marcação automática ao sair, exclusão direta por linha + confirmação em lote via `AlertDialog`, e 1 notificação por lead em `MEETING_FOLLOW_UP_DIGEST`).
- **Superfície:** `app` (`app/[supabaseId]/notifications`), no shell com sidebar. Modo **Operate**.
- **Direção visual:** Tokens canônicos de `DESIGN.md` (`Poppins`, tokens semânticos `--background`, `--border`, `--primary`, `--muted-foreground`, `--semantic-*`). Sem `Card` externo envoltório, sem blocos individuais, sem sombras decorativas, sem blur/orbs e sem `dark:` manual.

## Objetivo e usuário

Corretores (Master, Manager, SDR e Closer) acessam `/[supabaseId]/notifications` para triar avisos operacionais do funil (reuniões aguardando confirmação, menções, leads órfãos, transferências, propostas pendentes e status de envio) e agir imediatamente sobre o lead ou agendamento correspondente.

## Estado atual e lacunas

1. **Blocos em vez de lista:** `NotificationsContainer` renderiza cada notificação como um bloco separado com borda e `p-4` dentro de um `Card`, carregando `limit: 100` fixo sem paginação.
2. **Sem seleção nem exclusão:** não há seleção múltipla, não há ação para marcar itens selecionados como vistos e não há exclusão individual ou em lote (além disso, a página marca todas como vistas automaticamente ao sair).
3. **Sem link do lead em `MEETING_FOLLOW_UP_DIGEST`:** notificações como `"Você tem 1 reunião aguardando confirmação. Marque como realizada ou no-show."` não trazem `leadId`/`leadCode` no `metadata` e não exibem o link `Abrir lead`.

## Estrutura e fluxo propostos

- **Cabeçalho plano da página:** título `Notificações`, subtítulo com total (`N notificação(ões)`) e contagem de não vistas, mais ações `Configurar`, `Atualizar` e `Marcar todas como vistas` (quando houver não vistas).
- **Barra de seleção contextual:** exibida quando há 1 ou mais itens selecionados na página atual, informando `X selecionada(s)` e oferecendo `Marcar como vistas` e `Apagar selecionadas`.
- **Lista contínua (sem blocos):**
  - **Desktop (`md+`):** `Table` shadcn com borda única externa (`rounded-md border border-border`), sem caixas empilhadas:
    - Checkbox de seleção (com "Selecionar todas" no `TableHead`).
    - Conteúdo da notificação: indicador sutil de não vista (ponto `bg-primary`), badge de contexto quando aplicável (`Urgente`, `Google conectado`, `Google desconectado`), mensagem principal, contexto adicional (ex.: `SDR: ...`) e metadados `Autor · dd/MM/yyyy HH:mm` com números tabulares (`tabular-nums`).
    - Link de destino (`Abrir lead`, `Abrir agendamento`, `Corrigir DNS`, etc.).
    - Ações da linha em botões de ícone com tooltip (`Marcar como vista` quando não vista, `Apagar`).
  - **Mobile (`360px+`):** lista vertical com divisórias finas (`divide-y divide-border`), mantendo checkbox, conteúdo, link e ações com alvo de toque `>= 44x44` e sem rolagem horizontal.
- **Paginação e tamanho de página:** barra inferior alinhada ao padrão de `LeadTransfersTable`, com seletor de itens por página (`10`, `20`, `50`, `100`), indicador `Página X de Y (Z notificações)` e navegação `Primeira`, `Anterior`, `Próxima`, `Última` (consulta paginada no backend via `limit` e `offset`).
- **Link do lead para reuniões aguardando confirmação:**
  - `MeetingFollowUpUseCase` envia os dados do(s) lead(s) (`leadId`, `leadCode`, `leadName`) no `metadata` da notificação.
  - `buildNotificationPath` / `NotificationsContainer` / `InAppNotificationBubble` exibem `Abrir lead` apontando para `/[supabaseId]/crm?leadCode=...` (e para notificações antigas sem `leadCode`, fallback para `/[supabaseId]/board`).

## Estados e acessibilidade

- **Carregando:** `Skeleton` nas linhas da lista durante carregamento inicial ou troca de página.
- **Vazio:** componente `Empty` compartilhado (`Nenhuma notificação`).
- **Erro:** alerta com botão `Tentar novamente`.
- **Mutações (marcar como vista / apagar):** trava no primeiro clique, desabilita triggers durante a requisição e exibe feedback com `sonner`.
- **Acessibilidade:** contraste AA, foco visível (`--ring`), checkboxes e botões com `aria-label` descritivo, alvos mínimos de `44x44` no mobile.

## Perguntas em aberto para aprovação

1. **Remoção do "marcar todas ao sair":** atualmente a página marca todas as notificações como vistas automaticamente ao sair (`pagehide` / desmontagem). Devemos remover esse comportamento automático para que "selecionar para marcar como vistas" tenha efeito real (mantendo apenas o botão manual `Marcar todas como vistas` e a ação por seleção)?
2. **Exclusão direta vs. confirmação:** ao apagar notificações (individual ou selecionadas), prefere exclusão imediata com toast ou diálogo de confirmação (`AlertDialog`)?
3. **Digest com 2 ou mais leads pendentes:** quando houver mais de 1 lead com reunião aguardando confirmação para o mesmo responsável, prefere criar 1 notificação por lead (cada uma com `Abrir lead` direto) ou manter 1 notificação agrupada listando os links dos leads?

## Validação executada

- `bun run typecheck`, `bun run lint`, `bun run governance:check`, `governance:check-e2e-pages`, `governance:check-responsive`, `governance:check-ui`, `governance:check-api-masking`, `design:check`, `lint:pt-br:strict`: validados após a edição final.
- `bun run test:ui` e testes direcionados de unidade/UI: executados após a edição final.
- **E2E em stack containerizada (`docker-compose.test.yml` com `podman compose`):** `e2e/specs/product/notifications.spec.ts` e `e2e/specs/product/discador-waitlist.spec.ts` executados com `3 passed (13.4s)`, cobrindo lista contínua, paginação/itens por página, link `Abrir lead` em notificações de follow-up de reunião, seleção em lote (`Marcar como vistas`), exclusão unitária e em lote, `BrazilianPhoneInput` na lista de espera do discador, responsividade em `360px`/`375px` (touch targets >= 44px) e `prefers-reduced-motion`.
- **Inspeção visual em screenshots reais capturados do app em container:** `discador-waitlist-desktop.png`, `notifications-desktop-list.png`, `notifications-desktop-selected.png` e `notifications-mobile-375.png` revisados visualmente.
- **Não verificado:** auditoria via CLI `impeccable` (binário `0.1.15` não instalado no ambiente sandbox).

