# Briefing: "Sair" no checkout de add-on

**Status:** aprovado. A aprovação é a instrução do dono de "finalizar" esta pendência (registrada em [checkout-pagamento-dedicado.md](checkout-pagamento-dedicado.md), "Fora do escopo"). Briefing escrito antes do JSX, conforme `.claude/skills/screen-design-gate/SKILL.md`.

## Superfície

Checkout autenticado (modo **Operate**). Tela: `/addon-checkout/[pendingActionId]`, que usa o `PublicCheckoutShell` (variante `light`).

## Estado atual (antes)

O checkout de regularização (`/pagamento/[supabaseId]`) tem o cabeçalho `CheckoutAccountHeader` com "Sair". O add-on exige login desde a decisão D16, mas o cabeçalho do shell só tem a marca e "Voltar ao site". Quem abriu o link com a conta errada não tem como trocar de conta sem sair do fluxo.

## Usuário

Master ou operador logado que abriu o link de compra do add-on e precisa sair da sessão (conta errada, computador compartilhado) sem perder o contexto do checkout.

## Direção

- **Estrutura:** o "Sair" entra no cabeçalho que já existe no shell, no grupo de ações à direita, ao lado de "Voltar ao site". Sem segundo cabeçalho.
- **Opcional:** o shell também serve ao self-checkout público e à adesão por link, onde não há sessão. O "Sair" só aparece quando a página do add-on liga a prop `showSignOut` (repassada por `PublicCheckoutFlow`). O padrão é desligado.
- **Ação:** formulário com a server action `signout` (`app/actions/auth.ts`), a mesma do `CheckoutAccountHeader`. Depois de sair, vai para `/sign-in`.
- **Aparência:** botão `ghost`, tamanho `sm`, ícone `LogOut` e rótulo "Sair", texto `text-muted-foreground` sobre o fundo `bg-card` do cabeçalho (mesma cor do link vizinho, discreto e legível). Hover para `text-foreground`.
- **Alvo de toque:** 44 px de altura abaixo de `lg` (`max-lg:min-h-11`). Foco visível herdado do `Button`.
- **Celular (375 px):** o rótulo "Sair" permanece visível; "Voltar ao site" já recolhe para só o ícone abaixo de `sm`. O cabeçalho não pode rolar na horizontal.

## Estados

Cabeçalho com e sem sessão (prop desligada = idêntico ao atual), foco por teclado, envio em andamento (o redirecionamento da action cobre). A tela de confirmação ("Pagamento confirmado") usa o mesmo shell e também mostra o "Sair".

## Reuso

`signout`, `Button` (shadcn), `LogOut` (Lucide), o cabeçalho `light` do `PublicCheckoutShell`.

## Fora do escopo

Trocar "Voltar ao site" por "Voltar ao Corretor Studio" no add-on e qualquer mudança nos demais checkouts.

## Verificação

Teste de marcação do shell (com e sem a prop), `design:check`, tipos e lint. Renderização no navegador em 1440 px e 375 px, com e sem o "Sair" (registrada no relatório da fase).
