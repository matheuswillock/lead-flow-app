# Briefing de design: Leads excluídos

**Superfície:** app autenticado (mesma tabela no backoffice). **Situação:** aprovado pelo usuário em 22/12/2026.

## Objetivo
Permitir que o gestor veja o que foi excluído, por quem e quando, e recupere o lead antes do prazo de 30 dias.

## Usuário
Master e managers do time. Chegam preocupados, logo depois de um alerta ou da falta de um lead. Operadores não veem a tela.

## Ação principal
Encontrar o lead e restaurar. Excluir definitivamente é secundário e nunca aparece com o mesmo peso.

## Direção visual
- Contida: tokens de `DESIGN.md`, sem cor nova. Laranja só em "Restaurar"; vermelho só na exclusão definitiva.
- Tema claro e escuro, porque a tela segue a preferência do app.
- Referências: Table Editor do Supabase (densidade e barra de filtros), lixeira do Google Drive (prazo e restauração), Transferências do próprio app (padrão de tabela).

## Escopo
Pronto para produção: tela do app, painel lateral, dois diálogos, tabela no backoffice, aviso de pausa e novo texto do diálogo "Excluir lead".

## Layout
1. Título e uma linha explicando o prazo de 30 dias.
2. Aviso de exclusões pausadas, só enquanto a pausa durar.
3. Busca e filtros em uma linha: período, quem excluiu, SDR, closer, status, origem e prazo. Os filtros ficam na URL.
4. Tabela: lead (nome, código), contato, status, SDR e closer, excluído por e em, origem, "Expira em" e ações.
5. Rodapé: total, 10/25/50/100 por página e navegação.

No celular cada linha vira um item com nome, prazo, quem excluiu e o botão Restaurar; os filtros abrem em um painel.

## Estados
| Estado | O que aparece |
|---|---|
| Carregando | Linhas em esqueleto, com filtros já utilizáveis |
| Vazio | "Nenhum lead excluído nos últimos 30 dias" |
| Filtro sem resultado | "Nenhum lead com esses filtros" e botão Limpar filtros |
| Erro | Mensagem e botão Tentar de novo, mantendo os filtros |
| Prazo de 7 dias ou menos | Contagem em destaque; "Expira hoje" no último dia |
| Mesclado | "Mesclado em X", sem Restaurar |
| Conflito ao restaurar | Mostra qual lead ativo já usa o e-mail ou CNPJ |
| Pausa ativa | Exclusão definitiva indisponível, com o horário de liberação |

## Interação
- Clicar na linha abre o painel lateral com os dados e a linha do tempo (quem, quando, origem, antes e depois).
- Restaurar pede uma confirmação simples. Se havia reunião no Google, avisa que ela precisa ser refeita.
- Excluir definitivamente fica no menu da linha e no painel. Exige digitar o código do lead e avisa que nem o suporte recupera. Um lead por vez.
- Teclado, foco visível, alvos de 44 px no toque e respeito a `prefers-reduced-motion`.

## Textos
- Diálogo de exclusão: "{nome} sai do funil. Por 30 dias, o gestor do time ou o suporte do Corretor Studio pode recuperar este lead. Depois disso, ele é apagado definitivamente."
- Pausa: "Exclusões pausadas até HH:mm. O time excluiu 5 leads em 5 minutos."

## Fora do escopo
Restaurar ou excluir vários de uma vez no app. Exportar a lista.

## Decisões adotadas
- Menu: "Lixeira", aninhada ao CRM no grupo Comercial. Só gestor e master veem.
- Ordenação inicial: excluídos mais recentemente primeiro. Página com 25.
- Geração de imagens de direção visual não executada; a proposta foi apresentada como mockup.
