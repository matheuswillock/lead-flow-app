# Briefing de Design — Lista de Espera e Toggle "Em breve" no Backoffice

- **Superfície:** `backoffice` (`Operate`)
- **Direção:** Tokens canônicos de `DESIGN.md` (`Poppins`, bordas precisas, tabelas densas, `FieldGroup` + `Field`, `Badge`, `Skeleton`).
- **Escopo visual:**
  1. Modal/tabela em `/backoffice/features`: novo `Switch` **"Em breve e Lista de espera"** (`waitlistEnabled`), mutuamente exclusivo com `betaEnabled`, e badge `"Em breve · Lista de espera"` na listagem.
  2. Nova página `/backoffice/features/lista-de-espera` (submenu de `Funcionalidades` no `BackofficeSidebar`): seletor de funcionalidades com contagem de inscritos (pré-seleciona `Discador`), busca por nome/e-mail/conta, filtro por papel (`Todos`, `Master`, `Manager`), exportação CSV e tabela de inscritos com ação de remoção para `fullAccess`.
  3. Novo evento `"Lista de espera"` (`waitlist_joined`) na `/backoffice/notificacoes-vendas`, com templates JSON padrão, Discord e Slack.
- **Estados:** `loading` (`Skeleton`), `empty`, `error`, somente leitura quando `!user.fullAccess`, responsivo em 360px/375px e 1440px.
