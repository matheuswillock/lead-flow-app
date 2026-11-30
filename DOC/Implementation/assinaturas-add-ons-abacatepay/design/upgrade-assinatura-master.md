# Briefing: upgrade do prazo da assinatura pelo master

**Status:** aprovado e implementado em 2026-11-30. D28a a D28d confirmadas pelo dono no chat (prazo novo cheio menos crédito; migration do enum). Decisão em [05-decisoes.md](../05-decisoes.md) (D28). A tela foi vista numa renderização com os componentes reais e dados de exemplo (desktop e celular); a página real não sobe localmente (Postgres local quebrado).

## Superfície

Página de assinatura (`app/[supabaseId]/subscription`, aba "Resumo"), no shell com sidebar. Modo **Operate**.

## Pedido do dono (2026-11-30)

- Upgrade na página de assinatura, **só upgrade, nunca downgrade**.
- **Só o master** atualiza a assinatura.
- A página mostra **qual é a assinatura atual**.
- **Créditos de e-mail** não são mais oferecidos; só ficam desabilitados na página de assinatura.
- "Upgrade" é de **prazo**: o mensal pode ir para trimestral, semestral e anual; o anual não tem upgrade.

## O que existe hoje (verificado no código)

- O master não troca de prazo no meio do ciclo. A escolha do prazo só aparece na renovação (`/pagamento/[supabaseId]`, `BillingGraceRenewalChoice`).
- A ordem de alteração do backoffice cobra só pelo Asaas, não muda a data de vencimento e, para um prazo mais longo e mais barato por dia, o pró-rata atual dá R$ 0 (a troca sairia de graça). Não serve como está para o master.
- O checkout de add-on (`/addon-checkout/[pendingActionId]`) já tem PIX, cartão, confirmação com contador, só master e patrocinador (D27) e aplica a ação quando o webhook confirma. Precedente: `update_subscription_credits` altera a assinatura por esse caminho.
- A aba "Créditos de e-mail" já está desligada: `EMAIL_CREDITS_PURCHASE_ENABLED = false` esconde a aba, e `/adquirir/creditos` mostra "indisponível". Nenhuma outra entrada na página. O card "Créditos / Atualizar créditos" é capacidade de usuários e times, não e-mail.
- O cartão de resumo mostra descrição, valor e prazo, sem dizer com clareza qual é o plano.

## Usuário

O master (dono da cobrança) com assinatura `active`, não vitalícia e em prazo menor que o anual. Gerente com delegação e demais usuários não veem a ação, e a API recusa.

## Direção

1. **Plano atual em destaque.** O cartão do topo passa a trazer o nome do plano (produto do catálogo), o prazo, o valor e a próxima cobrança, com os mesmos `Card` e `Badge` e sem cor nova.
2. **Ação "Fazer upgrade de prazo"**, só para o master, `h-11` abaixo de `lg`. Abre um `Dialog` (tarefa curta, foco protegido):
   - lista os prazos **mais longos** que o atual e que o plano atual tem preço (mensal vê trimestral, quadrimestral se existir, semestral e anual; anual não vê nada);
   - para o prazo escolhido mostra o **valor a pagar agora** (prazo novo menos o crédito dos dias não usados do prazo atual), o que muda (novo vencimento) e o valor da renovação seguinte;
   - "Continuar para o pagamento" e "Cancelar".
3. **Sem downgrade em nenhuma camada.** Prazo igual ou menor nunca aparece; a API recusa (422) mesmo em chamada direta.
4. **Pagamento pelo roteador de provedor** (PIX e cartão), em tela própria, reaproveitando o checkout de add-on (login, só master, confirmação de 5 s). O prazo só muda quando o webhook confirma, de forma idempotente.
5. **Anual, carência, leitura, atrasada, vitalícia:** sem botão. O anual mostra "Você já está no maior prazo"; carência, leitura e atraso continuam com o aviso de regularização.
6. **Créditos de e-mail:** nada a construir; segue desligado. O código morto (`EmailCreditsCard`) não é removido aqui.

## Estados

Master com prazo menor que o anual (botão), master no anual (mensagem), carência, leitura ou atrasado (aviso de regularização, sem botão), gerente delegado e demais (sem botão), vitalício (sem botão), upgrade pendente de pagamento (o diálogo mostra "Aguardando o pagamento" com o link, sem criar outra ação), upgrade confirmado (cartão já com o prazo novo).

## Decisões

- **D28a (aprovada).** Upgrade é de prazo, no mesmo plano, para um prazo mais longo. Plano de nível maior não faz parte.
- **D28b (aprovada).** Pagamento pelo roteador de provedor (PIX e cartão), nunca pelo Asaas.
- **D28c (a confirmar).** Valor a pagar agora = preço de tabela do prazo novo menos o crédito linear dos dias não usados do prazo atual (valor pago no prazo atual vezes dias restantes sobre dias do prazo). O prazo novo **começa na confirmação** (novo vencimento = hoje mais o prazo). Exemplo: mensal pago R$ 100, faltam 15 de 30 dias, anual R$ 1.000: crédito R$ 50, paga R$ 950, vence daqui a 1 ano. O pró-rata do backoffice não é usado porque daria R$ 0.
- **D28d (a confirmar).** O banco ganha o valor `upgrade_subscription_cycle` em `pending_action_type` (migration pequena). Ela só vai ao banco remoto pela pipeline, depois do merge, com sua autorização.

## Verificação prevista

- Testes de unidade: regra de upgrade (mais longo sim; igual, menor, sem preço e anual não), valor com crédito, recusa de gerente e de estados bloqueados, idempotência da confirmação, novo vencimento.
- Testes de tela: cartão do plano e diálogo (master, gerente, anual).
- E2E: master vê o plano e o botão; gerente não vê; chamada direta de downgrade recebe 422.
- Visto no navegador em 1280 px e 375 px, com `impeccable` e `design:check`. O pagamento real com o provedor só no sandbox, que não está disponível hoje.
