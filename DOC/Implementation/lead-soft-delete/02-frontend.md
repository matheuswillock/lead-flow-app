# Gate de frontend: Leads excluídos

Telas, conforme o briefing aprovado em `design/leads-excluidos.md`:

- `app/[supabaseId]/leads-excluidos` (master e managers do time)
- `app/backoffice/(app)/clients/[masterId]/leads-excluidos`
- `app/backoffice/(app)/crm/leads-excluidos`

Verificação feita em 22/12/2026, contra o build de produção servido no container de testes.

## Executado

| Verificação | Resultado |
|---|---|
| E2E `product/leads-excluidos` | 9 pass |
| E2E `backoffice/crm/leads-excluidos` | 2 pass |
| E2E `backoffice/clients/masterId/leads-excluidos` | 2 pass |
| Capturas Playwright em 360, 375 e 1440 px | 28 capturas; revisão visual por amostragem |
| Estados na tela do time | lista, painel, histórico, restaurar, exclusão definitiva, pausa, sem resultado, carregando e erro |
| Console do navegador | só os scripts `_vercel/insights` e `_vercel/speed-insights`, que não existem fora da Vercel |
| ESLint nos arquivos alterados | exit 0 |
| `governance:check-ui`, `check-reui-migration`, `check-responsive`, `check-e2e-pages`, `check-api-masking` | exit 0 |
| `lint:pt-br:strict` | exit 0 |
| `design:check` | exit 0 numa cópia do commit com quebras de linha LF; no checkout do Windows acusa diferença por CRLF |
| `impeccable` | aplicado como revisão manual dos critérios da skill |

## Defeitos encontrados na tela renderizada e corrigidos

| Defeito | Correção |
|---|---|
| Página sem cliques depois de abrir um diálogo pelo painel | painel e diálogo não ficam abertos ao mesmo tempo; o foco volta ao lead |
| Lead restaurado ausente na primeira abertura do funil | a restauração expira o cache na hora |
| Trocas rápidas de filtro se perdiam | cada troca parte do último pedido, não da URL ainda antiga |
| Restauração em lote mostrava dois avisos | um só aviso, na página |
| Caixa de seleção pequena para toque | área clicável de 44 px |
| Rótulo do diálogo com linhas coladas | entrelinha ajustada |

## Não verificado

- `browser-harness`: não usado; a verificação renderizada foi feita com Playwright.
- Tema escuro e leitor de tela.
- Supabase Auth e Storage reais, Google Calendar e envio pelo Resend.

## Limites conhecidos

- Em 1440 px com o menu aberto, nomes muito longos ocupam várias linhas na coluna "Lead".
- O painel e os diálogos fecham sem animação de saída, consequência da correção dos cliques.
