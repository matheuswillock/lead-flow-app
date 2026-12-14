# Briefing de Design — App Sidebar Retrátil (`@reui/c-sidebar-2`)

- **Superfície:** `app` (`Operate`)
- **Direção:** Tokens canônicos de `DESIGN.md` (`Poppins`, `--sidebar-*`, `--primary`), sem blur nem orbs.
- **Objetivo e público:** Corretores (Masters, Managers, SDRs e Closers) navegando entre operação diária (**Comercial**) e acompanhamento (**Gestão**), com recolhimento para trilho de ícones (`3rem` via `collapsible="icon"` + `SidebarRail`).
- **Estrutura:**
  - `SidebarHeader`: Marca Corretor Studio (`size-8`), `TeamSwitcher` adaptado (tile com iniciais quando recolhido), `SidebarCommandSearch` (`⌘K`, botão de busca completo quando expandido e ícone `size-8` com tooltip quando recolhido).
  - `SidebarContent`: Grupos **Comercial**, **Gestão**, **Backoffice**, **Email** (com `Landing pages` e `Radar` Beta) e **Integrações** (com `Formulários` logo abaixo de `Formulário de Captação`). **Comercial** e **Gestão** abrem expandidos por padrão; grupos sem itens visíveis são omitidos; `Automações` desativada e oculta; grupo `Time` removido da sidebar.
  - `SidebarFooter`: Exclusivamente `NavUser` (`UserProfileMenu`) contendo **Minha Conta**, **Assinatura** (Master), **Usuários**, **Times**, **Documentação**, **Suporte** e **Log out**.
- **Estados:** Expandido (`16rem`), recolhido em ícones (`3rem` + tooltips + `SidebarRail`), mobile (`Sheet` via `SidebarTrigger` com alvo ≥ 44px), item `"Em breve"` habilitado para Master/Manager e `aria-disabled` para demais perfis, contador WhatsApp visível em ambos os modos.
