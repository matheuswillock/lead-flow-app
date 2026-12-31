# Decisões: assinaturas e add-ons

Registro de decisões desta feature. Substitui a consulta ao Obsidian. Datas de referência: 2026-11-17 a 2026-11-26. Confirmadas pelo usuário na conversa.

Referências: [01-feature.md](01-feature.md) · [02-frontend.md](02-frontend.md) · [03-backend.md](03-backend.md) · [04-progresso.md](04-progresso.md) · [spec-backend.md](spec-backend.md) · [spec-frontend.md](spec-frontend.md)

## D1. Cartão tokenizado no navegador com abacatepay.js

- **Decisão:** o cartão de add-on é tokenizado no navegador com o `abacatepay.js`. O backend recebe só o `ctok_` (60 s, uso único) e chama `/v2/transparents/create` com `method: CARD`.
- **Por quê:** o add-on recebia número e CVV no servidor, o que coloca o servidor no escopo PCI.
- **Referência no develop:** `app/adesao/[token]/features/components/AbacateCardField.tsx`, usado pela adesão.
- **Restrição do provider:** `AbacatePayProvider.createCard` recusa token sem prefixo `ctok_`.
- **Consequências:**
  - o checkout de add-on reutiliza `AbacateCardField`, mantendo o design do checkout existente (`/checkout`) e alterando só o conteúdo de acordo com o produto comprado;
  - o campo `creditCard` saiu do contrato de `POST /api/v1/addon-checkout/[pendingActionId]/pay` (backend concluído em `942e23c8e`);
  - o `cardToken` permanente do AbacatePay pode ser salvo para cobrança futura.
- **Status:** decidido. Backend implementado. Tela pendente, aguardando aprovação do briefing (F7).

## D2. Troca de forma de pagamento só enquanto o pagamento não foi confirmado

- **Decisão:** o cliente pode trocar PIX por cartão, ou cartão por PIX, enquanto a cobrança atual não foi paga. Depois que o pagamento é confirmado, a troca é recusada.
- **Por quê:** o cliente pode escolher PIX e não pagar, e então trocar para cartão. Se já pagou, a troca não pode acontecer.
- **Cancelamento:** o AbacatePay não tem cancelamento para cobrança transparente, só reembolso. Por isso a cobrança anterior não é cancelada na API.
- **Consequências:**
  - `updateBillingType` recusa a troca quando a tentativa atual está `CONFIRMED` (implementado, com 3 testes);
  - `updateBillingType` não cancela a cobrança anterior.
- **Risco residual em aberto:** o cliente pode pagar o PIX no intervalo entre a troca e a expiração. Essa cobrança fica aberta no AbacatePay, e o novo cartão também pode ser cobrado. Decisão pendente: quando um pagamento confirmado chega para uma tentativa substituída, reembolsar automaticamente (usando `/v2/transparents/refund`, que já existe no provider) ou aplicar a ação e reembolsar a cobrança nova. Recomendação: reembolsar automaticamente a tentativa substituída e não aplicar a ação.
- **Status:** decidido para a regra de bloqueio. Implementado. Tratamento da tentativa substituída pendente.

## D3. Cobrança nova de add-on sem fallback para o Asaas

- **Decisão:** toda cobrança nova de add-on (time, usuário e créditos) vai para o AbacatePay, inclusive em conta legada. Não há fallback automático para o Asaas.
- **Por quê:** é a Fase B do plano. Os checkouts da aplicação devem usar o provider AbacatePay.
- **Status:** decidido. Implementado para PIX e cartão com token.

## D4. Diverge da Decisão 13 da spec Pagamentos 2026-10

- **Decisão 13 (spec no Obsidian):** contas legadas ficam na coorte `ASAAS` para manutenção recorrente.
- **Decisão atual:** todo pagamento novo, inclusive de conta legada, vai para o AbacatePay.
- **Por quê:** decisão de produto. O objetivo é que todos os checkouts usem o provider AbacatePay.
- **Consequências:**
  - a spec no Obsidian precisa ser atualizada, mas esta pasta passa a ser a fonte desta feature;
  - a migração recorrente de contas legadas (assinatura e renovação) segue a Fase C.
- **Status:** decidido pelo usuário. Obsidian não atualizado.

## D5. Assinantes com cartão do Asaas recadastram o cartão

- **Decisão:** assinantes que pagam com cartão pelo Asaas perdem o token antigo. Para cobrar add-on pelo AbacatePay, o cliente cadastra o cartão de novo, e o AbacatePay gera um novo `cardToken`.
- **Por quê:** o token do Asaas não é aceito pelo AbacatePay, e o cartão não pode ser transferido entre providers.
- **Consequências:**
  - o caminho que cobrava com o `creditCardToken` do Asaas deixa de existir para add-on;
  - o teste de carência de cartão em `AddOnCheckoutUseCase.cardGuard.test.ts` ainda descreve o comportamento antigo e precisa ser revisado quando a tela de cartão for implementada;
  - a comunicação ao cliente sobre o recadastro precisa ser definida junto com a tela.
- **Status:** decidido pelo usuário em 2026-11-17.

## D6. Parcelamento no cartão limitado pelo ciclo de cobrança

- **Decisão:** o máximo de parcelas no cartão depende do ciclo do contrato, e o cálculo fica em `maxInstallmentsForCycle` (`app/api/services/billing/proportionalAddonCharge.ts`):

| Ciclo (`BackofficeAdhesionBillingCycle` / legado) | Máximo de parcelas |
|---|---|
| monthly (`MONTHLY`) | 1x |
| quarterly (`QUARTERLY`) | 3x |
| quadrimester | 4x |
| semiannual (`SEMIANNUALLY`) | 6x |
| annual (`YEARLY`) | 12x |
| ausente ou desconhecido | 1x |

