# Briefing: diálogo "Tornar master da conta"

Superfície: backoffice (modo Operate). Tela: detalhe do cliente, `app/backoffice/(app)/clients/[masterId]`.

## Objetivo e usuário

- Quem usa: operador do backoffice com permissão de gestão (`canManage`), atendendo um cliente cuja conta foi contratada por uma pessoa e precisa ficar no nome de outra (caso Avantar: Bianca contratou, Rafael é o dono).
- Hoje a troca só é possível por SQL em produção. O objetivo é fazer a mesma troca, com as mesmas verificações, em poucos cliques e sem acesso ao banco.
- Sucesso: o membro escolhido vira master da conta inteira; o master antigo segue no time como manager; o operador cai na página do novo master.

## O que a troca move (decidido)

Conta inteira, do master antigo para o novo, numa única transação:

- Times da conta (`masterId`), leads (`managerId`), operadores pendentes e operadores gerenciados (`managerId`), ações pendentes abertas.
- Assinatura da conta, produto do backoffice, atribuição de tipo de usuário (Member PRO) e liberações de funcionalidade.
- Estado da assinatura e liberações gravados no perfil (status, plano, ciclo, datas, ilimitado, mensal PIX, MultiSkill, vitalícia).
- Ficam com o master antigo: IDs de cliente e assinatura no provedor de pagamento (são do documento dele) e todo histórico (logs de assinatura, notificações, e-mails enviados).
- Master antigo: perde `isMaster`, continua manager nos times e passa a responder ao novo master.

## Entrada e fluxo

1. No menu "…" de um membro, nova ação **Tornar master da conta**. Aparece com `canManage` para quem não é o master. Quem ainda não tem login criado vê o motivo do bloqueio na prévia (o status "acesso ativo" da tabela depende do último login no Supabase e não coincide com a regra do backend, que exige só o login criado).
2. O diálogo abre e carrega uma prévia do que muda: master atual → novo master, quantidade de times, leads e operadores, situação da assinatura, Member PRO e liberações que acompanham.
3. Aviso curto de que não há desfazer automático; para voltar, é preciso fazer a troca no sentido inverso.
4. Campo para digitar o e-mail do novo master. O botão **Tornar master** só habilita quando o e-mail bate (sem diferenciar maiúsculas e espaços).
5. Ao confirmar: botão com estado de carregamento, toast de sucesso e navegação para `/backoffice/clients/<novo master>`.

## Estados

- Carregando a prévia: esqueleto no bloco de resumo; campo e botão desabilitados.
- Bloqueado (prévia diz que não pode): mensagem clara do motivo e só o botão Fechar. Motivos: membro sem login, membro já é master de outra conta (tem times ou assinatura própria), membro não pertence a nenhum time desta conta, perfil excluído.
- Erro ao carregar a prévia: mensagem com "Tentar novamente".
- Enviando: campo e botões travados, sem duplo envio.
- Erro na troca: toast de erro; nada muda (transação desfeita); diálogo continua aberto.

## Layout e interação

- Reusar `Dialog` do shadcn, no mesmo padrão de `BackofficeMemberDeleteDialog` (título, corpo, rodapé com Cancelar + ação).
- Resumo em lista compacta de pares rótulo/valor, não em cards. Linha "De → Para" no topo com os dois nomes e e-mails.
- O botão de ação usa a variante primária (não destrutiva): a troca não apaga dados, mas o aviso de irreversibilidade fica visível acima do campo.
- Mobile 375 px: diálogo em largura total, rodapé empilhado, alvos de 44 px.
- Foco inicial no campo de e-mail depois que a prévia carrega; Enter confirma só quando habilitado.

## Restrições

- Backend no fluxo `Route -> UseCase -> Repository`, rota com `getBackofficeAccess()` + `requireManagerAccess`, `Output` como retorno.
- Sem nome de provedor de pagamento em texto, URL ou regra; o que fica com o master antigo é descrito como "dados do provedor de pagamento".
- Texto em PT-BR; identificadores em inglês.
- Não chamar provedores de pagamento na troca (nada de criar cliente ou assinatura): a renovação do novo master cuida disso.

## Fora do escopo

- Desfazer automático, histórico visual das trocas e troca iniciada pelo próprio cliente no app.
- Juntar duas contas (novo master que já é master de outra conta fica bloqueado).
