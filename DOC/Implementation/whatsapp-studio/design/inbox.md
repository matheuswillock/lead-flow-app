# Briefing de Design — Inbox do WhatsApp Studio (`/[supabaseId]/whatsapp`)

- **Superfície:** `app` (register `product` / modo `Operate` — densidade operacional controlada, tokens de `DESIGN.md` em `Poppins + Inter`, laranja como acento primário e cores semânticas de estágio `--stage-*` da pipeline).
- **Ajuste aprovado em 2026-12-12:** acesso às configurações pela engrenagem da inbox, sem subitem lateral. No modal, tab ativa com contraste e indicador evidente; busca de leads com autocomplete ReUI e entrada de telefone ReUI em pt-BR.

## 1. Objetivo e Usuário
- **Usuário:** Corretores de planos de saúde (Operators — SDR/Closer —, Managers e Master do time) operando sob pressão comercial.
- **Objetivo:** Visualizar e responder conversas simples (1:1) do número de WhatsApp compartilhado do time, identificar em segundos o **Lead atrelado** (com foto real e **badge do status na pipeline**), ou atrelar um lead / assumir/atribuir a conversa (`SDR` / `Closer`) sem sair do fluxo.

## 2. Estados
- **Carregando:** `content-skeleton` na lista lateral de conversas e na área da thread.
- **Beta sem add-on ativo (`!hasAccess("whatsapp")`):** exibe o **Paywall Beta** centralizado com `glow-hover-card` + `smooth-button` ("Contratar WhatsApp Studio") levando para `/addon-checkout/[pendingActionId]`.
- **Add-on ativo sem conexão (`status !== "connected"`):** banner/estado vazio orientando Master ou Manager delegado (`canManageTeamWhatsApp`) a ir para `Configurações` conectar o QR Code; membros comuns veem aviso claro de que o número do time está desconectado.
- **Lista vazia:** estado vazio com CTA `+ Nova conversa` (`smooth-button`).
- **Erro:** `toast` de erro + opção `onRetry` nas mensagens que falharem no envio.
- **Conversa ativa:** 2 colunas no desktop (lista `320px–360px` à esquerda, thread à direita) e navegação em stack no mobile (`375px`) com botão voltar no header da conversa.

## 3. Ações Principais
- **Buscar conversas** (`float-input`): filtra por nome, telefone ou nome do lead (respeitando visibilidade estrita do Operator).
- **`+ Nova conversa`** (`smooth-button`): abre modal com `tabs` (`Selecionar Lead` / `Digitar número`) e envio opcional de mensagem inicial.
- **`+ Atrelar lead`** (em destaque no header quando `leadId === null`) / trocar ou desvincular lead: abre modal `LinkLeadModal` com busca de leads do time.
- **`Atribuir`** (ao lado do lead no header): abre `AssignConversationModal` (Operator assume conversa sem dono para si; Manager/Backoffice/Master escolhem SDR e/ou Closer).
- **`Abrir lead`**: abre o card/drawer do lead no CRM quando vinculado.
- **Enviar mensagem simples**: `ai-prompt-input` (`Enter` envia, `Shift+Enter` quebra linha) + anexo básico (`animated-file-upload` para imagem, áudio, vídeo e documento) + `ai-conversation` + `ai-message`.

## 4. Restrições e Anti-objetivos
- Apenas conversa simples 1:1 (texto + mídia básica). Sem menus de tags, bots, handoff ou ligações.
- Operator nunca vê nem pesquisa conversas atribuídas a outros operadores.
- Todos os controles interativos em `360px/375px` com altura mínima de toque `44px` (`min-h-11`), sem rolagem horizontal, e respeito a `prefers-reduced-motion`.
- Construído com SmoothUI (`ai-conversation`, `ai-message`, `ai-prompt-input`, `animated-list`, `count-badge`, `content-skeleton`, `float-input`, `glow-hover-card`, `smooth-button`, `tabs`, `animated-file-upload`, `scroll-area`, `button-copy`, `toast`).

## 5. Perguntas Abertas
- Nenhuma (wireframes e regras aprovados em `spec-frontend.md`).
