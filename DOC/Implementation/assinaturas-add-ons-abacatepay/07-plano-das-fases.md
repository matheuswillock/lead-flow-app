# Plano das fases: assinaturas e add-ons

Estado em 2026-11-30. As fases A a G estão mergeadas na `develop`. A, B, C, D, E e G estão entregues; a F está entregue na branch de integração (D25 e D26, aguardando o merge). Também na integração: o upgrade de prazo da assinatura pelo master (D28) e o add-on pago só pelo master (D27). A branch de integração `feature/assinaturas-fechamento-pendencias` fecha lacunas de D, G e da API do add-on e acrescenta o simulador em modo consulta e o fechamento das entradas por URL; ela ainda não tinha sido enviada nesta data. O que falta está em [Riscos abertos](#riscos-abertos).

Referências: [01-feature.md](01-feature.md) · [05-decisoes.md](05-decisoes.md) · [spec-backend.md](spec-backend.md) · [spec-frontend.md](spec-frontend.md) · [03-backend.md](03-backend.md) · [02-frontend.md](02-frontend.md) · [04-progresso.md](04-progresso.md) · [06-fase-c-renovacao.md](06-fase-c-renovacao.md)

Este documento recria o plano original (colado em 2026-11-17, com as fases A a G e o bloco de validação) e o atualiza com o que foi entregue. Cada afirmação de estado cita PR, commit ou comando. Onde não há prova, o texto diz "Não verificado".

## Contexto

A feature nasceu de quatro problemas:

1. **Acesso indevido em carência.** Contas em carência sem Member PRO ficavam bloqueadas por completo (leitura e escrita). O correto é manter acesso total durante a vigência e cair para leitura em tudo que a conta já contratou depois da carência, nunca bloqueio total. Caso observado: You Pop Corretora de Seguros. O PR [#1395](https://github.com/matheuswillock/lead-flow-app/pull/1395) (mergeado em 2026-11-16) corrigiu só o caso Member PRO + CRM.
2. **Cobrança nova ia para o Asaas.** Add-ons (time, usuário/licença, créditos) e assinatura precisam ir para o AbacatePay, sem fallback para o Asaas, inclusive em contas legadas.
3. **Backoffice sem gestão de faturas.** Faltam "Cancelar" e "Marcar como paga externamente" nas faturas pendentes, nunca visíveis ao cliente final.
4. **Página de assinatura aberta a qualquer usuário.** Deve ser restrita a master e delegados.

O que o código já tinha antes da feature e foi reaproveitado, em vez de reconstruído:

- Abstração de provider em `lib/payment-provider/` (`AbacatePayProvider`), em produção para self-checkout e créditos de e-mail.
- Bloqueio de escrita central em `app/api/v1/utils/teamAccess.ts`, que nega mutação quando `AccountAccessDecisionService.decide()` devolve `read_only`.
- Alerta de inadimplência genérico em `app/api/useCases/billing/OverdueReminderUseCase.ts`, com dedupe.
- Cancelamento de fatura no backoffice: `BackofficePlatformUsersUseCase.deleteMasterUserInvoice`.

## Decisões de produto fechadas

Detalhe e motivo em [05-decisoes.md](05-decisoes.md).

- Ações de fatura (cancelar, marcar paga externamente) existem só no backoffice.
- Migração de provider em duas etapas: add-ons primeiro (B), assinatura por último (C, maior risco financeiro).
- "Marcar como paga externamente" usa campo novo e separado do waive. Não reutiliza `forceApplyPendingActionWithoutCharge`.
- Add-ons são time, usuário/licença e créditos.
- Fase A libera leitura em tudo que o time já tinha contratado, sem lista fixa de módulos.
- Página de assinatura usa `isMaster || canManageAccountTeams`, sem campo novo em `TeamMember`.
- Divergência deliberada da Decisão 13 da spec antiga do Obsidian: todo pagamento novo, inclusive de conta legada, vai para o AbacatePay (D4).
- Toda tela afetada passa pelo briefing `impeccable shape` antes do JSX e pela revisão `impeccable` depois.

## Visão geral

| Fase | Escopo | Estado | Evidência |
| --- | --- | --- | --- |
| A | Acesso em carência por contrato, badge tri-estado do backoffice, "Cancelar" fatura | Implementado | PR [#1381](https://github.com/matheuswillock/lead-flow-app/pull/1381) mergeado em 2026-11-18T17:49Z |
| B | Add-ons e cobrança avulsa pelo AbacatePay, sem fallback Asaas | Implementado, sem sandbox | PRs #1408, #1413, #1414 e #1431 mergeados (último em 2026-11-26T15:06Z) |
| C | Renovação reativa pelo roteador, carência, corte do Asaas | Implementado, sem sandbox | PR [#1432](https://github.com/matheuswillock/lead-flow-app/pull/1432) mergeado em 2026-11-26T18:23Z |
| Regularização (A e C) | Botão no painel bloqueado, checkout em tela própria, confirmação com contador | Implementado | Commits `039ba5d15`, `1e6a8a88c`, `572020153`, `38595f69a`; PR #1431 |
| D | "Marcar como paga externamente" com comprovante | Implementado na `develop` só para faturas de ação pendente; todas as origens na branch de integração | PR [#1442](https://github.com/matheuswillock/lead-flow-app/pull/1442) mergeado em 2026-11-29T15:58Z (`0b4ed480b`, `624c27dbb`) |
| E | Página de assinatura restrita a master ou delegado | Implementado | PR [#1443](https://github.com/matheuswillock/lead-flow-app/pull/1443) mergeado em 2026-11-29T17:13Z (`26348d264`, `f5d329aad`) |
| F | Alertas de inadimplência | Parcial | PR [#1445](https://github.com/matheuswillock/lead-flow-app/pull/1445) mergeado em 2026-11-29T17:42Z (`0a99f191a`): só os textos. Faltam destinatário, degraus fixos e BILLING-GRACE-T002 |
| G | Indicador de modo leitura e padronização visual | Implementado nas telas listadas | PR [#1446](https://github.com/matheuswillock/lead-flow-app/pull/1446) mergeado em 2026-11-29T18:33Z (`7e6074ee4`, `e24a0158c`) |

## Fase A: acesso em carência

**Objetivo.** Quem está em carência mantém acesso total; passada a carência, vira leitura em tudo que já tinha contratado.

- **A1.** `FeatureAccessService.resolveAllowedSlugs` (`app/api/services/featureAccess/FeatureAccessService.ts`) passou a tratar qualquer conta `past_due` como carência genérica (`isGenericBillingGrace`), reaproveitando `resolveBillingGraceUntil` (`app/api/shared/billing/billingGraceWindow.ts`). O caso Member PRO + CRM do PR #1395 foi mantido. O retorno inclui `mode: "full" | "read_only"`.
- **A2.** `resolveBackofficeAccessMode` em `BackofficePlatformUsersUseCase.ts` devolve `full`, `read_only` ou `none`; o repositório passou a selecionar `subscriptionNextDueDate`. O badge do backoffice mostra os três estados.
- **A3.** Botão "Cancelar" na aba Faturas, com `canCancelInvoice` (`features/utils/invoiceActions.ts`) e confirmação por `AlertDialog`. Reaproveita a rota existente de `deleteMasterUserInvoice`.

**Estado.** Implementado e mergeado. Marcadores presentes na `develop`: `resolveBackofficeAccessMode` em `BackofficePlatformUsersUseCase.ts`; `canCancelInvoice` em `invoiceActions.ts` e seu teste.

**Em aberto.** Regressão Member PRO + CRM do #1395 não confirmada (B1.G3). Contas sem `subscriptionNextDueDate` seguem sem carência e o volume em produção não foi medido (B1.G4). Os degraus de janela fixa (5 e 15 dias) de `lib/billing/delinquency-tier.ts` continuam na `develop` mesmo depois da Fase F; ver Fase F.

## Fase B: add-ons e cobrança avulsa no AbacatePay

**Objetivo.** Toda cobrança nova de add-on vai ao AbacatePay pelo roteador, sem fallback para o Asaas.

Entregue, em ordem:

- 2026-11-17: cobrança de add-on por cartão com token `ctok_` (`942e23c8e`, D1), liquidação do add-on confirmado pelo provider com checagem de valor (`3bbf9a880`), recusa de troca de forma depois da confirmação (`25fb4b5c2`, D2).
- 2026-11-18: add-ons AbacatePay sem fallback Asaas (`495cb589b`, D3), correção do review do PR #1407 (`247e05ba2`, PR #1408).
- 2026-11-19: cobrança avulsa do backoffice por PIX e cartão (`cd40a2a87`), troca de forma bloqueada quando a cobrança AbacatePay não tem `paymentId` (`e13b54b69`).
- 2026-11-23: cobrança avulsa e confirmação agnósticas ao provedor (`3874db353`), registro único de provedor e roteador no card-checkout (`b49503ae6`), telefone do cliente obrigatório na cobrança (`57b19eb3a`).
- 2026-11-24: add-ons AbacatePay com confirmação agnóstica e parcelamento por ciclo (`8242b3cff`, D6), checkouts em fases com kit compartilhado (`f9676c7b1`, PR #1428).

**Estado.** Implementado e mergeado. O cobrador roteado (`lib/payment-provider/routed-charge.ts`) é usado por `IncrementalBillingService.ts` e por `BackofficePaymentUseCase.ts`. A migration das colunas `provider*` está em `supabase/migrations/20261117120000_corretor_studio_pending_action_provider.sql`.

**Em aberto.**

- Cobrança real no sandbox do AbacatePay: Não verificado (B3.G3).
- Troca de forma deixa a cobrança anterior aberta, porque o AbacatePay não cancela cobrança transparente (D2, B5).
- Reconciliação de tentativas `UNKNOWN` para `PENDING_ACTION_ADDON`: Não iniciado (B7).
- Campo `provider` em `BackofficePayment`: não reverificado (B8). `ProfileSubscription.provider` existe.
- Aplicação das migrations: só pela pipeline, depois do merge e com autorização do dono.

## Fase C: renovação reativa

**Objetivo.** Assinatura e renovação pelo roteador. A renovação é reativa (D8): o ciclo vence, há carência de 5 dias, depois somente leitura, e o master paga na página de pagamento. Não há cron de cobrança antecipada (o plano original previa um, que foi removido).

Entregue (detalhe em [06-fase-c-renovacao.md](06-fase-c-renovacao.md)): dois avisos por e-mail na carência (D12), `past_due` por data para contas do roteador (D14), corte do Asaas na confirmação do pagamento atrás do kill switch `PAYMENT_PROVIDER_RENEWAL_ENABLED` (D10, D11), prazo anterior normalizado na cotação e aviso de perda do ilimitado na tela (D13), botão de pagar do `/checkout` bloqueado até o aceite dos termos (D7).

**Estado.** Implementado e mergeado (PR #1432). Suíte oficial `bun run test` com 0 falhas na branch, typecheck, lint e governança com exit 0, E2E de checkout, add-on, adesão e renovação em Chromium (49 de 49) e Firefox (25 de 25), segundo o log de 2026-11-26.

**Em aberto.**

- Sandbox do AbacatePay (aprovação e recusa) e do Asaas (cancelamento remove cobranças pendentes): Não verificado (B9.G4).
- O corte do Asaas está desligado por padrão. Sem o kill switch ligado, a conta legada continua com a assinatura recorrente no Asaas e há risco de cobrança em duplicidade.
- D14 muda o acesso de contas do roteador vencidas há 1 a 5 dias (carência em vez de `restricted`). Confirmar antes do deploy.
- `CheckoutAsaasUseCase` (1270 linhas, 100% Asaas) não foi migrado.

## Regularização do master (entregue em 2026-11-25 e 2026-11-26)

Complementa as fases A e C: o que o master vê e faz quando a conta está em carência ou somente leitura.

- **Botão "Regularizar assinatura"** no painel "Acesso não liberado", só para o master com cobrança pendente (`039ba5d15`, D18). Componente `FeatureBlockedPanel`; regra em `canOfferPaymentFromBlockedFeature`.
- **Checkout em tela própria** `/pagamento/[supabaseId]`, fora do shell da conta (sem sidebar), com cabeçalho e "Sair", exigindo login e dono da conta (`1e6a8a88c`, D15). A rota antiga `/[supabaseId]/billing-grace-payment` responde 308 para a nova.
- **Add-on exige login** (`/addon-checkout/[pendingActionId]`) (D16).
- **Confirmação final** com contador de 5 segundos e "Ir agora", sem botão de cancelar, para `/[supabaseId]/dashboard` (D17).
- **Correções da pipeline** (`c948f5230`, `572020153`, `38595f69a`): link do e-mail de inadimplência, sessão de E2E resolvida no servidor por `getServerSessionUserId`, alvo de toque do "Sair" em 44 px.

**Fechamento na branch de integração (não enviada até 2026-11-29).**
- **API do add-on exige sessão e posse (D23).** `GET /api/v1/addon-checkout/[id]` (detalhes), `GET .../status`, `PATCH .../billing-type` e `POST .../pay` usam o helper `requireAddOnCheckoutAccess`: 401 sem sessão, 404 para id inválido ou ação inexistente, 403 para usuário sem relação com a conta. Passam o master dono da ação, o patrocinador da conta e qualquer gerente (`manager` ou `backoffice`) de um time desse master. Sem mudança de schema. Testes: `session-access.route.test.ts` e `AddOnCheckoutAccessUseCase.test.ts`; 73 passam com `--isolate`.
- **"Sair" no checkout de add-on.** Prop opcional `showSignOut`, desligada por padrão, só o add-on liga, no cabeçalho do `PublicCheckoutShell`; sem cabeçalho duplicado. Briefing: [design/checkout-addon-sair.md](design/checkout-addon-sair.md). Visto no navegador em 375 e 1440 px.
- **Confirmação do add-on** vista no navegador com o pagamento simulado (troca de `window.fetch`, payloads do `addon-checkout.spec.ts`): "Pagamento confirmado", contador de 5 a 1 s, "Ir agora", sem "Cancelar", redirecionamento ao dashboard.
- **Acessibilidade do contador:** o texto visível fica `aria-hidden` e um aviso fixo `sr-only` substitui o anúncio a cada segundo. O redirecionamento automático sem cancelar toca o critério 2.2.1 do WCAG (limite de tempo ajustável); o dono não decidiu, e a D17 segue valendo.

**Pendências.** WebKit e leitor de tela: Não verificado. Painel "Acesso não liberado", `/pagamento/[supabaseId]`, diálogo de baixa externa e tooltip do guard não foram renderizados na verificação das telas pendentes, porque o Postgres local estava sem dados utilizáveis. Recomendações de revisão `impeccable` sem decisão: ícone de cartão e frase de motivo no botão "Regularizar", unificar os cabeçalhos dos dois checkouts, texto "O acesso chega por e-mail" que não cabe no add-on.

## Fase D: marcar como paga externamente (entregue; fechamento de todas as origens na branch de integração)

**Objetivo.** O operador do backoffice dá baixa em fatura paga fora do sistema, com comprovante. Nunca aparece para o cliente final. O dono exige que toda fatura tenha regularização externa.

**Feito na `develop`.** PR [#1442](https://github.com/matheuswillock/lead-flow-app/pull/1442), mergeado em 2026-11-29T15:58Z (`0b4ed480b`, `624c27dbb`):
- `payload.externalPayment { reference, proofUrl, operatorId, paidAt }` em `PendingAction`, separado do waive (`ExternalPaymentMetadata`, `applyExternalPayment` em `PendingActionUseCase.ts`).
- Caso de uso `executeMarkMasterUserInvoicePaidExternally` (`app/api/useCases/backoffice/markInvoicePaidExternally.ts`) e rota `POST /api/v1/backoffice/platform-users/[id]/invoices/[invoiceId]/external-payment` (`getBackofficeAccess` e `requireManagerAccess`; referência obrigatória; comprovante `http(s)` opcional).
- Cobrança Asaas aberta é cancelada antes da baixa; cobrança de provedor (AbacatePay) paga, `PENDING` ou `UNKNOWN`, ou consulta que falha, bloqueia a baixa, porque o provedor não cancela cobrança transparente.
- Diálogo `BackofficeExternalPaymentDialog.tsx`, ação no menu da aba Faturas e no detalhe da fatura. Na `develop`, só valia para faturas ligadas a uma ação pendente.

**Fechamento de todas as origens (branch de integração `feature/assinaturas-fechamento-pendencias`, não enviada até 2026-11-29).**

| Origem da fatura | Baixa externa | Onde grava |
| --- | --- | --- |
| Ação pendente (Asaas ou AbacatePay) | Sim (`develop`) | `PendingAction.payload.externalPayment` |
| Parcela de adesão no Asaas | Sim | `installmentLedger` da adesão (`paymentSource=EXTERNAL`) |
| Compra de plataforma (créditos de e-mail e outras) | Sim | `PlatformPurchase.metadata.externalPayment` |
| Ordem de alteração de assinatura | Sim | evento `subscription_change_order_paid_externally` |
| Cobrança Asaas sem vínculo local e renovação recorrente | Sim (`asaas_unlinked`) | novo model `InvoiceExternalPayment`; avança a vigência (ver D19) |
| Cobrança avulsa do backoffice (`BackofficePayment`) | Sim | nova coluna `BackofficePayment.externalPayment` |
| Parcela de adesão já externa (`adhesion_external`) | "Paga externamente" por definição | mesmo ledger |
| Renovação (`BillingGracePayment`) | Sim (D32) | nova coluna `BillingGracePayment.externalPayment` |
| Parcela de adesão ainda sem cobrança | Sim (D32) | `installmentLedger` da adesão (`paymentSource=EXTERNAL`) |
| Compra por provedor (`PlatformPurchase` sem cobrança antiga) | Sim (D32) | `PlatformPurchase.metadata.externalPayment` |

Regras comuns: referência obrigatória, só pendente ou vencida, recusa paga ou cancelada, idempotente, cobrança Asaas aberta cancelada antes, cobrança de provedor aberta ou paga bloqueia. A baixa emite a notificação de venda (D20). Uma migration (`20261130005300_baixa-externa-cobranca-avulsa-e-renovacao.sql`) cria a coluna e a tabela e **não foi aplicada em nenhum banco**.

**Evidência.** `bun run test` na integração: 7224 + 141 testes, 0 falhas, EXIT=0 (antes das três últimas branches); testes de backend das origens: 677 passam, 13 ignorados, 0 falham. Controles negativos feitos pelos agentes (checagem do provedor, guarda de assinatura cancelada, guard do webhook de adesão).

**Em aberto.** Migration só validada com `prisma validate` e `migrate diff` offline: sem Postgres real, sem unicidade, FK, RLS e timeout da transação com chamada ao Asaas. Nenhuma chamada real ao Asaas ou AbacatePay. Tela `/backoffice/payments` com a nova coluna de ações não foi vista renderizada. Briefing `impeccable shape` da D não existe em `design/`.

## Fase E: página de assinatura restrita (entregue)

**Objetivo.** Só master e delegados abrem a página de assinatura.

**Feito.** PR #1443, mergeado em 2026-11-29T17:13Z (`26348d264`, correção do review em `f5d329aad`).

- Guard único `requireSubscriptionManagementAccess(request, "read" | "write")` em `app/api/v1/subscription-management/requireSubscriptionManagementAccess.ts`: 401 sem sessão (`x-supabase-user-id`), respeita a carência e o modo leitura (`requireActiveAccountAccess` e `requireWritableAccountAccess`), e 403 com "Acesso restrito ao master ou gerente delegado" quando `hasDelegatedTeamManagementAccess` (`isMaster || canManageAccountTeams`, em `app/api/v1/utils/teamAccess.ts`) é falso. Aplicado em `credits`, `invoices`, `invoices/retry`, `payment-method`, `sync` e na rota raiz de `subscription-management`.
- Interface: `SubscriptionContainer.tsx` mostra "Acesso restrito" com "Voltar ao painel" a quem não é master nem delegado; `components/nav-user.tsx` só mostra "Assinatura" no menu para master e delegado. Sem campo novo em `TeamMember`.
- Correção do review do Codex (P2): o card "Atualizar créditos" aparece só para o master, não para o gerente delegado (`f5d329aad`).

**Evidência.** `bun test app/api/v1/subscription-management`: 3 passam, 0 falham (2026-11-29), com `route.delegation.test.ts` e `route.accountAccess.test.ts`.

**Limites.** Só as rotas de `/api/v1/subscription-management/**` passam pelo guard. As rotas de `/api/v1/subscriptions/**` (por exemplo `reactivate` e `notify-payment`) não foram tocadas e não foram auditadas nesta rodada. Briefing de tela e revisão `impeccable` da mensagem "Acesso restrito": não encontrados.

## Fase F: alertas de inadimplência (parcial)

**Objetivo.** O e-mail certo, uma única vez, no momento certo.

**Feito.**
- Os dois avisos da carência (início e último dia) saem uma vez por ciclo, com a data limite e o link da página de pagamento (D12). O link aponta para `/pagamento/[supabaseId]`.
- PR [#1445](https://github.com/matheuswillock/lead-flow-app/pull/1445), mergeado em 2026-11-29T17:42Z (`0a99f191a`): só os textos dos e-mails, em `lib/billing/delinquency-reminder-copy.ts`, alinhados ao modo somente leitura da Fase A. `bun test` de `delinquency-reminder-copy`, `delinquency-tier` e `OverdueReminderUseCase`: 63 passam, 0 falham (2026-11-29).

**Decisões do dono em 2026-11-30 (D24 a D27), implementadas na branch de integração.** O destinatário é o `profile.email` do master; o e-mail sai só nos dois avisos da carência e a conta em modo somente leitura não recebe mais e-mail (os degraus de 5 e 15 dias, o cursor de varredura e o código morto saíram); a carência também avisa dentro do app, só para o master (`GraceAccessBanner`). Os itens 2, 4 e 6 abaixo ficam fechados por isso; o 3 fica em aberto só para contas anuais, Member PRO e `BillingAccessGrace` em `past_due` (não medido); o 1 segue sem a contagem em produção; o 5 é obsoleto.

**Auditoria original de 2026-11-29** (só o critério do BILLING-GRACE-T002 vem do Obsidian, `Specs/Pagamentos 2026-10 — Provedores e Checkout Interno/tasks/M5-grace-regularizacao.md`):
1. **Destinatário.** O e-mail vai para `row.profile.email` (`OverdueReminderUseCase.ts`). O schema não tem e-mail financeiro e nenhuma consulta filtra `isMaster`. Falta contar, em produção, assinaturas `past_due` cujo perfil não é master. Zero fecha a premissa; diferente de zero exige filtrar por master.
2. **"Um único envio em duas execuções".** Não há teste do ciclo enviar, gravar a marca, reexecutar. Os testes atuais forçam o dedupe em `true`. Também falta teste de integração do filtro `eventType: null`, que é o das marcas da carência.
3. **Mensagem falsa para parte das contas.** O envio não consulta a decisão de acesso: quem tem plano anual, Member PRO ativo ou concessão `BillingAccessGrace` continua liberado (`AccountAccessDecisionService.ts`, linhas 34 e 38), mas pode receber "entrou no modo somente leitura".
4. **Aviso in-app.** O critério original do T002 pede e-mail e notificação in-app. O in-app não existe; o banner da Fase G só exibe estado. Decisão do dono: incluir o in-app ou reescrever o critério para "só e-mail".
5. **Partes do critério sem implementação:** aviso "durante" a janela e reprocessamento explícito. A parte "mesma marca da renovação (PAY-RENEW-T011)" está obsoleta, porque o e-mail de cobrança antecipada saiu na D8.
6. **Melhorias que não bloqueiam:** os degraus 6–15 e 16+ de `delinquency-tier.ts` só mudam o tom (o acesso é `read_only` desde o dia 6, sem corte no dia 15); `isAllowedUnderCrmOnly` e `CRM_ONLY_ALLOWED_FEATURE_SLUGS` são código morto; o `eventType` `cut` é gravado como aviso e se confunde com cancelamento real; o texto do degrau de 15 dias tem um parêntese sem sentido ("suspensa ou cancelada") e diz "mais de 15 dias" disparando em 15.

**Validação.** Cron executado duas vezes, um único e-mail (dedupe).

## Fase G: indicador de modo leitura e padronização visual (entregue; cobertura ampliada na integração)

**Objetivo.** O usuário em leitura entende a restrição antes de tentar escrever.

**Feito na `develop`.**
- `ReadOnlyAccessBanner` (`app/[supabaseId]/components/ReadOnlyAccessBanner.tsx`) aparece no shell quando a decisão de acesso é `read_only`, com o botão de regularizar para o master.
- PR [#1446](https://github.com/matheuswillock/lead-flow-app/pull/1446), mergeado em 2026-11-29T18:33Z (`7e6074ee4`, correções do review em `e24a0158c`): `ReadOnlyActionGuard` (`app/[supabaseId]/components/ReadOnlyActionGuard.tsx`) mantém o botão de escrita visível e desabilitado, com explicação ao passar o cursor ou focar, em 16 arquivos (automações, board, carteira, forms, e-mail contatos, manager-users, pipeline e teams). Menu de ações da fatura com alvo de 44 px no celular. Teste: `ReadOnlyActionGuard.test.tsx`, 2 passam.

**Cobertura ampliada (branch de integração, não enviada até 2026-11-29).** Auditoria de todas as telas acessíveis em leitura, com guard, omissão de item de menu, `ReadOnlyFieldset` ou `inert`: CRM (reações na linha do tempo), agenda e cartões de tarefa, carteira (modal de renovação, feed, presets de filtro), e-mail (campanhas, templates, contatos, configurações, imagens), WhatsApp (conversas, configurações, auto-respostas), Radar, integrações (webhooks, API catalog, pixel), landing pages, associados, times, performance (exportar por e-mail) e simulador.
- Simulador (D21): em leitura é só consulta.
- Entradas de escrita por URL direta (D22) redirecionam para a lista.
- Deixados de propósito: `/account`, notificações, assinatura e pagamento, troca de time, exportar para baixar.

**Em aberto.** Nenhuma tela dessa cobertura foi vista renderizada; layout dos wrappers do guard (`span inline-flex`) em `ConversationList`, no simulador e no `StudioTrackingCard` pede conferência visual. Marcar conversa do WhatsApp como lida chama POST e recebe 403 silencioso em leitura. O corpo do editor de template de e-mail segue editável, sem como salvar.

**Validação.** `design:check`, auditoria `impeccable` e inspeção renderizada em desktop e celular.

## Processo visual obrigatório

Toda fase com tela segue duas etapas, nesta ordem: briefing `impeccable shape` aprovado **antes** do JSX e revisão de implementação da skill `impeccable` **depois**. Nenhuma fase com interface é reportada como pronta sem as duas.

## Riscos abertos

- Corte do Asaas desligado por padrão: risco de cobrança em duplicidade para a conta legada.
- D14 muda o acesso de contas do roteador. A produção recebeu releases em 2026-11-26 (v0.361.0) e 2026-11-29 (v0.365.0), então a regra já pode estar valendo: confirmar o efeito.
- Sandbox do AbacatePay e do Asaas sem validação.
- API do add-on: protegida só na branch de integração (D23); na `develop` ainda é acessível pelo id da cobrança.
- Migration `20261130005300` (baixa externa) criada e **não aplicada**; só a pipeline aplica, depois do merge. Sem validação em Postgres real.
- Contas sem `subscriptionNextDueDate` seguem sem carência.
- Fase F aberta: destinatário, teste de duas execuções, e-mail para contas que não estão em leitura, aviso in-app (ver a seção da Fase F).
- Simulador em leitura mostra só o resumo salvo, sem nomes de planos nem operadoras, porque as linhas do cálculo não são persistidas (D21).
- Detalhe de webhook (`[id]`) e `/forms/[id]?preview=1` continuam abertos em leitura (D22); `/email/templates/[id]` fecha inteiro, sem modo de visualização.
- Local: o Postgres do desenvolvimento estava sem dados utilizáveis (0 perfis, histórico de migrations vazio), o que impediu verificações renderizadas.
- A Decisão 13 da spec antiga no Obsidian está desatualizada (D4). Esta pasta é a fonte viva.
- O E2E de landing pages (`templates-flow.spec.ts`, `main#top` duplicado) falhou na pipeline do PR #1431 e a `develop` tem falhas recentes de E2E. Não é desta feature.

## O que não fazer

- Expor ações de fatura no produto do cliente final.
- Criar fallback automático para o Asaas em cobrança nova, nem para contas legadas.
- Reaproveitar o mecanismo de waive para "pago externamente".
- Aplicar migration em banco compartilhado fora da pipeline, ou ligar o kill switch da renovação sem autorização do dono.
