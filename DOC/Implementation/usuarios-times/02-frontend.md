# 02 - Frontend: Usuários e times

- **Briefing:** [`design/usuarios-times.md`](./design/usuarios-times.md)
- **Briefing da unificação com `/teams`:** [`design/usuarios-times-v2.md`](./design/usuarios-times-v2.md)

## Verificado no navegador

Dados simulados em banco descartável, em 1440x900 e 375x812, nos temas claro e escuro: as três abas, os filtros, todos os diálogos e a visão de quem não é master.

Corrigido a partir da verificação:

- o seletor de nível quebrava o formulário (duas versões do mesmo primitivo de rádio);
- quem perdia as delegações ainda lia a equipe pela tela e pela API;
- o foco não voltava ao e-mail recusado pelo servidor;
- cartões de resumo, cores e ícones reorganizados para o celular.

## Unificação com `/teams`

A tela `/teams` foi removida e o endereço antigo redireciona para `manager-users?aba=times` (`next.config.ts`). Os recursos dela ficam em "Editar time":

| Recurso | Onde está |
|---|---|
| Nome, cor, ícone e times que recebem transferência | Geral |
| Membros, retorno de quem saiu e convite de outra conta | Membros |
| Status desabilitados, lead time e regras combinadas | Regras |
| Campos personalizados do formulário | Campos |
| Duração dos horários de reunião | Agendamento |
| Exportar, excluir e transferir para outro master | Avançado |
| Time em uso, nível, funções e time padrão | Cartões da aba Times |

Sem vaga ou time livre, o master vai para o checkout ao criar usuário ou time. Quem não administra ninguém vê só os times e pode trocar o time em uso.

Prints em 1440x900 e 375x812 com dados simulados: as três abas, os filtros, o estado vazio, o erro e as seis abas de "Editar time".

## Não coberto

- Envio real de e-mail, criação real de login e pagamento real: os serviços externos não foram chamados.
- Último acesso e situação foram conferidos com respostas simuladas.
- Leitor de tela real.

## Fora desta entrega

- Pagamento de várias pendências de uma vez.
- Pausar o acesso sem remover a pessoa.
- Avisar o gestor por notificação quando chega um cadastro.

## Auditoria impeccable

Detector executado nas duas telas e em `components/teams`: nenhum apontamento. Contraste, tamanho mínimo de texto e nome dos controles medidos nas três abas e no diálogo de aprovação, em 1440 e 375, claro e escuro.

| Passe | Resultado |
|---|---|
| harden | Falha ao carregar, link inativo, e-mail recusado e falta de permissão têm mensagem e saída próprias. |
| clarify | O funcionário recebe sempre a mesma resposta; o motivo de e-mail repetido só aparece para o gestor. |
| adapt | Sem rolagem horizontal; tabela vira lista no celular. |
| typeset | Nenhum texto abaixo de 11px. |
| colorize | Etiqueta "Master" tinha contraste 2,59 no claro; passou a usar texto escuro sobre fundo da marca. |
| polish | Foco volta ao campo recusado. |

Limite herdado do design system, não alterado aqui: `muted-foreground` sobre o fundo da página mede 4,39 e o texto branco do botão principal mede 2,89, abaixo de 4,5. Corrigir exige mudar os tokens para o sistema todo.

### Segunda rodada, com "Editar time"

O detector apontou uma borda em elemento arredondado em `UnderlineTabs`: falso positivo, as abas usam `rounded-none`.

| Passe | Resultado |
|---|---|
| harden | Aba sem dados mostra erro e "Tentar de novo" e não deixa salvar por cima. Salvar membros envia só o que mudou na tela. |
| clarify | "O lead precisa estar em" descreve o que o servidor confere. "Tentar de novo" igual em todas as abas. |
| adapt | Seletor de time e nome do time no cartão passaram a 44px; a contagem de Pendências cabia cortada em 375. |
| typeset | "Horários do time" estava maior que os títulos das outras abas. |
| colorize | Níveis de acesso com a mesma cor nas etiquetas e nos filtros. |
| polish | Aba selecionada marcada por linha na cor principal, na página e no diálogo. |
