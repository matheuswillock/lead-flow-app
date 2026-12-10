# SPEC de frontend — WhatsApp Studio

Documentos relacionados:
- Visão da feature: [01-feature.md](./01-feature.md)
- SPEC de backend: [spec-backend.md](./spec-backend.md)
- Notas de frontend: [02-frontend.md](./02-frontend.md)
- Progresso: [04-progresso.md](./04-progresso.md)
- Decisões: [05-decisoes.md](./05-decisoes.md)

> Nota de governança: Antes de iniciar qualquer JSX/código de tela, cada tela nova ou alterada deverá passar pelo `screen-design-gate` com briefing aprovado em `DOC/Implementation/whatsapp-studio/design/<tela>.md`. Os wireframes de baixa fidelidade abaixo servem para alinhamento e aprovação visual de fluxo e layout antes dessa etapa. Toda a UI será construída com **SmoothUI** (`components/smoothui/` + registry `@smoothui` em `components.json`), conforme mapeamento detalhado em [02-frontend.md](./02-frontend.md).

---

## Índice de telas

1. **Navegação lateral e acesso (WhatsApp Studio Beta)**
2. **Inbox do WhatsApp Studio (`/${supabaseId}/whatsapp`)**
3. **Modal "Nova conversa"**
4. **Modal "Atrelar lead"**
5. **Configuração e conexão QR Code (`/${supabaseId}/whatsapp/configuracoes`)**
6. **Delegação em Gerenciar Usuários (`UserFormDialog`)**
7. **Ação no Card do Lead (`LeadDialog`)**

---

## Tela 1 — Navegação lateral e acesso (WhatsApp Studio Beta)

