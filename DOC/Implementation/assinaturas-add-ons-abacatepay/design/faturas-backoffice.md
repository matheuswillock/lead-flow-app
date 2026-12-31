# Briefing: aba Faturas e detalhe da fatura (backoffice)

**Status:** aprovado pelo dono em 2026-12-29, junto com o plano da entrega. O envio do comprovante como arquivo foi pedido pelo dono no mesmo dia, depois da aprovação. Substitui [faturas-celular.md](faturas-celular.md) onde os dois divergem.

## Superfície e objetivo

Backoffice, detalhe do cliente. O operador responde "este cliente pagou, tentou, foi avisado?" sem abrir o painel do provedor. Uso principal no desktop; no celular, consulta e ação rápida.

## Lista

- Uma linha por fatura. Várias tentativas da mesma cobrança são uma fatura só.
- Colunas: Fatura (nome e código), Provedor, Data, Vencimento, Valor, Status, Ações.
- Status sempre em texto: Paga, Pago externamente, A vencer, Vencida, Expirada, Recusada, Cancelada, Estornada, Em revisão, Dispensada, Situação não informada.
- Filtro com "Canceladas e não concluídas"; contagem por grupo.
- Cartões abaixo de `lg` (antes era `md`): com a coluna Provedor, a tabela não cabe entre 768 e 1024 px ao lado do menu.

## Detalhe

- Seção "Histórico": linha do tempo única, do mais recente ao mais antigo, com tentativas (situação, provedor, método, motivo da falha), avisos (canal, assunto, destinatário, situação e eventos) e baixa externa (referência e comprovante).
- O provedor aparece como dado da fatura; nenhum texto da tela cita um provedor pelo nome.

## Baixa externa

- Disponível em toda fatura pendente. Referência obrigatória e até cinco comprovantes opcionais (pedido do dono em 2026-12-29), em PDF, JPG, PNG ou WebP de até 4 MB cada. Cada anexo aparece na lista com nome, tamanho e botão de remover.
- Erro do arquivo aparece no próprio campo, antes do envio.

## Estados

- Carregando: esqueletos. Vazio: explica quando a primeira fatura aparece. Vazio com filtro: sugere limpar.
- Erro: mensagem com "Tentar novamente".
- Lista incompleta: aviso de que parte das cobranças não respondeu, com "Consultar de novo".
- Histórico: carregando, erro com nova tentativa, vazio e canal não consultado.

## Restrições

Só RE UI e tokens semânticos. Alvos de 44 px abaixo de `lg`. Nada novo de movimento.
