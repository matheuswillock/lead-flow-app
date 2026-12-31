# Briefing: feed de atividades do lead

Estado: aprovado pelo owner em 30/12/2026. Superfície: app (CRM, painel de atividades do lead e lead excluído).

## Objetivo

Toda atividade, atual ou futura, usa a mesma estrutura. Quem atende bate o olho e sabe o que aconteceu, quem fez e quando, e chega à próxima ação.

## Problema medido no código

- `TimelineItemShell` é uma grade `auto 1fr` e cada tipo precisa lembrar de pôr `col-span-2`. `TimelineItemQuote` não põe: o conteúdo cai na coluna do avatar.
- O tipo só existe como ícone à direita e texto para leitor de tela; o título muda de cor, peso e tamanho entre os tipos (tarefa, cotação, e-mail, WhatsApp, comentário).
- Ícone, rótulo, filtro e conteúdo de um tipo estão em quatro lugares diferentes.

## Estrutura única (de cima para baixo)

Ordem definida pelo owner em 30/12/2026.

1. Cabeçalho, tudo na mesma linha. À esquerda: avatar, primeiro nome de quem fez, data e hora (`dd/mm/aa hh:mm`). À direita: ícone e nome da atividade.
2. Título: o que aconteceu.
3. Descrição: texto de quem registrou, com menções e quebras de linha preservadas.
4. Conteúdo: dados da atividade (vidas, estado, planos, valor, anexos).
5. Links ("Ver cotação do cliente", "Abrir conversa").
6. Reações, sempre por último.

Parte sem dado não aparece nem deixa espaço vazio; a ordem nunca muda. O nome completo fica na dica do avatar e no texto para leitor de tela, porque duas pessoas podem ter o mesmo primeiro nome. Em 375px o cabeçalho continua em uma linha: o nome é cortado com reticências antes de quebrar.

## Regras

- Cada parte tem tamanho e peso próprios, só com tokens semânticos:

| Parte | Fonte | Peso | Cor |
|---|---|---|---|
| Nome | Inter 13px | 600 | texto principal |
| Data, hora e tipo | Inter 12px | 400 | texto secundário |
| Título | Poppins 16px | 600 | texto principal |
| Descrição | Inter 14px | 400 | texto principal |
| Conteúdo | Inter 12px | 500 | texto secundário |
| Link | Inter 13px | 600 | laranja |

- Espaçamento: 20px nas bordas do cartão (16px no celular), 16px entre cabeçalho e título, 8px entre título e descrição, 12px antes do conteúdo e 16px antes dos links.
- Laranja fica para ícone do tipo, menção e link.
- Um nível de superfície: sem caixa dentro do cartão.
- O conteúdo começa na mesma coluna em todos os tipos e ocupa a largura toda do cartão.
- Alvos de toque de 44px no celular, foco visível, contraste de 4,5:1.
- Componentes padrão, usados por todos os tipos: `ActivityCard`, `ActivityHeader`, `ActivityTitle`, `ActivityDescription`, `ActivityContent` e `ActivityLinks`. O tipo só informa os dados; posição, fonte e espaçamento vêm do padrão. Um teste percorre todos os tipos registrados e falha se algum fugir dessa estrutura.
- Um registro único por tipo (ícone, rótulo, filtro, conteúdo). Tipo sem registro usa o padrão de comentário, com a mesma estrutura.

## Estados

Vazio, vazio por filtro, carregando com esqueleto, erro, atividade destacada, sem autor, somente leitura, texto longo e payload antigo sem os campos esperados.

## Fora do escopo

Dados gravados, API, permissões, ordem do feed e o formulário de nova atividade.
