# Design Briefing — Página MCP em Integrações (`app/[supabaseId]/integrations/mcp`)

- **Superfície:** App autenticado (`app/[supabaseId]/integrations/mcp`).
- **Objetivo:** Permitir que o usuário copie a URL do servidor `Corretor Studio MCP`, consulte o guia passo a passo de conexão para **Gemini (Antigravity)**, **Claude**, **ChatGPT (GPT)** e **Outros (Cursor / CLI)**, veja as tools disponíveis e revogue conexões OAuth 2.1 ativas do time.
- **Usuário:** `master`, `manager` ou `operator` com acesso à feature `studio-mcp` (filha de `integration`).
- **Estados:**
  - `loading`: skeleton para lista de conexões ativas.
  - `empty`: mensagem clara orientando como conectar o primeiro assistente de IA.
  - `error`: alerta acionável com botão **Tentar novamente**.
  - `populated`: cards com nome do cliente MCP, usuário que autorizou, escopos, última utilização e botão **Revogar acesso**.
- **Ações:** Copiar URL `/api/mcp`, copiar snippets JSON/config por cliente (Gemini/Antigravity, Claude, ChatGPT, Outros), revogar grant ativo.
- **Restrições:** Seguir tokens de `DESIGN.md`, componentes shadcn (`Card`, `Tabs`, `Button`, `Badge`, `Skeleton`), sem rolagem horizontal em 375px e 1440px.
