# Briefing: aviso de carência dentro do app

**Status:** aprovado pelo dono no chat em 2026-11-30 e implementado (`GraceAccessBanner.tsx`, `resolveGraceBanner` em `accountAccessRecovery.ts`). Falta a verificação renderizada. Decisão em [05-decisoes.md](../05-decisoes.md) (D26).

## Superfície

App da conta (shell com sidebar), faixa logo abaixo do cabeçalho, no mesmo lugar do `ReadOnlyAccessBanner`. Modo **Operate**.

## Estado atual (antes)

A assinatura vence e a conta entra em carência (dias 0 a 4 de atraso) com acesso completo. O único aviso é o e-mail. Dentro do app não aparece nada: o master só descobre quando a conta vira somente leitura.

## Usuário

O master (dono da cobrança) com assinatura `past_due` dentro da carência. Quem não é master não vê a faixa: não paga e já tem o administrador como contato.

## Direção

- Componente novo `GraceAccessBanner`, irmão do `ReadOnlyAccessBanner`, no mesmo padrão de `Alert` (`mx-4 mt-2`, ícone `Clock` do Lucide, tokens do `DESIGN.md`, sem cor nova).
- Dados que já existem: `accountAccessDecision.state === "allowed"` com `billingGraceUntil` (ISO) e `isTeamMaster`, ambos de `useTeamContext`, usados em `LayoutContent.tsx` (hoje só para o painel bloqueado).
- Título: "Assinatura vencida: acesso completo até DD/MM/AAAA" (data em `America/Sao_Paulo`).
- Texto (a partir de `sm`; no celular fica sob "Ver detalhes", como no banner de leitura): "Renove para não entrar em modo somente leitura."
- No último dia (data limite = hoje) o título vira "Último dia de acesso completo" e o texto "Depois de hoje a conta passa para somente leitura."
- Botão "Regularizar assinatura" (`h-11`, largura total no celular), levando a `getPaymentRecoveryHref(supabaseId)`, mesma rota do botão do painel bloqueado.
- Não pode ser fechado: dura no máximo 5 dias e some quando o pagamento entra.
- Convive com o banner de leitura? Não: leitura e carência são estados exclusivos de `accountAccessDecision`.

## Estados

Master em carência (faixa), master em último dia (faixa com título de urgência), master em leitura (banner de leitura, sem esta faixa), demais usuários e contas em dia (nada).

## Verificação prevista

- Testes de unidade do componente (marcação, data, último dia, ausência para quem não é master) e da regra de exibição.
- Visto no navegador com a conta de teste em carência, em 1280 px e 375 px, com `impeccable` e `design:check`.
- Não verificado até a implementação: leitor de tela e WebKit.
