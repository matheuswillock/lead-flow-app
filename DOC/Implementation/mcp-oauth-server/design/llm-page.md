# Design Briefing — Página Pública LLM & MCP (`app/llm/page.tsx`)

- **Superfície:** Página pública de documentação e descoberta para IA/SEO/Google Ads (`/llm`).
- **Objetivo:** Apresentar o `Corretor Studio MCP` para assistentes de IA, desenvolvedores e crawlers, expondo endpoint (`POST /api/mcp`), discovery OAuth 2.1 (`/.well-known/*`), link para `/llms.txt`, catálogo de tools e guias para Gemini (Antigravity), Claude, ChatGPT e Cursor.
- **Usuário:** Crawlers de IA, desenvolvedores e corretores avaliando integrações de IA do Corretor Studio.
- **Estados:** Página estática/SSR limpa, sempre disponível, com botões de navegação para criar conta / acessar Integrações e copiar URLs.
- **Restrições:** Seguir `DESIGN.md`, incluir JSON-LD estruturado (`SoftwareApplication` + `WebAPI`), responsivo em 375px e 1440px.
