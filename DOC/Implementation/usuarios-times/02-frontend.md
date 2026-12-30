# 02 - Frontend: Usuários e times

- **Briefing:** [`design/usuarios-times.md`](./design/usuarios-times.md)

## Verificado no navegador

Dados simulados em banco descartável, em 1440x900 e 375x812, nos temas claro e escuro: as três abas, os filtros, todos os diálogos e a visão de quem não é master.

Corrigido a partir da verificação:

- o seletor de nível quebrava o formulário (duas versões do mesmo primitivo de rádio);
- quem perdia as delegações ainda lia a equipe pela tela e pela API;
- o foco não voltava ao e-mail recusado pelo servidor;
- cartões de resumo, cores e ícones reorganizados para o celular.

## Não coberto

- Envio real de e-mail, criação real de login e pagamento real: os serviços externos não foram chamados.
- Último acesso e situação foram conferidos com respostas simuladas.
- Leitor de tela real.

## Fora desta entrega

- Pagamento de várias pendências de uma vez.
- Pausar o acesso sem remover a pessoa.
- Avisar o gestor por notificação quando chega um cadastro.
- Agenda, transferência e demais ajustes do time continuam em `app/[supabaseId]/teams`.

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
