# Briefing: Usuários e times, segunda versão

Estado: aprovado pelo owner em 30/12/2026. Superfície: app. Alvo: `app/[supabaseId]/manager-users`. Complementa `usuarios-times.md`; regras de acesso e de cadastro por link não mudam.

## Objetivo

O gestor reconhece o nível de cada pessoa pela cor, encontra quem procura em uma lista paginada e resolve tudo sobre times em uma tela só.

## Mudanças pedidas

1. **Toggles:** borda na cor primária também quando desligados. A mudança fica nesta tela até a aprovação para o sistema todo.
2. **Etiquetas:** `Badge` do RE UI com uma cor por nível: Master laranja (`primary-light`), Manager azul (`info-light`), Backoffice violeta (`focus-light`), Operator verde (`success-light`). Funções (SDR, Closer) ficam em contorno neutro. As mesmas etiquetas aparecem nas opções e nos valores do filtro de acesso. Situação passa a usar ponto e texto, para "Ativo" não se confundir com Operator.
3. **Filtros:** saem do cabeçalho da tabela. Entra a barra de filtros do RE UI ao lado da busca, a mesma do CRM, com Times, Acesso, Permissões e Situação.
4. **Paginação:** `DataGrid` do RE UI com seletor de 10, 25 ou 50 por página. Buscar ou filtrar volta à página 1. No celular, a lista em cartões usa a mesma paginação.
5. **Blocos:** resumo e cartões de time seguem o cartão atual do RE UI, com um nível de superfície.
6. **Pendências:** conteúdo centralizado. Sem nenhuma pendência, um único estado vazio igual ao do CRM (ícone, título, texto e botão "Adicionar usuário"). O botão abre os dados da pessoa e, sem vaga livre no plano, segue para o checkout do usuário adicional. Com vaga livre ou plano sem limite, cria sem cobrar.
7. **Abas:** componente do RE UI com a opção ativa em cor primária e linha inferior, legível nos dois temas.
8. **Uma tela só para times:** ver abaixo.

## Inventário de `/teams`

Levantado no código em 30/12/2026. Nenhum item pode sumir na mudança.

| Recurso | Quem usa hoje | Destino |
|---|---|---|
| Criar time | master ou manager delegado | botão "Criar time", com checkout |
| Renomear | master ou manager delegado | Editar time, Geral (já existe) |
| Usar este time (time ativo) | qualquer membro | cartão do time |
| Time padrão | master ou manager delegado; não vale para time associado ou pendente | Editar time, Geral |
| Times que recebem transferência | conforme permissão devolvida pela API | Editar time, Geral |
| Ver, adicionar e remover membros | adicionar: quem gerencia membros; remover: master | Editar time, Membros (já existe) |
| Trazer de volta quem já foi da equipe | quem gerencia membros | Editar time, Membros |
| Convidar pessoa de outra conta por e-mail | quem gerencia membros | Editar time, Membros |
| Etiqueta da equipe do Corretor Studio, sem opção de remover | todos | Editar time, Membros |
| Status desabilitados | conforme a API | Editar time, Regras |
| Lead time por status, em horas ou dias | conforme a API | Editar time, Regras |
| Regras combinadas, com ativação, confirmação e mensagem | conforme a API | Editar time, Regras |
| Campos personalizados: criar, editar, reordenar, ativar ou remover, obrigatório, exibir no formulário público | master e manager | Editar time, Campos |
| Duração dos horários de reunião | master e manager | Editar time, Agendamento |
| Excluir time, com senha e exportação opcional | master ou manager delegado; nunca o único time | Editar time, Avançado |
| Transferir time para outro master, com senha | master | Editar time, Avançado |
| Ver pagamento, trocar forma de pagamento | master | Pendências |
| Cancelar time pendente | quem gerencia times | Pendências (já existe) |
| Aviso de pagamento aguardando o master | manager | Pendências (já existe) |
| Meu nível e minhas funções no time, selo Associado, selo Time padrão, data de criação | todos | cartão do time |
| Busca por nome, filtro por nível e por data, atualizar lista | todos | aba Times |
| Modo somente leitura | conta com acesso restrito | todas as seções |

Atenção a quem perde a porta de entrada: hoje qualquer membro abre `/teams` para trocar o time ativo, e o manager sem delegação abre regras, campos e agendamento. O redirecionamento só entra quando os dois casos funcionarem na tela nova.

## Checkout de usuário e de time

Decidido pelo owner em 30/12/2026: criar um time abre o checkout, assim como o usuário adicional.

- Master sem vaga: ao confirmar, a tela segue para `/addon-checkout/<id>`. Hoje a tela só avisa que o item está em Pendências.
- Com vaga livre ou plano sem limite: cria na hora, sem cobrança.
- Manager delegado: não vê preço nem paga. O pedido vai para o master, e a tela diz isso.
- O item continua em Pendências se o master sair do checkout sem pagar.

## Fim da tela `/teams`

Decidido pelo owner em 30/12/2026: o botão "Configurações dos times" e a tela saem. "Editar time" recebe as seções acima, com as APIs e permissões atuais, e `/teams` passa a só redirecionar para a aba Times, para não quebrar links salvos.

## Estados

Carregando, erro, sem pessoas, busca sem resultado, última página incompleta, situação indisponível, somente leitura, gestor sem delegação de times e textos longos.

## Restrições

Tokens de `DESIGN.md`, alvos de 44px no celular, contraste de 4,5:1, cor sempre acompanhada de texto, sem rolagem horizontal em 375px.
