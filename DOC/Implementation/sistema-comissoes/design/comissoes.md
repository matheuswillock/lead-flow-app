# Briefing: tela Comissões

**Status:** aprovado pelo dono no chat em 2026-12-01, com um ajuste: SDR e closer só podem ser membros do time (sem opção "Outro" nem nome livre).
**Superfície:** app autenticado (shell com sidebar), modo **Operate**. Rota `app/[supabaseId]/comissoes`.
**Origem:** sistema de comissões que o dono usava em HTML único (refeito do Lovable), trazido para dentro do produto.

## Decisões do dono (2026-12-01)

- Vendas vêm do CRM (venda finalizada com valor, operadora, SDR e closer) e também por lançamento manual.
- Disponível para todas as corretoras, sob o mesmo `featureSlug` da Carteira (`CRM_WALLET`).
- Somente gestor (`managerOnly`), igual à Carteira. Operador não vê o menu e recebe 403 na API.
- Sem teto de percentual: cada corretora lança o percentual que quiser (validação apenas `> 0` e `<= 1000%` como trava de digitação).
- Cada 100% vira uma parcela (280% = 100% + 100% + 80%). Parcelas mensais: a 1ª no mês da vigência, as seguintes nos meses seguintes. Recebimento marcado à mão.

## 1. Resumo

O gestor controla quanto a corretora tem a receber de comissão por venda de plano de saúde: valor bruto, parcelas recebidas e pendentes, antecipação com taxa e quem vendeu (SDR e closer). Hoje isso vive fora do produto. A tela fecha o ciclo do funil: o lead vira venda no CRM e a venda vira comissão aqui.

## 2. Ação principal

Saber em segundos quanto falta receber e marcar a parcela que caiu como recebida.

## 3. Direção visual

- **Cor:** Restrained (padrão do produto). Laranja só na ação primária e no estado atual; status de parcela com os pares `--semantic-success` (recebida), `--semantic-warning` (vence no mês), neutro (futura), `--semantic-danger` (atrasada).
- **Cena:** gestor na mesa do escritório, tela clara do dia a dia, no começo do mês conferindo o extrato da operadora contra o que esperava receber. Tema segue o do app (claro e escuro com os tokens).
- **Referências:** extrato/payouts do Stripe Dashboard (linha por pagamento com status), listas do Linear (densidade sem peso), a própria Carteira do Corretor Studio (filtros e tabela).

Sondagem visual por imagem: pulada, este ambiente não tem geração de imagem nativa.

## 4. Escopo

Produção, uma tela com painel lateral de lançamento/edição, componentes shadcn existentes. Entrega por PR.

## 5. Layout

1. **Cabeçalho:** título "Comissões", subtítulo curto, ação primária "Lançar comissão". Seletor de período (mês/ano, padrão: ano corrente).
2. **Faixa de números (4 itens em uma linha, sem cards individuais):** A receber (pendente), Recebido, Comissão bruta, Vendas no período. Linha única com divisores, não o template hero-metric.
3. **Aviso de vendas do CRM sem comissão:** linha discreta "N vendas do CRM sem comissão lançada" com ação "Lançar". Abre a lista dessas vendas para lançar uma a uma com os dados já preenchidos (cliente, operadora, valor, SDR, closer, vigência). Só aparece se N > 0.
4. **Abas:** "Vendas" (padrão) e "Por mês".
   - **Vendas:** tabela com cliente, operadora (badge de operadora existente), vigência, valor da venda, %, comissão bruta, trilho de parcelas, SDR, closer. Trilho de parcelas = segmentos proporcionais ao % de cada parcela, coloridos pelo status. Clique na linha abre o detalhe no painel lateral: parcelas com mês previsto, valor, status e botão "Marcar recebida"/"Desfazer".
   - **Por mês:** tabela mensal com comissão bruta gerada, 1ª parcela, recebido, a receber e % médio.
5. **Filtros (acima da tabela, padrão da Carteira):** busca por cliente, operadora, SDR, closer, status (com pendência, quitadas, antecipadas).
6. **Mobile (360 px):** faixa de números em grade 2x2, tabela vira lista de linhas empilhadas (cliente + valor + trilho), painel lateral vira tela cheia (Sheet inferior).

## 6. Estados

- **Carregando:** Skeleton da faixa e de 8 linhas.
- **Vazio sem nada:** explica que a venda finalizada no CRM aparece aqui para lançar e oferece "Lançar comissão".
- **Vazio por filtro:** "Nenhuma comissão com esses filtros" + "Limpar filtros".
- **Erro de carga:** mensagem + "Tentar de novo".
- **Salvando/marcando:** botão travado no primeiro clique, toast de sucesso/erro (sonner).
- **Antecipada:** linha com badge "Antecipada", todas as parcelas recebidas de uma vez, mostrando bruto, taxa e líquido.
- **Parcela atrasada:** mês previsto já passou e não recebida.
- **Venda do CRM excluída/cancelada:** a comissão fica, com o vínculo perdido indicado como "venda removida do CRM".

## 7. Interação

- "Lançar comissão" abre Sheet lateral com formulário (`FieldGroup`/`Field`): cliente, operadora, SDR e closer (selects apenas com membros do time ativo; closer obrigatório, SDR opcional porque há venda fechada sem pré-venda; ambos validados na API contra os membros do time), origem (texto livre), produção (texto livre), valor da venda, % da comissão, vigência, antecipação (switch) e taxa da antecipação (%). Prévia ao vivo das parcelas e do líquido enquanto digita.
- Vinda do CRM: mesmo formulário, preenchido, com a venda vinculada (não duplica: uma comissão por venda finalizada).
- Editar e excluir a partir do detalhe; exclusão com AlertDialog.
- Marcar parcela recebida grava a data de hoje; desfazer volta a pendente.

## 8. Textos

Título "Comissões"; subtítulo "Quanto a corretora tem a receber por venda, parcela a parcela." Rótulos: "A receber", "Recebido", "Comissão bruta", "Vendas", "Parcelas", "Antecipada", "Taxa da antecipação", "Líquido", "Marcar recebida", "Desfazer". Sem caixa alta decorativa, sem travessão.

## 9. Referências impeccable para a implementação

layout.md (faixa de números e tabela densa), harden.md (estados), adapt.md (tabela no celular), clarify.md (textos).

## 10. Perguntas abertas

Nenhuma.
