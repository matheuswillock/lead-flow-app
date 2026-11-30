# Briefing: add-on criado por gerente, pago pelo master

**Status:** aprovado pelo dono no chat em 2026-11-30 e implementado. Falta a verificação renderizada. O aviso de sucesso na criação por gerente já existia nas duas telas ("O master recebeu o e-mail com o link de pagamento."); a mudança foi esconder "Ver pagamento" e "Trocar pagamento" de quem não é master e mostrar "Aguardando o pagamento do master". Decisão em [05-decisoes.md](../05-decisoes.md) (D27).

## Superfície

Telas Times (`app/[supabaseId]/teams/page.tsx`) e Usuários (`app/[supabaseId]/manager-users/features/container/ManagerUsersContainer.tsx`), diálogos e linhas de cobrança pendente. Modo **Operate**.

## Estado atual (antes)

O gerente com delegação cria o time ou o usuário adicional e a tela abre o checkout em outra aba (`checkoutUrl`); a linha pendente tem "Pagar" e "Trocar forma de pagamento". A API deixa o gerente ver e pagar. O master já recebe o e-mail com o link (`sendAddOnPendingPaymentEmail`), que pede login e leva ao checkout.

## Decisão de produto (2026-11-30)

O gerente cria o add-on, mas quem paga é o master (ou o patrocinador, que já paga por contas patrocinadas). O gerente não abre nem paga o checkout.

## Direção

- **API:** `AddOnCheckoutAccessUseCase` deixa de liberar `isAccountManager`; o gerente recebe 403 em `addon-checkout/[id]` (detalhes, pagar, status, forma de pagamento). Dono e patrocinador seguem liberados.
- **Criação, ao responder 202:** quando quem criou não é o master, a tela não abre o checkout e mostra o aviso de sucesso "Cobrança criada. Enviamos o link de pagamento para o master." No master, nada muda.
- **Linha pendente para o gerente:** no lugar de "Pagar" e "Trocar forma de pagamento", um texto discreto "Aguardando o pagamento do master". Para o master, as duas ações como hoje.
- Sem componente novo: só condições nas duas telas, com o `isTeamMaster` que elas já têm, e o texto de apoio com tokens existentes.
- E-mail e destinatário não mudam. Se o master abrir o link deslogado, o login devolve ao checkout (`safe-return-path` já aceita `/addon-checkout/`).

## Estados

Master cria (como hoje), gerente cria (aviso, sem checkout), gerente vê pendência (texto de espera), master vê pendência (ações), gerente abre o link por conta própria (403 e mensagem de acesso negado).

## Verificação prevista

- Testes de unidade: `AddOnCheckoutAccessUseCase` (gerente negado, dono e patrocinador liberados) e das duas telas.
- E2E: gerente não consegue pagar; a spec existente do checkout de add-on segue verde para o master.
- Visto no navegador nas duas telas com gerente e com master, em 1280 px e 375 px.
