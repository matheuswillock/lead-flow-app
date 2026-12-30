# Briefing: Usuários e times

**Status:** aprovado pela responsável do produto sobre protótipo navegável (dezembro de 2026).
**Superfície:** `app` (modo `Operate`), sem blur nem orbs, Poppins e tokens semânticos de `DESIGN.md`.
**Alvos:** `app/[supabaseId]/manager-users` e a página pública `app/cadastro/[token]`.

## Quem usa e para quê

- **Master:** gerencia toda a conta, define permissões e paga.
- **Manager com delegação:** gerencia só os times em que tem a delegação. Não vê preço nem paga.
- **Funcionário:** preenche nome, telefone e e-mail pelo link, sem login e quase sempre no celular.

## Regras

- Preencher o link não cria usuário, não libera acesso e não gera cobrança. Isso só acontece na aprovação.
- O funcionário nunca escolhe time, nível ou permissão.
- Só o master concede permissões delegadas.
- E-mail já cadastrado: a pessoa recebe a mesma mensagem de envio; o motivo aparece só para o gestor.
- O link vale 7 dias, serve para o time inteiro e pode ser cancelado.
- Quem não tem nenhuma delegação não abre a tela nem recebe os dados pela API.

## Telas e estados

| Tela | Estados |
|---|---|
| Usuários | carregando, lista, sem resultado, situação ainda carregando ou indisponível, falha ao carregar |
| Times | cartões, nenhum time, criar, editar |
| Pendências | aguardando aprovação, cadastro repetido, aguardando pagamento, vazio |
| Diálogos | criar, editar, revisar alterações, remover, gerar link, aprovar, recusar, cancelar pagamento |
| Página pública | carregando, formulário, enviado, link inativo, falha |

## Decisões de layout

- Tabela a partir de `lg`; abaixo disso, lista em cartões com um único botão de filtros.
- 8px dentro do campo e 24px entre campos; linhas de membro com altura fixa de 60px; uma única rolagem por diálogo.
- Sete cores do arco-íris e oito ícones por time. Sem campo "Responsável".
