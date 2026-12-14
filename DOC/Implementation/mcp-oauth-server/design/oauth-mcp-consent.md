# Design Briefing — Consentimento OAuth (`Corretor Studio MCP`)

- **Superfície:** Auth / OAuth consent (`app/oauth/mcp/consent`).
- **Objetivo:** Permitir que o usuário autenticado no Corretor Studio selecione exatamente **um time** e aprove os escopos solicitados pelo cliente MCP.
- **Usuário:** `master`, `manager` ou `operator` conectando Claude, ChatGPT, Cursor ou Gemini (Antigravity).
- **Estados:**
  - `loading`: validando sessão e parâmetros OAuth com skeleton limpo.
  - `empty`: usuário sem times ativos no Corretor Studio.
  - `error`: parâmetros OAuth inválidos ou erro ao confirmar autorização.
  - `ready`: cartão centralizado (`max-w-lg`) com nome do cliente MCP, seletor de time único, lista de permissões (`leads:read`, `leads:write`, `meetings:read`, `meetings:write`, `simulator:read`) e botões **Autorizar acesso** / **Cancelar**.
  - `submitting`: desabilita ações e exibe indicador de carregamento durante geração do código PKCE.
- **Ações:** Selecionar time, **Autorizar acesso** (`POST /api/oauth/mcp/consent` -> redirect `redirect_uri?code=...&state=...`), **Cancelar** (redirect `redirect_uri?error=access_denied&state=...`).
- **Restrições:** Usar tokens de `DESIGN.md` (`bg-background`, `bg-card`, `text-foreground`, `border`, `btn-primary-accessible` / shadcn `Button`, `Card`, `Badge`); layout responsivo sem rolagem horizontal em 375px e 1440px.