- **Add-on proporcional:** o máximo é `min(máximo do ciclo, meses restantes do contrato arredondados para baixo)`, piso de 1x. Parcelar além do fim do contrato faria o add-on vencer depois do ciclo.
- **Cobrança avulsa do backoffice:** 1x (decisão do dono em 2026-11-24, tomada sob urgência). Já é o comportamento de `BackofficePaymentUseCase` (`installments: 1`).
- **Validação:** `AddOnCheckoutUseCase.createPayment` rejeita parcelas acima de `payload.maxInstallments`, com mensagem em PT-BR, antes de gravar o aceite e de chamar o provedor.
- **Status:** decidido pelo dono em 2026-11-24.
- **Limite conhecido:** ações pendentes criadas antes desta mudança mantêm o `maxInstallments` antigo no payload (`floor(meses restantes)`) até expirar, que é o TTL de 24 h do checkout.

## D7. Renovação registrada no ledger de regularização

- **Decisão:** a cobrança de uma renovação é uma linha de `billing_grace_payments`, criada quando o master paga na página de pagamento, com chave de idempotência por tentativa. A unicidade `(conta, chave)` do ledger impede a mesma tentativa de cobrar duas vezes.
- **Por quê:** a tabela já tem a unicidade, o vínculo com sessão e tentativa do provedor, e a conclusão que avança o vencimento. Uma tabela nova duplicaria isso.
- **Aceite dos termos:** no checkout, para pagar, o cliente precisa aceitar os termos, e esse aceite é a assinatura do contrato. A página de pagamento envia `termsAccepted` e a linha grava `termsAcceptedAt` e a versão dos termos.
- **Como o checkout bloqueia:** a autoridade é o servidor. O contrato de `IBackofficeAdhesionService` exige `termsAccepted: true`, e a adesão grava `termsAcceptedAt` e a versão. No `/checkout` (contratação) o botão de pagar agora fica **desabilitado** enquanto a caixa dos termos estiver desmarcada (desktop e última fase no celular), com o motivo à vista; "Continuar" nas fases intermediárias segue livre, e no retry de pagamento (pedido já criado) a caixa some e nada é exigido de novo. A validação no envio continua como rede de proteção. Briefing em [design/checkout-aceite-termos.md](design/checkout-aceite-termos.md), registro do gate em [02-frontend.md](02-frontend.md) (F11).
- **Escopo:** só o `/checkout`, que é onde a caixa existe. Renovação, add-on e adesão continuam com o aviso implícito "Ao pagar, você concorda" e sem bloqueio; estender a caixa a eles seria outra decisão.
- **Status:** decidido pelo usuário em 2026-11-25; botão desabilitado implementado em 2026-11-26.

## D8. Renovação é reativa: sem cobrança antecipada (substitui a versão do cron de D-5)

- **Decisão:** a renovação segue o fluxo que o produto já tem. O ciclo vence, a conta passa pela carência (`BILLING_GRACE_DAYS`, 5 dias) e depois fica somente leitura. Em qualquer momento o master abre a página de pagamento (`/pagamento/[supabaseId]`, antes `/billing-grace-payment`), escolhe o prazo (mensal, trimestral, semestral ou anual) com os preços do backoffice e paga. Não há PIX criado antes do vencimento e não há cron de renovação.
- **Por quê:** o dono do produto definiu a renovação assim em 2026-11-25. A versão anterior desta decisão (cron criando o PIX do ciclo em D-5) partia de uma leitura do item M13 que não era a pretendida, e foi removida (cron, cobrador, caso de uso e composição).
- **Falha do provedor:** a regularização é iniciada pelo próprio master, na tela, com chave de idempotência por tentativa. Uma falha aparece para ele na hora e ele tenta de novo. Não há cobrança automática a duplicar.
- **Status:** decidido em 2026-11-25. Substitui a decisão anterior de mesmo número.

## D9. Provedor da linha vem do roteador

- **Decisão:** a coluna `provider` do ledger e a marcação da assinatura recebem a chave escolhida por `router.select`, não um nome fixo.
- **Por quê:** a regra de pagamento agnóstico proíbe nomear o provedor fora dos adaptadores e dos registros.
- **Feito:** o `BillingGracePaymentService` deixou de gravar o literal `ABACATE_PAY` e grava `selected.provider`. O arquivo ainda importa `createAbacatePayProvider` da composição, que é o registro permitido.
- **Status:** resolvido em 2026-11-25.

## D10. Corte do Asaas quando a renovação é paga pelo roteador

