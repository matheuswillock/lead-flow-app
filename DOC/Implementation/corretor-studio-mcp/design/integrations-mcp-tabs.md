# Briefing: abas da página Corretor Studio MCP (Instalar, Conexões, Membros)

**Status:** revisado com as decisões do usuário. Aguarda aprovação final antes do JSX. Backend já implementado (ver seção 7).
**Superfície:** app autenticado (`app/[supabaseId]/integrations/mcp`). Modo: Operate.
**Relação com o briefing anterior:** `design/integrations-mcp-page.md`. O conteúdo de instalação aprovado vira a aba Instalar. Nada é removido.

---

## 1. Propósito

A página mistura três tarefas: instalar um assistente, ver as conexões ativas e, para o dono e os managers, acompanhar quem usa o acesso. Abas separam o foco de cada uma.

## 2. Estrutura

| Aba | Quem vê | Conteúdo |
|---|---|---|
| **Instalar** | Todos com acesso à feature | Passos 1 a 3, "O que a IA pode fazer", "Para desenvolvedores" |
| **Conexões** | Dono da conta e manager | Lista atual "Assistentes conectados neste time", com revogar e confirmação |
| **Membros** | Dono da conta e manager | Tabela de conexões por membro, com ações de revogar |

Operador e backoffice veem só **Instalar**. A aba Conexões passou a ser restrita porque o endpoint de conexões também é restrito (decisão 2). A URL com aba proibida cai em Instalar.

Aba padrão: **Instalar** quando não há conexões visíveis; **Conexões** quando há. A aba fica em `?aba=instalar|conexoes|membros`.

## 3. Aba Membros (tabela)

Uma linha por conexão. Dados do `GET /integrations/mcp`: `profileName`, `profileEmail`, `clientName`, `createdAt`, `lastUsedAt`, `id`.

| Membro | Assistente | Conectado em | Último uso | Ações |
|---|---|---|---|---|
| Nome e e-mail | Nome do cliente MCP | `dd/MM/yyyy às HH:mm` | Relativo ("há 2 horas") com data e hora embaixo, ou "Ainda não usado" | Botão **Revogar acesso** |

- **Ordenação:** último uso mais recente primeiro; sem uso por último.
- **Revogar:** mesmo `AlertDialog` de confirmação da aba Conexões. Após revogar, a linha sai da tabela.
- **Mobile (375 px):** tabela não pode ter rolagem horizontal. Cada linha vira bloco com rótulos fixos ("Conectado em", "Último uso") e o botão Revogar no fim do bloco.
- **Estados:** carregando (skeleton de três linhas), vazio ("Nenhum membro conectado ainda" com ação para Instalar), erro (alerta com "Tentar novamente").

## 4. Textos (PT-BR)

- Abas: "Instalar", "Conexões", "Membros".
- Cabeçalho da aba Membros: "Membros com assistentes conectados".
- Apoio: "Veja quem conectou um assistente ao time, quando conectou e quando usou pela última vez."
- Colunas: "Membro", "Assistente", "Conectado em", "Último uso", "Ações".
- ⚠ Datas seguem o fuso horário do navegador. Confirmar.

## 5. Restrições

- Tokens semânticos de `DESIGN.md`. Sem card dentro de card.
- Tabela com `components/ui/table`. Divisor entre linhas, sem bordas internas.
- Datas com `tabular-nums`.
- Abas com `components/ui/tabs`.
- Sem nova rota. Só o parâmetro `aba` na URL.

## 6. Decisões tomadas

1. **Master** é o dono da conta (`isMaster`, calculado a partir de `team.masterId`), não a flag global do usuário.
2. **Restrição no servidor.** Só dono da conta e manager (papel `manager` do time) acessam `GET` e `DELETE` de `/api/v1/integrations/mcp`. Backoffice de suporte fica de fora. Operador recebe 403.
3. **"Conexões" é a lista atual**, por assistente, com revogar.

## 7. Backend já implementado

- **Remoção do membro revoga as conexões MCP do time.** `MemberRemovalFollowUpService` agora revoga as conexões que davam acesso ao time (`teamId` ou `teamIds` contendo o time), tanto na remoção por membro quanto na exclusão do time. Cobre `TeamMembersUseCase.removeMember` e `ManagerAccountUsersUseCase`.
- **Restrição do endpoint** via `canManageTeamMcpConnections` (`lib/mcp/auth/teamMcpConnectionsAccess.ts`).
- Testes: `teamMcpConnectionsAccess.test.ts` e `MemberRemovalFollowUpService.test.ts` (23 passando). Typecheck OK.

**Lacuna em aberto:** a remoção feita pelo backoffice, pela rotina de cobrança e pelos repositórios de usuários da plataforma (`BackofficeMemberRepository`, `BillingGracePaymentRepository`, `BackofficePlatformUsersRepository`, `BackofficeOperatorLinksRepository`) apaga o vínculo sem passar por esse serviço. Nesses caminhos a conexão MCP continua ativa. Opções: (a) cobrir cada caminho, ou (b) um trigger no banco que revoga as conexões ao apagar o vínculo, o que cobre todos. Recomendo (b).

## 8. Perguntas abertas

1. Aprova a aba Conexões restrita a dono e manager, e a aba Membros com revogar?
2. Para a lacuna da seção 7: (a) ou (b)?
3. Datas no fuso do navegador?

---

## 9. Revisão: tabela de Membros em ReUI (pedido do usuário)

**Status:** aguardando aprovação antes do JSX. Dados (papel e funções do membro) já estão no backend e no cliente.

**Motivo:** a tabela atual é um `Table` simples do shadcn, sem paginação e sem filtros. O usuário pediu paginação, filtros de data e uma coluna única de função.

**Componentes ReUI (lidos na API):**

- **Tabela com paginação e filtros**: pelo guia do ReUI, tabela que o leitor ordena, filtra ou pagina é `data-grid`, não `c-table-6`. Proposta: `data-grid` com a paginação e o filtro de data integrados. Alternativa: manter o visual do `c-table-6` (avatar, nome e e-mail, badges dentro de `Frame`) com paginação e filtros montados por nós.
- **Filtro de data**: `filters` do ReUI, com campo de data "Conectado em" e "Último uso" (intervalo).
- **Coluna de função**: uma só, com badge: Manager, Backoffice, SDR, Closer ou Operador. Regras: papel `manager` → Manager; `backoffice` → Backoffice; `operator` com função `SDR` → SDR; `CLOSER` → Closer; demais operadores → Operador.

**Colunas:** Membro (avatar, nome, e-mail), Função, Assistente, Conectado em, Último uso, Ações (Revogar).

**Paginação:** 10 linhas por página, com "Anterior" e "Próxima" e contagem "x de y". Ordenação padrão: último uso mais recente primeiro.

**Filtros de data:** intervalo em "Conectado em" e em "Último uso", com botão para limpar.

**Estados:** carregando (skeleton na forma da tabela), vazio (com a mesma ação para Instalar), erro (com Tentar novamente), e "nenhum resultado" quando o filtro não encontra nada.

**Mobile (375 px):** sem tabela horizontal. Mantém a lista em blocos, com a função como badge no cabeçalho do bloco.

**Perguntas para aprovação:**

1. `data-grid` (recomendado, pelo guia do ReUI) ou `c-table-6` com paginação e filtros próprios?
2. O dono da conta aparece como **Manager** na coluna de função. Confirmar.
3. Paginação de 10 linhas e ordenação por último uso. Confirmar.
