# Briefing: remoção de caixas aninhadas (itens 1, 2, 3 e 6)

Decisão do usuário (relayada pela sessão pai): executar os 4 itens em sequência, um commit por item. Superfície: app autenticado. Regra: `DESIGN.md` seção 5, "não empilhar caixas".

| Item | Tela | Estados | Ação | Mudança |
| --- | --- | --- | --- | --- |
| 1 | Dashboard, Próximas Reuniões | carregando, vazio, com reuniões | abrir lead pela linha | Tabela sem `border`/`rounded` próprio; o `Card` é o único contorno. |
| 2 | Associados | carregando, erro, vazio, com propostas | abrir proposta | Tabela desktop sem `border`/`rounded` próprio dentro do `Card`. |
| 3 | Card do lead no board | avisos de prazo, follow-up e presença | arrastar, abrir lead | Avisos mantêm o fundo semântico e perdem a borda; texto e ícone continuam legíveis sem cor. |
| 6 | Notificações | carregando, erro, vazio, com itens | marcar lida, abrir lead | Vazio vira `Empty` (sem caixa tracejada dentro do `Card`). |

Restrições: tokens de `DESIGN.md`; sem mudar dados nem comportamento; alvos de toque de 44 px intactos; 375 px sem rolagem horizontal.

Não coberto neste briefing: as linhas de notificação (cada uma é uma caixa dentro do `Card`), que ficam para uma próxima rodada.