- **Decisão:** a conta legada (`provider` nulo, com `asaasSubscriptionId`) que paga a renovação pelo roteador tem a assinatura recorrente cancelada no Asaas e a conta marcada com o provedor que recebeu o pagamento (a coluna `provider` da linha do ledger, sem nome fixo). O `asaasSubscriptionId` é mantido como trilha de auditoria.
- **Quando:** na confirmação do pagamento, nos dois pontos em que ela acontece. No webhook (`PaymentOwnerSettlementService`), logo depois de concluir a regularização. No cartão aprovado na hora (`BillingGracePaymentService`), em melhor esforço.
- **Retomada:** se o cancelamento ou a marcação falhar no webhook, o erro propaga e o evento é reentregue. Na reentrega com a regularização já concluída o serviço não renova de novo, mas repete o corte (idempotente: conta que já saiu do Asaas não faz nada, assinatura já removida no Asaas conta como cancelada).
- **Onde está o id (revisão do PR #1432):** o id da assinatura do Asaas pode estar só no perfil, o mesmo fallback que o sync do Asaas aceita. A busca resolve o par (id, conta) da mesma linha, com a assinatura vencendo o perfil. Conta que só tem o id no perfil não tem linha de assinatura; ao marcar o provedor a linha nasce espelhando o perfil (status, vencimento, prazo e o ponteiro do Asaas como auditoria), porque o provedor é o sinal que o sync usa.
- **Sync do Asaas ignora conta roteada (revisão do PR #1432):** o id fica guardado para auditoria, mas `syncFromAsaas` não consulta conta com provedor do roteador. O Asaas devolveria a assinatura cancelada como inativa, e isso viraria `canceled` por cima do pagamento confirmado.
- **Por quê:** sem o corte, o Asaas pode cobrar de novo o mesmo ciclo que o cliente acabou de pagar pelo roteador.
- **Webhook:** `SUBSCRIPTION_DELETED` do Asaas só invalida o cache de acesso da conta em `processAsaasWebhookEvent`, e não revoga o acesso.
- **Consequência de produto:** quem pagava com cartão recorrente no Asaas passa a renovar manualmente (PIX ou cartão na página de pagamento) até recadastrar o cartão (D5).
- **Premissa conferida na documentação do Asaas (FAQ de Assinaturas):** o `DELETE` da assinatura encerra a recorrência e remove as cobranças pendentes ou vencidas dela. O Asaas gera cada cobrança da assinatura 40 dias antes do vencimento por padrão, então o cancelamento na confirmação do pagamento é o que impede a cobrança em duplicidade. Falta confirmar no sandbox do Asaas, que não foi executado.
- **Status:** decidido em 2026-11-25 (substitui o corte no D-5).

## D11. Kill switch liga só o corte do Asaas

- **Decisão:** `PAYMENT_PROVIDER_RENEWAL_ENABLED` (`lib/payment-provider/renewal-kill-switch.ts`) é o ponto único que liga o corte do D10. Só o valor `true` liga. Desligado (padrão), o pagamento da renovação pelo roteador continua funcionando normalmente e o Asaas não é tocado.
- **Por quê:** o corte cancela uma assinatura em produção com base numa premissa ainda não verificada no sandbox (D10). Quem liga é o dono, depois de verificar.
- **Divergência do pedido original:** o pedido original falava em desligar "só a renovação do AbacatePay". A renovação reativa já roda em produção e não passa por esta chave, para não derrubar um fluxo que funciona. A chave ficou restrita ao único comportamento novo e irreversível: cancelar o Asaas.
- **Revisão (dono, 2026-12-28):** "Todo novo pagamento será responsável por migrar, não existe migração manual dos pagamentos." O corte do D10 deixa de depender da chave e roda em todo pagamento confirmado. A chave passa a ligar só o cron que repassa a carteira no vencimento, sem pagamento. O risco que motivou a chave fica coberto pela conferência do próprio corte, que relê as cobranças e falha se alguma seguir em aberto.
- **Status:** decidido em 2026-11-25, revisto em 2026-12-28.

## D12. E-mail da carência: dois avisos, com link para a página de pagamento

- **Decisão:** o cron `overdue-reminder` (já existente) ganhou um passo antes dos degraus: envia ao master, durante a carência, dois avisos de que o ciclo está se encerrando. O primeiro sai quando a conta é vista como `past_due` (dias 0 a 3 de atraso). O segundo sai no último dia antes do modo somente leitura (dia 4). Cada aviso tem a data limite da carência e o botão para a página de pagamento (`/pagamento/[supabaseId]`; antes da D15 era `/billing-grace-payment`).
- **Dedupe:** um aviso por ciclo de atraso, gravado em `SubscriptionChangeLog` com `eventType` nulo e `changeType` próprio (`delinquency_grace_started`, `delinquency_grace_last_day`). Fica nulo para não contar como transição "overdue" nas métricas de ciclo de vida. Sem migration.
- **Regra dos dias:** `resolveGraceNotice` em `lib/billing/delinquency-tier.ts`. Não altera `resolveDelinquencyTier` nem o acesso.
- **Texto:** `lib/billing/delinquency-reminder-copy.ts`. Cita os prazos (mensal, trimestral, semestral ou anual) e que usuários e times adicionais aparecem antes de pagar.
- **Dependência:** os avisos dependem do status `past_due`, o mesmo que define a carência (`resolveBillingGraceUntil`). Para contas do roteador, quem marca `past_due` é o D14.
- **Status:** decidido em 2026-11-25. Dias confirmados pelo dono.

## D14. Conta do roteador vira `past_due` por data (cron `subscription-overdue-transition`)

- **Achado:** só o webhook `PAYMENT_OVERDUE` do Asaas, a sincronização com o Asaas e o Member PRO marcavam `past_due`. Conta paga pelo roteador ficava `active` depois do vencimento, e `AccountAccessDecisionService` manda `active` com vencimento passado direto para `restricted`: sem carência, sem aviso, sem somente leitura.
- **Decisão:** cron diário `/api/v1/billing/cron/subscription-overdue-transition` (06:30 UTC, antes do `overdue-reminder`) marca `past_due` a assinatura `active` com `provider` preenchido cujo vencimento passou (mesma regra de data do acesso, `lib/billing/due-date.ts`), grava `overdue` na linha do tempo e deixa a carência e os avisos do D12 funcionarem.
- **Vencimento efetivo (revisão do PR #1432):** a listagem e a comparação usam o mais antigo entre a assinatura e o perfil, o mesmo que a decisão de acesso usa (`resolveEffectiveNextDueDate`). Antes só a data da assinatura contava, e conta com o perfil mais antigo ficava restrita sem passar por `past_due`, sem carência e sem aviso.
- **Janela estreita:** só contas vencidas dentro da carência (5 dias). Quem venceu antes já está bloqueado e continua assim: não é reaberto para somente leitura nem recebe uma onda de e-mails de corte na primeira execução.
- **Segurança:** `markPastDueIfStillDue` só muda a conta se ela continua `active` com o mesmo vencimento, então um pagamento que avançou o vencimento no meio do caminho não é revertido. Idempotente.
- **Escopo:** só contas com `provider` preenchido (roteador). Conta legada com assinatura no Asaas continua marcada pelo Asaas até o corte do D10.
- **Efeito de produto a revisar:** contas do roteador vencidas há 1 a 5 dias passam a ter carência e somente leitura em vez de `restricted` imediato. É o comportamento pedido (carência, depois somente leitura), mas muda o acesso de quem hoje cai direto em `restricted`.
- **Status:** decidido em 2026-11-25.

## D13. Renovação com usuários e times adicionais; prazo anterior pré-selecionado

- **Já existe:** a cotação de cada prazo soma plano, usuários adicionais (mensalidade vezes meses) e times adicionais (preço único do período); o anual inclui usuários ilimitados e não cobra por usuário. A tela lista cada usuário e time, deixa desmarcar quem não continua e já pré-seleciona o prazo anterior da conta.
- **Corrigido (servidor):** conta legada guardava `YEARLY` ou `SEMIANNUALLY` e abria no primeiro prazo da lista. A cotação devolve o prazo normalizado (`annual`, `semiannual`), então o pré-selecionado funciona para todas as contas.
- **Tela:** aviso a quem perde o ilimitado ao sair do anual, com os valores, controle "Manter usuários ilimitados (plano anual)" e linha "Inclui R$ X de usuários adicionais" em cada prazo. Briefing [aprovado em 2026-11-25](design/renovacao-usuarios-adicionais.md). Implementada; falta a verificação renderizada.
- **Status:** decidido em 2026-11-25.

## D15. Checkout de regularização em tela própria, fora do shell da conta

- **Problema:** a regularização abria dentro do layout da conta (com sidebar), como se o master estivesse usando o app. Para quem está pagando, isso mistura navegação do produto com um fluxo de cobrança.
- **Decisão:** o checkout de regularização mora em `/pagamento/[supabaseId]`, num layout próprio (`app/pagamento/[supabaseId]/layout.tsx`) com cabeçalho enxuto (logo e "Sair") e sem sidebar. O usuário continua logado: a rota exige sessão e só o dono da conta (o `supabaseId` da URL igual ao usuário logado) vê o checkout; os demais voltam ao próprio dashboard.
- **Rota antiga:** `/[supabaseId]/billing-grace-payment` responde 308 para `/pagamento/[supabaseId]` (`resolveLegacyBillingGracePaymentPath`, aplicado em `proxy.ts`). Os links do banner, do painel, do modo leitura, da página de assinatura e do e-mail de inadimplência apontam para a rota nova.
- **Sessão no servidor:** o helper `getServerSessionUserId` (`lib/supabase/server-session-user.ts`) resolve o usuário como o bootstrap da conta faz, aceitando também o cookie assinado do E2E. Sem ele, a página mandava o E2E ao login.
- **Briefing:** [design/checkout-pagamento-dedicado.md](design/checkout-pagamento-dedicado.md), aprovado pelo dono em 2026-11-26 (rota `/pagamento/[supabaseId]`).
- **Status:** decidido e implementado em 2026-11-26 (`1e6a8a88c`, `572020153`, `38595f69a`; PR #1431).

## D16. Checkout de add-on exige login

- **Decisão:** `/addon-checkout/[pendingActionId]` deixou de ser público. O proxy trata `/addon-checkout/` e `/pagamento/` como páginas de sessão obrigatória (`SESSION_REQUIRED_PAGE_PREFIXES` em `lib/proxy/route-access.ts`); sem sessão, vai para `/sign-in?next=<caminho>` e volta para a mesma URL.
- **Limite conhecido:** a proteção é da página. A API `/api/v1/addon-checkout/[pendingActionId]` continua acessível pelo id da cobrança, como antes. Exigir que o usuário pertença ao time da cobrança na API é um endurecimento à parte, que não foi feito.
- **Efeito:** o E2E do add-on precisa da sessão de teste (`injectE2eAuthCookie`).
- **Cabeçalho:** o add-on manteve o cabeçalho do `PublicCheckoutShell`. O cabeçalho com "Sair" não foi adicionado ali, porque ficava duplicado e com o botão ilegível sobre o fundo claro. Pendência de produto.
- **Status:** decidido pelo dono em 2026-11-26; implementado na página e no proxy. API: pendente.

## D17. Confirmação final com contador de 5 segundos, sem cancelar

- **Decisão:** depois do pagamento confirmado, a tela de sucesso (renovação "Assinatura reativada" e add-on "Pagamento confirmado") mostra "Você será levado ao Corretor Studio em N s." e o botão "Ir agora". O redirecionamento usa navegação completa, para o dashboard recalcular o acesso já pago. Componente: `components/checkout/CheckoutAutoRedirect.tsx`.
- **Sem cancelar:** a primeira versão tinha um botão "Cancelar" e uma mensagem de redirecionamento cancelado. O dono pediu para retirar em 2026-11-26.
- **Destino:** `/[supabaseId]/dashboard`. O briefing aprovado dizia "entrada da conta (`/[supabaseId]`)", mas essa raiz não tem página e daria 404. O dashboard é o destino que a tela de renovação já usava.
- **Status:** decidido e implementado em 2026-11-26. Não verificado: confirmação do add-on com pagamento confirmado de verdade (só a renovação foi vista, com o pagamento simulado no navegador).

## D18. Botão "Regularizar assinatura" no painel "Acesso não liberado"

- **Problema:** o painel de bloqueio por falta de módulo não oferecia caminho para o master pagar, mesmo quando a causa era a assinatura em carência ou somente leitura.
- **Decisão:** o painel (`FeatureBlockedPanel`) mostra o botão "Regularizar assinatura" só quando o usuário é o master e a conta tem cobrança pendente (carência ativa ou `read_only`). A regra é `canOfferPaymentFromBlockedFeature` (`app/[supabaseId]/components/accountAccessRecovery.ts`). Sem cobrança pendente, ou para quem não é master, o painel segue só com o texto.
- **Briefing:** [design/regularizar-assinatura-painel-bloqueado.md](design/regularizar-assinatura-painel-bloqueado.md), aprovado pelo dono em 2026-11-25.
- **Status:** decidido e implementado em 2026-11-25 (`039ba5d15`).

## D19. Baixa externa para toda fatura, com schema novo

- **Decisão (2026-11-29):** toda fatura do backoffice precisa poder receber regularização externa. O dono autorizou criar schema novo para a cobrança avulsa e para a renovação recorrente.
- **O que foi criado:** coluna `BackofficePayment.externalPayment Json?` (cobrança avulsa de cliente do backoffice) e o model `InvoiceExternalPayment`, único por `(asaasPaymentId, asaasAccount)`, para renovação recorrente e cobrança Asaas sem vínculo local. Uma migration, `20261130005300_baixa-externa-cobranca-avulsa-e-renovacao.sql`, idempotente, com RLS só para `service_role`. **Não aplicada em nenhum banco.**
- **Regra de renovação aplicada (a confirmar pelo dono):** reaproveita `resolveRenewedPeriod`, a mesma da regularização paga (vencimento anterior mais um ciclo, com o ciclo de `ProfileSubscription.subscriptionCycle`; ciclo desconhecido segue a regra legada de 30 dias a partir da baixa). A assinatura fica `active` e o vencimento avança em `Profile` e `ProfileSubscription`. Travas acrescentadas: não mexe em assinatura `canceled` e não avança quando o vencimento da fatura é anterior ao vencimento atual (ciclo já coberto). `subscriptionEndDate` não muda.
- **Atomicidade:** registro, renovação e cancelamento da cobrança no Asaas rodam numa transação; se o cancelamento falhar, tudo é desfeito.
- **Fora da baixa:** compras por provedor, `BillingGracePayment` e `BackofficeAdhesionPayment` não aparecem na aba Faturas; listá-los é pré-requisito para a baixa.
- **Status:** decidido em 2026-11-29; implementado na branch de integração; migration pendente de aplicação pela pipeline.

## D20. A baixa externa emite a notificação de venda

- **Decisão (2026-11-29):** quando a baixa externa efetiva uma compra, ela emite a mesma notificação que o webhook (`emitPurchaseConfirmedNotification`), com `provider` e `paymentMethod` `EXTERNAL`.
- **Origens:** ação pendente, compra de plataforma, ordem de alteração, adesão (só quando a última parcela fecha a adesão), renovação (`subscription_renewal`) e cobrança avulsa. Nova origem `standalone_charge` ("Cobrança avulsa") para a cobrança avulsa do backoffice e para a cobrança Asaas sem assinatura.
- **Duplicidade:** a chave de idempotência do notificador é `saleOrigin + paymentId`, e cada baixa só efetiva uma vez. Só emite quando a baixa deu certo.
- **E-mail do comprador (2026-11-30):** a cobrança avulsa busca o e-mail do cliente no cadastro (`findBuyerEmail`); se a busca falhar, a venda sai com e-mail vazio em vez de perder a notificação. O webhook de `BACKOFFICE_PAYMENT` hoje não notifica.
- **Valor da ordem de alteração (2026-11-30):** a notificação usa `chargeAmount` (o que foi cobrado), com `targetAmount` e `amount` só como reserva.
- **Trilha da ordem de alteração (2026-11-30):** o evento `CHANGE_ORDER_PAID_EXTERNALLY` é gravado com `recordEvent`, que propaga o erro; se a gravação falhar, a ordem não é aplicada.
- **Reaplicação de créditos de e-mail (2026-11-30):** se a compra de créditos já está paga com a baixa gravada mas os créditos não foram aplicados, repetir a baixa só reaplica os créditos (idempotente). Outras compras pagas continuam recusadas.
- **Status:** decidido em 2026-11-29; implementado na branch de integração.

## D21. Simulador de planos em somente leitura é só consulta

- **Decisão (2026-11-29):** em somente leitura o simulador permite apenas consultar os cálculos já feitos. Não cria cotação, não gera novo cálculo, não edita, duplica, exclui nem envia.
- **Como:** em leitura, `PlanSimulatorHook` não chama `/simulate` nem faz autosave (PATCH); a tela mostra `SavedQuoteSummary` com o resumo salvo e uma frase de explicação. O servidor continua recusando `/simulate` em leitura (não se usa `allowReadOnlyWrites` para ele).
- **Limite:** `PlanQuote` guarda as entradas (`state`) e um `resumo` (`min`, `nops`, `vidas`), mas **não as linhas do resultado** (operadoras, planos, preços). Em leitura aparecem as entradas salvas, a quantidade de planos na proposta e o menor valor. Para mostrar nomes de planos e operadoras seria preciso persistir um snapshot das linhas junto com a cotação (mudança de schema e de backend), o que não foi decidido.
- **Status:** decidido em 2026-11-29; implementado na branch de integração.

## D22. Entradas de escrita por URL direta ficam fechadas em somente leitura

- **Decisão (2026-11-29):** em leitura, abrir por URL uma tela de criar ou editar redireciona para a lista correspondente, mantendo o banner de somente leitura.
- **Como:** a função pura `getReadOnlyWriteEntryRedirectHref` (`app/[supabaseId]/components/accountAccessReadOnly.ts`) devolve a lista ou `null`; o `AccountAccessGate` renderiza `ReadOnlyRedirect` em vez de montar o editor, então não há flash. O redirecionamento é no cliente, no ponto central.
- **Fecham:** `/forms/new`, `/forms/[formId]`, `/landing-pages/new` (também com `?edit=`), `/email/templates/new` e `/email/templates/[id]`, `/integrations/webhooks/inbound/new` e `outbound/new`.
- **Ficam abertas:** `/forms/[formId]?preview=1` (só renderiza o formulário), `/landing-pages` e `/landing-pages/analytics` (consulta) e o detalhe de webhook `[id]` (Configuração, Logs e Guia). Não existe modo de visualização do template de e-mail; ele fecha inteiro.
- **Status:** decidido em 2026-11-29; implementado na branch de integração. Não verificado no navegador.

## D23. API do checkout de add-on exige sessão e posse

- **Decisão (2026-11-29):** a exigência de login do D16 vale também para a API. `GET /api/v1/addon-checkout/[id]`, `.../status`, `PATCH .../billing-type` e `POST .../pay` respondem 401 sem sessão, 404 para id inválido ou ação inexistente e 403 para usuário sem relação com a conta.
- **Quem passa (substituído em 2026-11-30 por D27: o gerente deixou de passar):** o master dono da ação (`PendingAction.masterId`), o patrocinador da conta (`master.sponsorMasterId`) e qualquer perfil ativo com `TeamMember` de papel `manager` ou `backoffice` em time não deletado do master. Qualquer gerente do master pode ver e pagar, não só o delegado; isso evita quebrar o link encaminhado. Restringir ao criador exigiria `payload.requestedByProfileId`, que nem sempre existe.
- **Fora desta decisão:** `/api/v1/platform-checkout` e `/api/v1/payment-provider-payment/[purchaseId]` já exigiam sessão e confirmavam o dono da compra.
- **Status:** decidido em 2026-11-29; implementado na branch de integração. Consulta de acesso testada só com mocks.

## D24. Renovação na baixa de fatura recorrente

- **Decisão (2026-11-30):** o dono confirmou a regra atual. A baixa externa de fatura recorrente usa `resolveRenewedPeriod` com dois travamentos: recusa ciclo cancelado e ciclo já coberto, para não estender um período que já foi pago ou encerrado.
- **Status:** decidido em 2026-11-30; já implementado, sem mudança de código. A regra de período foi complementada pela D31.

## D25. E-mail de inadimplência só na carência, para o master

- **Decisão (2026-11-30):** o e-mail de cobrança sai só nos dois avisos da carência (início e último dia), para o `profile.email` do master dono da assinatura. A conta que já entrou em modo somente leitura não recebe mais e-mail; o aviso dela é o banner dentro do app.
- **Link do e-mail (confirmado pelo dono em 2026-12-01):** o e-mail não leva link de cobrança do provedor. O link abre o checkout do Corretor Studio em `/pagamento/<supabaseId>`, onde o master paga; sem `supabaseId` o link cai em `/sign-in`. Nenhuma cobrança nova é gerada só pelo aviso.
- **Removido:** o envio dos degraus `crm_only` (dia 5) e `cut_off` (dia 15), o cursor persistido de varredura do cron, `findPastDueSubscriptionsForDunning`, `resolveDelinquencyTier`, `isAllowedUnderCrmOnly` e os textos dos dois degraus. O cron `overdue-reminder` passou a varrer só a carência.
- **Fora desta decisão:** a regra de acesso (quem decide é `AccountAccessDecisionService`) não mudou. **Não verificado:** o cron lê assinaturas `past_due` e não consulta a decisão de acesso, então conta anual, Member PRO ou com concessão `BillingAccessGrace` que esteja `past_due` ainda pode receber o aviso de carência mesmo liberada. Medir em produção antes de decidir se filtra.
- **Status:** decidido em 2026-11-30; implementado na branch de integração, com testes de unidade. Não rodado contra o banco real.

## D26. Aviso de carência dentro do app

- **Decisão (2026-11-30):** a carência também avisa dentro do app, só para o master, com o prazo e o botão "Regularizar assinatura".
- **Status:** decidido e implementado em 2026-11-30 (`GraceAccessBanner`, ligado em `LayoutContent.tsx`); briefing em [design/aviso-carencia-no-app.md](design/aviso-carencia-no-app.md), aprovado no chat. Testado em unidade; não renderizado no navegador (Postgres local indisponível).

## D27. Add-on: gerente cria, master paga

- **Decisão (2026-11-30):** o gerente com delegação pode criar o add-on; quem paga é o master (ou o patrocinador). O master recebe o e-mail com o link, entra e cai no checkout. Substitui, em D23, a regra de que qualquer gerente do master vê e paga.
- **Status:** decidido e implementado em 2026-11-30; briefing em [design/addon-pagamento-so-master.md](design/addon-pagamento-so-master.md), aprovado no chat. A API nega o gerente com 403 e as telas de Times e Usuários mostram "Aguardando o pagamento do master". Testado em unidade; sem E2E do gerente negado (falta uma conta de gerente no seed) e não renderizado no navegador.

## D28. Upgrade de prazo da assinatura pelo master

- **Decisão (2026-11-30):** na página de assinatura, só o master pode fazer **upgrade de prazo**, nunca downgrade. Upgrade é ir para um prazo mais longo no mesmo plano: o mensal vai para trimestral, quadrimestral (se o plano tiver preço), semestral ou anual; o anual não tem upgrade. A página mostra o plano atual (nome, prazo e valor).
- **Valor (D28c):** o master paga o prazo novo cheio menos o crédito linear dos dias não usados do prazo atual (`app/api/shared/billing/cycleUpgrade.ts`). O prazo novo começa na confirmação do pagamento: novo vencimento = data da confirmação mais os meses do prazo. Exemplo: mensal de R$ 100 com 15 dias sobrando para anual de R$ 1.000 paga R$ 950. O pró-rata do backoffice não serve (daria R$ 0 para um prazo mais longo e mais barato por dia), e a ordem de alteração dele cobra só pelo Asaas.
- **Pagamento (D28b):** nova ação pendente `upgrade_subscription_cycle`, paga pelo checkout de add-on (roteador de provedor, PIX e cartão, só master e patrocinador). O cartão cobra o mesmo valor do PIX, à vista (`maxInstallments: 1`). Quem ainda tem assinatura recorrente no Asaas é cortado dela na confirmação, pelo mesmo corte da renovação, para não ser cobrado em duplicidade.
- **Mudança entre a criação e o pagamento (revisão de segurança, 2026-11-30):** o payload guarda o prazo e o vencimento da criação. Ao confirmar o pagamento, a aplicação relê a assinatura na mesma transação e só aplica se continuar `active`, com o mesmo prazo e o mesmo vencimento, e se o prazo novo ainda for maior que o atual. Se não, a ação falha com "revisão manual" e nada é gravado: o pagamento já recebido precisa de revisão (estorno ou aplicação manual pelo backoffice). Sem isso, um pagamento antigo poderia rebaixar o prazo.
- **Cotação vencida (segunda revisão de segurança, 2026-11-30):** o crédito é calculado na criação, então a aplicação de um pagamento normal recusa se a ação tem mais de 24 h (`CYCLE_UPGRADE_QUOTE_TTL_MS`, a mesma validade do checkout de add-on); o pagamento vai para revisão manual. Baixa externa e dispensa do backoffice não passam por essa trava: são decisão do operador.
- **Onde se impõe:** o servidor recalcula o valor e recusa (422) prazo igual, menor, anual, sem preço, assinatura que não esteja ativa ou sem vencimento futuro; gerente recebe 403. A tela só espelha: sem botão para quem não é master, em carência, leitura, atraso ou vitalícia.
- **Créditos de e-mail:** nada construído. A aba continua desligada por `EMAIL_CREDITS_PURCHASE_ENABLED = false`.
- **Banco (D28d):** migration `20261130131916_pending-action-upgrade-subscription-cycle.sql` (só `ADD VALUE` no enum `pending_action_type`). Não aplicada em nenhum banco remoto; só a pipeline aplica, depois do merge, com autorização do dono.
- **Limites conhecidos:** o crédito usa o total da renovação do prazo atual como "o que foi pago" (não o histórico de pagamentos); a ordem de alteração do backoffice segue como estava; sem teste E2E (o seed não tem conta master com assinatura ativa e vencimento futuro); pagamento real só no sandbox, indisponível hoje.
- **Status:** decidido e implementado em 2026-11-30; briefing em [design/upgrade-assinatura-master.md](design/upgrade-assinatura-master.md).

## D29. Página de assinatura em uma coluna, sem blocos

- **Decisão (2026-11-30):** o dono apontou a grade de cartões da página de assinatura como erro de design; o conteúdo precisa fluir como uma página só. A aba "Resumo" passou a ser uma coluna de leitura (máximo de 768 px) com seções separadas por uma linha fina: Seu plano (com o upgrade de prazo na própria página), Capacidade, Cobrança, Créditos (só master) e Cliente. Sem cartões, sombra nem ícone por seção.
- **Removido:** `SubscriptionHeroCard`, `SubscriptionPermanentHeroCard`, `SubscriptionResourceCard`, `SubscriptionPeriodCard`, `SubscriptionBillingBreakdownCard`, `SubscriptionCustomerCard` e o diálogo de upgrade. Saem junto o "Último sync" e a "Referência" do cliente, dados técnicos sem sentido para o usuário. Datas ficam só em números (dd/mm/aaaa).
- **Mantido:** regras de acesso, avisos de cancelada e atrasada, aba Faturas, diálogo de créditos e de detalhes, e o servidor do upgrade.
- **Créditos de e-mail desligados na página:** a aba "Créditos de e-mail" e a compra seguem ocultas porque `EMAIL_CREDITS_PURCHASE_ENABLED` é `false` (`lib/email/email-credits-availability.ts`, desligado pelo dono em 2026-11-07; `/adquirir/creditos` mostra a página de indisponível). A seção "Créditos" do Resumo, só para o master, é outra coisa: ajusta a capacidade de times e usuários. A regressão E2E em `subscription.spec.ts` garante a aba e o botão "Comprar" ausentes enquanto a venda estiver desligada.
- **Status:** decidido e implementado em 2026-11-30; briefing em [design/pagina-assinatura-sem-blocos.md](design/pagina-assinatura-sem-blocos.md). Verificado por testes de unidade e por renderização com dados de exemplo; a página real não foi vista.

## D30. Virada da carência em 2026-11-30 e Member PRO perdido

- **Decisão (2026-11-30, ajustada em 2026-12-06):** quem já estava vencido (`past_due`, inclusive vencido há meses) ganha carência na virada de `06/12` até o **fim do dia 09/12** em Brasília (`2026-12-10T03:00:00Z`), e depois entra em somente leitura. Quem vence depois da virada segue vencimento + 5 dias. Constantes e regra em `lib/billing/grace-rollout.ts`; `resolveBillingGraceUntil` e `resolveMemberProLossGraceUntil` (`billingGraceWindow.ts`) são a fonte única e a regra só vale com o relógio em `06/12` ou depois.
- **Member PRO perdido:** mesma regra (5 dias depois da expiração, ao menos até o fim do dia 09/12) e depois somente leitura. "Perdido" é Member PRO que **de fato expirou**: um que ainda não começou ou sem data de expiração nunca concedeu acesso e segue restrito, e assinatura cancelada também segue restrita (achados da revisão de segurança, 2026-11-30); com assinatura suspensa vale a regra da suspensa (leitura direta). Com assinatura paga em dia o Member PRO perdido não tira o acesso. Aplicado igual em `AccountAccessDecisionService` e `FeatureAccessService`; na leitura o CRM continua visível.
- **Nenhum time em acesso pausado** pelos caminhos de atraso e de Member PRO perdido: `past_due` sem data de vencimento e assinatura ativa com vencimento já passado (que a rotina de atraso ainda não marcou) também seguem a carência e depois a leitura. Continuam restritos: banimento, `canceled` e status desconhecido.
- **Assinatura suspensa (decisão de 2026-12-01: "Suspensos passam a leitura, cancelados e banidos não"):** `suspended` vai direto para somente leitura, sem carência, em `AccountAccessDecisionService` (`reason: "suspended"`), `FeatureAccessService` (modo `read_only`, plano do dono e CRM visíveis) e na coluna de acesso do backoffice (`resolveBackofficeAccessMode`). Uma concessão ativa do Backoffice ainda libera o acesso completo, e Member PRO vigente, assinatura permanente e anual seguem acima. `canceled` e conta banida continuam em acesso pausado, e a decisão fecha o ponto que estava aberto.
- **Avisos:** o e-mail e a faixa do app mostram o último dia de acesso (09/12); no dia 09/12 o aviso é o do último dia. Quem recebeu aviso antes da virada recebe de novo, uma vez, porque a data mudou. A rotina que marca `past_due` deixa de limitar por vencimento durante a virada, para as contas vencidas há meses também entrarem na carência e receberem aviso.
- **Dados:** a migration `20261130214933_encerra-concessoes-acesso-temporario.sql` encerra todas as concessões `billing_access_graces` ativas (marca como resolvidas, sem apagar). Autorizada pelo dono no chat em 2026-11-30 ("a partir daqui vamos passar a cobrar corretamente"). As migrations rodam no merge do PR (integração do Supabase), então as concessões acabam junto com a entrada do código. Reversível por concessão (ver o comentário da migration).
- **Limites:** o cron de aviso continua sem consultar a decisão de acesso (conta anual, Member PRO ativo ou assinatura permanente em `past_due` ainda pode receber o aviso); o e-mail não cobre o Member PRO perdido (não é `past_due`); a faixa do app diz "Assinatura vencida" também para o Member PRO perdido.
- **Status:** decidido e implementado em 2026-11-30 na branch `feature/carencia-vencidos-inicio-em-2026-11-30`; testes de unidade com relógio congelado dentro e fora da janela.

## D31. Atraso maior que o prazo pago conta da data do pagamento

- **Decisão (dono, 2026-12-28):** o período pago continua somado ao vencimento antigo. Só quando esse período já teria terminado na data do pagamento, ele conta a partir do pagamento.
- **Por quê:** quem pagava com mais de um ciclo de atraso recebia um vencimento já passado e continuava bloqueado mesmo tendo pago.
- **Onde vale:** `resolvePaidPeriod` (`app/api/shared/billing/renewalQuote.ts`) é a fonte única da cotação mostrada na página de pagamento, da confirmação do pagamento e da baixa externa de fatura recorrente (D19, D24). Na baixa externa conta a data em que ela é registrada.
- **Limite:** o corte é o fim do período, sem mínimo de dias. Quem paga pouco antes dele segue pela regra normal e recebe só os dias que restam.
- **Status:** decidido e implementado em 2026-12-28.

## D32. Aba Faturas do backoffice mostra toda cobrança, de qualquer provedor

- **Decisão (dono, 2026-12-29):** o backoffice vê todas as faturas do cliente (pagas, pendentes e canceladas), com histórico de tentativas e avisos por fatura, consulta por provedor agnóstico e envio do comprovante na baixa externa.
- **Causa da aba vazia:** a leitura só consultava o provedor antigo, as ações pendentes e as baixas. Adesões (`BackofficeAdhesionPayment`) e renovações (`BillingGracePayment`) pagas pelo provedor atual nunca entravam.
- **Como funciona:** cada origem implementa `InvoiceSource` (`app/api/services/backofficeInvoices/`). Cobrança que só existe no provedor é lida pela capacidade neutra `CHARGE_HISTORY`. Uma origem que falha não derruba a lista: a resposta traz `incompleteSources` e a tela avisa.
- **Histórico:** canal novo de aviso é uma implementação de `InvoiceNotificationSource` registrada na composição, sem mudar rota nem tela.
- **Baixa externa:** toda fatura pendente aceita baixa. Todas as tentativas da fatura são conferidas no provedor; cobrança aberta ou já paga lá recusa a baixa, para o cliente não pagar duas vezes.
- **Comprovantes:** até cinco por baixa, em bucket privado (`payment-proofs`), lidos por link temporário gerado depois da checagem de acesso. Sobem um por requisição, antes da baixa, por causa do limite de corpo das funções (4,5 MB). Se a baixa for recusada, os arquivos ficam no bucket: apagá-los pelo nome recebido poderia remover o comprovante de uma baixa já gravada.
- **Banco:** `20261229134734_billing-grace-payments-external-payment.sql` `20261229134735_create-payment-proofs-bucket.sql` e a de `invoice_external_payments.additional_proof_urls`. Não aplicadas em nenhum banco remoto.
- **Limites:** cancelar cobrança do provedor atual continua fora. E-mails antigos sem `sourceId` e a confirmação de assinatura não aparecem no histórico. Tentativa de adesão sem conta criada continua só na tela de Adesões.
- **Status:** implementado em 2026-12-29; briefing em [design/faturas-backoffice.md](design/faturas-backoffice.md).

## Pontos abertos sem decisão do dono

- **Redirecionamento automático sem cancelar (WCAG 2.2.1).** A tela de confirmação leva ao app em 5 segundos e só tem "Ir agora". O critério 2.2.1 do WCAG pede que limites de tempo possam ser desligados ou ajustados; quem lê devagar ou usa leitor de tela pode ser levado antes de terminar. O dono retirou o "Cancelar" de propósito (D17) e, em 2026-11-29, disse não conhecer o critério. Segue como decidido; revisitar se a acessibilidade for requisito.
