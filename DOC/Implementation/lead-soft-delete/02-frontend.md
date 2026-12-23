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

## Ajustes de 23/12/2026

Fotos de SDR e closer, filtros RE UI, ações no menu de três pontos, lead completo só para leitura e histórico com agendamentos. Verificado contra o servidor de desenvolvimento no container de testes.

| Verificação | Resultado |
|---|---|
| E2E `product/leads-excluidos` | 12 pass, em execuções separadas |
| E2E `backoffice/crm` e `backoffice/clients/masterId` | 4 pass |
| `test/lead-deletion` | 279 pass |
| Card completo em 360, 375 e 1440 px | sem rolagem horizontal, alvos de 44 px no toque |
| Teclado no card | foco preso no diálogo e devolvido ao lead ao fechar |
| Contraste no card | tema escuro sem falhas; no claro, `muted-foreground` dá 4,39:1 e a etiqueta ativa da linha do tempo do CRM 2,25:1 |
| Console | só 401 de `/api/q/realtime/auth-token`, porque o ambiente de testes não tem Supabase Auth |
| `impeccable` | detector sem achados; auditoria manual dos critérios |

| Defeito encontrado | Correção |
|---|---|
| O histórico devolvia o caminho interno do arquivo anexado | campo removido da resposta |
| O menu não abria dentro do painel | o menu nasce dentro do painel |
| Esc no menu fecharia o painel junto | Esc fecha só o menu |
| Texto digitado logo após "Limpar filtros" se perdia | a busca é limpa na hora, sem esperar a URL |
| Com o `Badge` novo da `develop`, o selo de prazo ficou com ícone grande e quebrava linha | tamanho do ícone fixado e texto em uma linha |

Os dois contrastes do tema claro vêm de token e componente compartilhados do app e não foram alterados aqui.

## Não verificado

- `browser-harness`: não usado; a verificação renderizada foi feita com Playwright.
- Leitor de tela.
- Supabase Auth e Storage reais, Google Calendar e envio pelo Resend.

## Limites conhecidos

- Em 1440 px com o menu aberto, nomes muito longos ocupam várias linhas na coluna "Lead".
- O painel e os diálogos fecham sem animação de saída, consequência da correção dos cliques.
