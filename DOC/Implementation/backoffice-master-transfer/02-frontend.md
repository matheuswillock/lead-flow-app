# Troca de master no backoffice: gate de tela

Tela: diálogo "Tornar master da conta" em `app/backoffice/(app)/clients/[masterId]`.
Briefing aprovado: `design/master-transfer-dialog.md` (aprovação do dono em 2026-12-15).

## Etapas do impeccable

| Etapa | Resultado |
|---|---|
| harden | Guarda contra prévia antiga sobrescrever a atual (contador de pedido); `title` em nome/e-mail truncados; `break-all` no e-mail do rótulo. |
| clarify | Bloqueios dizem como resolver (reenviar convite, adicionar a um time); texto de ajuda e erro inline quando o e-mail não confere, com `aria-live`. |
| adapt | "Tentar novamente" com 44 px no mobile; rodapé empilhado e seta girada abaixo de `sm` já previstos. |
| typeset | `impeccable detect` sem achados; papéis: título, descrição, rótulo, valor (`tabular-nums`). |
| colorize | Aviso de irreversibilidade usa o token `warning` no ícone e na borda; laranja só no botão de ação e na coroa. |
| polish | Motivo do bloqueio movido para o topo (no celular ficava cortado no fim da rolagem); `leading-snug` no rótulo com e-mail longo; placeholder removido (parecia campo já preenchido). |

## Validações

| Comando | Resultado |
|---|---|
| `bun run design:check` | EXIT=0 |
| `bun run governance:check-ui` | EXIT=0 |
| `bun run governance:check-responsive` | EXIT=0 (spec chama `runResponsiveChecks` com o diálogo aberto) |

| `bun test app/api/useCases/backoffice/BackofficeMasterTransferUseCase.test.ts` | 12 pass; controle negativo (conferência de e-mail quebrada) derrubou 2 testes e foi restaurado |
| E2E `e2e/specs/backoffice/master-transfer.spec.ts` no stack `podman compose` | 3 passed (401 sem sessão, bloqueio sem login, troca completa com asserts no banco) |

## Verificação renderizada (2026-12-15)

Playwright no container de testes, build `next build` do código final, tema escuro e claro, em 375 px e 1440 px. Estados capturados: carregando, pronto, e-mail errado, e-mail certo com foco, bloqueado, erro com "Tentar novamente".

- Rolagem horizontal: nenhuma em nenhum estado.
- Console: só os scripts do Vercel Insights (404 no stack local); nenhum erro do diálogo.
- Foco visível no rodapé; botão de ação só habilita com o e-mail certo.

Não verificado:

- Supabase Auth real: no stack, o status "acesso ativo" de todos os membros é "primeiro acesso pendente"; o bloqueio por falta de login foi testado pelo `supabaseId` nulo.
- No celular, a ordem de foco (Cancelar antes de Tornar master) segue o `DialogFooter` padrão, que inverte a ordem visual com `flex-col-reverse`.
- Controle negativo do E2E não foi feito (exigiria outro `next build`).