- **Onde:** [components/app-sidebar.tsx](file:///home/matheuswillock/develop/lead-flow-app/.claude/worktrees/whatsapp-d-api/components/app-sidebar.tsx) e [app/[supabaseId]/subscription/page.tsx](file:///home/matheuswillock/develop/lead-flow-app/.claude/worktrees/whatsapp-d-api/app/%5BsupabaseId%5D/subscription/page.tsx)
- **Objetivo:** Expor o **WhatsApp Studio** em entrada própria na barra lateral, com badge **Beta**, contador de não lidas e fluxo de contratação tanto na própria página (quando usuário está no grupo Beta sem compra) quanto na página de Assinatura.
- **Regras:**
  - Remover entradas legadas de `Auto-respostas`.
  - Visibilidade na sidebar para quem está no grupo Beta (`betaSlugs.includes("whatsapp")`) ou já possui o add-on ativo (`hasAccess("whatsapp")`).
  - Apenas **Master** e **Manager com delegação (`canManageTeamWhatsApp`)** veem o subitem/atalho de **Configurações** (quando o add-on já está ativo).
  - Se o usuário estiver no grupo Beta mas **não** tiver o add-on comprado (`!hasAccess("whatsapp")`), abrir `/${supabaseId}/whatsapp` exibe o **Paywall Beta** com botão **"Contratar WhatsApp Studio"**, que cria o checkout e redireciona para `/addon-checkout/[pendingActionId]`.
  - Na página **Assinatura** (`/${supabaseId}/subscription`), exibir também o card do add-on **WhatsApp Studio** com botão para contratar/gerenciar via `/addon-checkout/[pendingActionId]`.
- **Wireframe de baixa fidelidade (Sidebar + Paywall Beta na própria página):**

```text
Sidebar:                              Pagina /{supabaseId}/whatsapp (Beta sem compra):
+---------------------------------+   +--------------------------------------------------+
| [Logo] Corretor Studio          |   | WhatsApp Studio                           [Beta] |
| Time: [ Equipe Alfa v ]         |   +--------------------------------------------------+
| ...                             |   |  +--------------------------------------------+  |
| WHATSAPP STUDIO         [Beta]  |   |  |  Ative o WhatsApp Studio para o seu time   |  |
|   Conversas                (3)  |   |  |                                            |  |
|   Configuracoes      (Master/   |   |  |  Conecte 1 numero via QR Code, converse    |  |
|                       Manager*) |   |  |  com seus leads e atribua SDR e Closer.    |  |
+---------------------------------+   |  |                                            |  |
                                      |  |  [ Contratar WhatsApp Studio ]             |  |
                                      |  +--------------------------------------------+  |
                                      +--------------------------------------------------+

Card na pagina Assinatura (/{supabaseId}/subscription):
+--------------------------------------------------+
| Add-on: WhatsApp Studio                   [Beta] |
| 1 numero de WhatsApp conectado por time          |
| Status: Nao contratado                           |
|                  [ Contratar WhatsApp Studio ]   |
+--------------------------------------------------+
```

- **Estados:** Fora do grupo Beta (oculto), no grupo Beta sem add-on (paywall na página + card na Assinatura), com add-on ativo e sem conexão (CTA de QR), com add-on ativo e conectado.
- **Estado de implementação:** Implementado; sem inspeção visual renderizada.
- **Pendências:** inspeção visual com `impeccable` e `browser-harness` (não executada).

---

## Tela 2 — Inbox do WhatsApp Studio (`/${supabaseId}/whatsapp`)

- **Onde:** `app/[supabaseId]/whatsapp/page.tsx` + `features/{container,context,services,components}`
- **Objetivo:** Permitir que qualquer membro do time visualize as conversas do número conectado do time, envie/receba mensagens simples (texto e mídia básica) e gerencie o vínculo da conversa com um Lead.
- **Regras:**
  - Layout em 2 colunas no desktop (lista de conversas à esquerda, conversa ativa à direita) e navegação em stack no mobile (lista -> detalhe com botão voltar).
  - Toda conversa exibe claramente se há um **Lead atrelado** (nome do lead destacado) ou se está **Sem lead**.
  - No cabeçalho da conversa ativa:
    - Se houver lead atrelado: mostrar identificação do lead (`Lead: <Nome>`), **badge com o status do lead na pipeline** (`LeadStatus`, ex.: `Nova oportunidade`, `Agendado`, `Em negociação`, `Contrato finalizado`), ação para abrir o card do lead e opção para trocar/remover vínculo.
    - Se **não** houver lead atrelado: mostrar botão em destaque **`+ Atrelar lead`**.
  - Na lista lateral de conversas, quando houver lead atrelado, exibir também o badge compacto do status do lead na pipeline.
  - Apenas conversa simples: texto + anexo básico (imagem, áudio, vídeo, documento). Sem menus de tags, bots, handoff ou ligações.
- **Interações:**
  - Buscar conversas por nome, telefone ou nome do lead.
  - Clicar em `+ Nova conversa` abre a Tela 3.
  - Clicar em uma conversa carrega as mensagens e marca como lida.
  - Clicar em `+ Atrelar lead` abre a Tela 4.
  - Enviar texto com `Enter` (ou botão Enviar) e anexar mídia básica.

- **Wireframe de baixa fidelidade (Desktop — conversa SEM lead atrelado):**

```text
+----------------------------------------------------------------------------------+
| WhatsApp Studio [Beta]   Numero conectado: (11) 99999-9999 (Ativo)  [Configurar*] |
+---------------------------+------------------------------------------------------+
| [Buscar nome, fone, lead] | [O] +55 11 98888-7777                                |
| [+ Nova conversa        ] | Sem lead | Sem dono     [+ Atrelar lead] [Atribuir]  |
+---------------------------+------------------------------------------------------+
| > [O] Joao Silva     14:20|                                                      |
|   [Lead: Joao] [Agendado] |  +------------------------------------+              |
|   [SDR: Ana] "Oi..." (2)|  | Ola! Vi o anuncio do plano...      |  14:18       |
| --------------------------|  +------------------------------------+              |
| * [O] +55 11 98888   14:18|                                                      |
|   [Sem lead] [Sem dono]   |              +------------------------------------+  |
|   "Ola! Vi o anuncio..."  |              | Ola! Como posso te ajudar hoje?    |  |
| --------------------------|              |                          14:19 [vv]|  |
|   [O] Maria Souza    Ontem|              +------------------------------------+  |
|   [Lead: Maria] [Negoc.]  |                                                      |
|   [Cl: Leo] "Doc. env..." |                                                      |
| --------------------------|------------------------------------------------------|
|                           | [Anexo]  Digite uma mensagem...            [Enviar]  |
+---------------------------+------------------------------------------------------+
* [O] = Foto de perfil do contato no WhatsApp (ou iniciais se indisponivel).
* Visibilidade na lista e busca: Operator ve apenas suas conversas + sem dono;
  Manager, Backoffice e Master veem todas as conversas do time.
```

- **Wireframe de baixa fidelidade (Header quando TEM lead atrelado):**

```text
+----------------------------------------------------------------------------------+
| [O] Maria Souza  (+55 11 97777-6666)   [Pipeline: Em negociacao]                 |
| [Lead: Maria Souza] [Abrir lead]   [SDR: Ana | Closer: Leo]  [Atribuir] [Desvinc]|
+----------------------------------------------------------------------------------+
```

- **Wireframe de baixa fidelidade (Mobile `< 768px`):**

```text
Lista:                          Conversa aberta (com lead):
+---------------------------+   +---------------------------+
| WhatsApp Studio    [Beta] |   | <-  [O] Maria Souza       |
| [Buscar...] [+ Nova conv] |   | [Em negociacao] [Atribuir]|
+---------------------------+   +---------------------------+
| [O] Joao Silva      14:20 |   | [Ola! Vi o anuncio...]    |
| [Lead: Joao] [Agendado](2)|   |                           |
| "Oi, tudo bem?"           |   |      [Como posso ajudar?] |
+---------------------------+   +---------------------------+
| [O] +55 11 98888    14:18 |   | [+] Mensagem...    [Env]  |
| [Sem lead] [Sem dono]     |   +---------------------------+
+---------------------------+
```

- **Estados:** Loading (skeleton), WhatsApp do time não conectado (empty state com CTA para Master/Manager configurar ou aviso para membro comum pedir ao Master), lista de conversas vazia, conversa selecionada, erro de envio com retry.
- **Estado de implementação:** Implementado; sem inspeção visual renderizada.
- **Pendências:** inspeção visual com `impeccable` e `browser-harness` (não executada).

---

## Tela 3 — Modal "Nova conversa"

- **Onde:** Componente dentro de `app/[supabaseId]/whatsapp/features/components/`
- **Objetivo:** Permitir iniciar uma conversa diretamente da página do WhatsApp Studio escolhendo um Lead existente do time ou informando um número de WhatsApp.
- **Regras:**
  - Ao escolher um Lead que possui telefone válido, a conversa já abre/cria atrelada àquele `leadId`.
  - Ao informar número manualmente (DDI + DDD + número), a conversa abre com `leadId = null` (a menos que o backend encontre vínculo único ou o usuário atrele depois).
  - Se já existir conversa para aquele número/lead no time, reutiliza e seleciona a conversa existente.
- **Wireframe de baixa fidelidade:**

```text
+---------------------------------------------+
| Nova conversa                           [X] |
+---------------------------------------------+
| (o) Selecionar Lead   ( ) Digitar numero    |
|                                             |
| Buscar lead do time:                        |
| [ Maria...                                ] |
| +-----------------------------------------+ |
| | Maria Souza — (11) 97777-6666           | |
| | Marcos Lima — (11) 96666-5555           | |
| +-----------------------------------------+ |
|                                             |
| Mensagem inicial (opcional):                |
| [ Ola Maria, tudo bem?                    ] |
|                                             |
|                  [Cancelar] [Iniciar chat]  |
+---------------------------------------------+
```

- **Estados:** Seleção por Lead, digitação manual de telefone, validação de número inválido, loading de criação.
- **Estado de implementação:** Implementado; sem inspeção visual renderizada.
- **Pendências:** inspeção visual com `impeccable` e `browser-harness` (não executada).

---

## Tela 4 — Modal "Atrelar lead"

- **Onde:** Componente dentro de `app/[supabaseId]/whatsapp/features/components/`
- **Objetivo:** Permitir que o membro do time vincule uma conversa sem lead (`leadId = null`) a um Lead existente do time.
- **Regras:**
  - Lista apenas leads do time ativo (`teamId`), pesquisáveis por nome, telefone ou e-mail.
  - Ao confirmar, atualiza o header da conversa e o item na lista lateral imediatamente com o badge do lead atrelado.
- **Wireframe de baixa fidelidade:**

```text
+---------------------------------------------+
| Atrelar lead a esta conversa            [X] |
+---------------------------------------------+
| Conversa: +55 11 98888-7777                 |
|                                             |
| Buscar lead no time:                        |
| [ Digite nome ou telefone...              ] |
| +-----------------------------------------+ |
| | ( ) Ana Paula — (11) 98888-7777         | |
| | ( ) Carlos Eduardo — (11) 95555-4444    | |
| +-----------------------------------------+ |
|                                             |
|                  [Cancelar] [Atrelar lead]  |
+---------------------------------------------+
```

- **Estados:** Lista carregando, nenhum lead encontrado, salvando vínculo.
- **Estado de implementação:** Implementado; sem inspeção visual renderizada.
- **Pendências:** inspeção visual com `impeccable` e `browser-harness` (não executada).

---

## Tela 4B — Modal "Atribuir conversa"

- **Onde:** Componente dentro de `app/[supabaseId]/whatsapp/features/components/`
- **Objetivo:** Permitir atribuir responsáveis (**SDR** e **Closer**) à conversa a partir do botão **`Atribuir`** ao lado do Lead no cabeçalho do chat.
- **Regras:**
  - **Manager, Backoffice e Master:** veem seletores de **SDR** e **Closer** listando os Operators elegíveis do time, podendo atribuir ou limpar responsáveis.
  - **Operator (SDR/Closer):** em conversa **sem dono**, vê a ação **"Atribuir para mim"** (assume a conversa para si). Em conversa já atribuída a outro Operator, o botão fica indisponível (e a conversa nem aparece na sua lista).
- **Wireframe de baixa fidelidade (Visão Manager / Backoffice / Master):**

```text
+---------------------------------------------+
| Atribuir conversa                       [X] |
+---------------------------------------------+
| Conversa: +55 11 98888-7777                 |
|                                             |
| SDR responsavel:                            |
| [ Ana Paula (SDR)                       v ] |
|                                             |
| Closer responsavel:                         |
| [ Leo Mendes (Closer)                   v ] |
|                                             |
|                  [Cancelar] [Salvar atrib.] |
+---------------------------------------------+
```

- **Wireframe de baixa fidelidade (Visão Operator — conversa sem dono):**

```text
+---------------------------------------------+
| Assumir conversa                        [X] |
+---------------------------------------------+
| Conversa: +55 11 98888-7777                 |
| Esta conversa ainda nao possui responsavel. |
| Deseja atribui-la para voce?                |
|                                             |
|               [Cancelar] [Atribuir p/ mim]  |
+---------------------------------------------+
```

- **Estados:** Visão gestor vs visão operator, salvando atribuição, erro de permissão (`403`).
- **Estado de implementação:** Implementado; sem inspeção visual renderizada.
- **Pendências:** inspeção visual com `impeccable` e `browser-harness` (não executada).

---

## Tela 5 — Configuração e conexão QR Code (`/${supabaseId}/whatsapp/configuracoes`)

- **Onde:** `app/[supabaseId]/whatsapp/configuracoes/page.tsx`
- **Objetivo:** Permitir que o **Master** (ou **Manager com delegação `canManageTeamWhatsApp`**) conecte o único número do time via QR Code, acompanhe o status da conexão, ative/desative ou desconecte o número.
- **Regras:**
  - Membro comum ou Manager sem delegação que acessar a URL diretamente vê tela de acesso restrito (`403` / aviso claro).
  - Apenas 1 número por time.
  - Exibir QR Code renderizado (`qrImage` ou fallback `qr`) com atualização automática até conectar (`connected`), além de tratar `qrcode_timeout` com botão "Gerar novo QR Code".
  - A delegação de permissão para Managers **não** fica nesta tela: ela é configurada pelo Master junto às delegações já existentes em **Gerenciar Usuários** (`UserFormDialog`).
- **Wireframe de baixa fidelidade:**

```text
+--------------------------------------------------------------------+
| Configuracoes do WhatsApp Studio [Beta]                            |
| Conecte 1 numero de WhatsApp para todo o seu time usar.            |
+--------------------------------------------------------------------+
| STATUS DA CONEXAO                                                  |
| +----------------------------------------------------------------+ |
| | Estado: [Desconectado]   (ou [Aguardando QR] / [Conectado])    | |
| |                                                                | |
| |  +------------------+   1. Abra o WhatsApp no celular          | |
| |  |                  |   2. Toque em Aparelhos Conectados       | |
| |  |    [ QR CODE ]   |   3. Aponte a camera para este codigo    | |
| |  |                  |                                          | |
| |  +------------------+   [ Gerar novo QR Code ]                 | |
| +----------------------------------------------------------------+ |
|                                                                    |
| Quando conectado:                                                  |
| +----------------------------------------------------------------+ |
| | Numero: +55 11 99999-9999   Status: Conectado                  | |
| | WhatsApp ativo para o time: [ (o) Ativado ]     [Desconectar]  | |
| +----------------------------------------------------------------+ |
+--------------------------------------------------------------------+
```

- **Estados:** Sem add-on (paywall), desconectado, gerando QR, aguardando leitura do QR, `qrcode_timeout`, conectado (ativo/pausado), `logged_out` (precisa reconectar).
- **Estado de implementação:** Implementado; sem inspeção visual renderizada.
- **Pendências:** inspeção visual com `impeccable` e `browser-harness` (não executada).

---

## Tela 6 — Delegação em Gerenciar Usuários (`UserFormDialog`)

- **Onde:** [app/[supabaseId]/manager-users/features/container/UserFormDialog.tsx](file:///home/matheuswillock/develop/lead-flow-app/.claude/worktrees/whatsapp-d-api/app/[supabaseId]/manager-users/features/container/UserFormDialog.tsx)
- **Objetivo:** Permitir que o **Master** habilite ou revogue a delegação `canManageTeamWhatsApp` para um **Manager** no mesmo formulário onde já ficam `canCreateAccountUsers`, `canManageAccountTeams` e `canTransferAccountLeads`.
- **Regras:**
  - Visível apenas quando o usuário autenticado é **Master** e o usuário editado/criado tem papel `manager`.
  - Segue exatamente o mesmo componente visual (checkbox/switch e descrição) das delegações já existentes no formulário.
- **Wireframe de baixa fidelidade:**

```text
Dentro do modal de Usuario (UserFormDialog — Gerenciar Usuarios):
+------------------------------------------------------------------+
| Editar Usuario — Joana Manager                                   |
+------------------------------------------------------------------+
| Nome: [ Joana Manager          ]   Funcao: [ Manager v ]         |
| ...                                                              |
| PERMISSOES DE DELEGACAO (visivel apenas para o Master)           |
| [x] Pode cadastrar novos usuarios                                |
| [ ] Pode gerenciar times                                         |
| [x] Pode transferir leads entre membros                          |
| [x] Pode configurar e ativar/desativar o WhatsApp Studio         |
+------------------------------------------------------------------+
|                                          [Cancelar]  [Salvar]    |
+------------------------------------------------------------------+
```

- **Estados:** Oculto para não-Master ou não-Manager, ativo/inativo conforme `canManageTeamWhatsApp`.
- **Estado de implementação:** Implementado; sem inspeção visual renderizada.
- **Pendências:** inspeção visual com `impeccable` e `browser-harness` (não executada).

---

## Tela 7 — Ação e Foto de Perfil no Card do Lead (`LeadDialog`)

- **Onde:** [app/[supabaseId]/components/LeadWhatsAppCard.tsx](file:///home/matheuswillock/develop/lead-flow-app/.claude/worktrees/whatsapp-d-api/app/[supabaseId]/components/LeadWhatsAppCard.tsx) e `LeadDialog.tsx`
- **Objetivo:** Exibir a **foto de perfil do WhatsApp** do contato no card do lead quando houver conversa atrelada e permitir iniciar ou retomar uma conversa no **WhatsApp Studio**.
- **Regras:**
  - Quando o lead estiver atrelado a uma conversa com `contactAvatarUrl`, usar essa foto no avatar do card do lead (com fallback para iniciais se não houver foto).
  - Se o time tiver o add-on e conexão ativa:
    - Se já existir conversa vinculada ao lead: mostrar prévia da última mensagem + botão **`Abrir conversa`**.
    - Se ainda não existir conversa: mostrar botão **`Iniciar conversa no WhatsApp Studio`** (chama `POST .../conversations` com `leadId` e redireciona para `/${supabaseId}/whatsapp?conversationId=...`).
  - Se o lead não tiver telefone cadastrado, desabilitar com tooltip explicativo ("Cadastre um telefone no lead para iniciar conversa").
- **Wireframe de baixa fidelidade:**

```text
Topo do Card do Lead (LeadDialog):
+----------------------------------------------------+
| [ (FOTO WA) ]  Maria Souza                         |
|                (11) 97777-6666 • Lead atrelado     |
+----------------------------------------------------+

Bloco WhatsApp Studio dentro do Card do Lead:
+----------------------------------------------------+
| WhatsApp Studio                            [Beta]  |
+----------------------------------------------------+
| (Caso ja tenha conversa:)                          |
| Ultima msg: "Combinado, aguardo sua confirmacao"   |
| Hoje, 14:19                 [ Abrir no WhatsApp ]  |
+----------------------------------------------------+
| (Caso nao tenha conversa ainda:)                   |
| Nenhuma conversa iniciada com este lead.           |
|                  [ Iniciar conversa no WhatsApp ]  |
+----------------------------------------------------+
```

- **Estados:** Carregando, sem add-on/sem conexão, sem telefone no lead, sem conversa prévia, com conversa prévia.
- **Estado de implementação:** Implementado (substitui o `LeadWhatsAppCard` legado); sem inspeção visual renderizada.
- **Pendências:** inspeção visual com `impeccable` e `browser-harness` (não executada).
