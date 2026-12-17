# Cobertura automatizada

Esta tabela define o que pode sair das instruções narrativas e quais garantias continuam humanas.

| Comando | Valida | Não valida |
|---|---|---|
| `bun run typecheck` | Geração Prisma e tipos TypeScript | Fluxo em runtime, regra de negócio, UI |
| `bun run lint` | Regras TypeScript recomendadas, Next/Core Web Vitals, hooks e uso de console | `any` explícito, E2E ignorado, qualidade arquitetural completa; métricas de complexidade são warnings |
| `bun run governance:check` | Adapters, metadata, crescimento de allowlists, boundaries Prisma/Repository/Service/HTTP, `Output`, estrutura frontend, arquivos TS, dialogs nativos, API masking, global Bun, nomes físicos Prisma, cobertura de página e presença estrutural de responsividade | Comportamento, qualidade visual, contraste, execução real do E2E |
| Checks dedicados de governance | Reexecutam isoladamente API masking, cobertura E2E e presença de `runResponsiveChecks` | Resultado dos testes ou responsividade real |
| `bun run governance:check-ui` | Texto funcional >= 11px (`text-[Npx]`/`fontSize` em `.tsx` de `app/` e `components/`), `loading.tsx` sem `null`/vazio, cor própria por estágio do pipeline em `DESIGN.md` (só os 3 de perda compartilham), alvo de toque < 44px em `components/ui` e `components/reui` com o par `max-lg:*-11` e cores de estágio do `UI-Kit.html` sem repetição indevida; dívida legada em `legacyExceptions.uiFontFloorAllowlist`, `uiLoadingNullAllowlist` e `uiTouchTargetAllowlist` (congeladas: só encolhem) e decisão de design pontual com `ui-check-ignore: motivo` na linha; só `{button,toggle,input}.tsx` de `components/ui` e `components/reui` entram na checagem de alvo de toque (os demais primitivos seguem em revisão) | Contraste, composição, layout, renderização real e dark mode; só lê código e documentos estaticamente |
| `bun run governance:check-reui-migration` | Import de módulo shadcn legado (`reuiMigration.legacyUiModules`) de `@/components/ui/*` fora da `uiShadcnLegacyAllowlist` (congelada: só encolhe), entrada da lista sem arquivo, módulo novo em `components/ui/` sem classificação e arquivo da lista alterado no diff da branch contra `REUI_MIGRATION_BASE_REF` (CI de branch: `origin/<base do PR>`; local: `origin/develop`; develop/main só congelam); exceção pontual com `reui-migration-ignore: motivo` | Se a tela migrada usa o componente RE UI certo para o padrão, imports relativos, qualidade visual e renderização; arquivo tocado sem import legado não é cobrado |
| `bun run design:check` | Sincronização dos tokens de `DESIGN.md` com `app/globals.css` | JSX, contraste, composição, layout e dark mode renderizado |
| `bun run lint:pt-br:strict` | Heurística de acentuação em textos cobertos | Tom de voz, clareza ou correção semântica da copy |
| Vercel CI (`turbo.json` + `vercel.json`) | Executa, após habilitação no repositório, as tarefas afetadas marcadas com `ci` no grafo do Turborepo; cacheia tarefas elegíveis | Tarefas sem tag ficam fora; cache ou plano `--dry` não garante comportamento; deploy e migrations continuam só no GitHub Actions; o E2E roda nos dois (`e2e:ci` espelha o do GitHub, que segue como gate) |
| Testes unitários/integração | Cenários efetivamente executados | Casos ausentes e integrações externas não ativadas |
| Playwright | Fluxos e asserts presentes nas specs executadas | Qualidade visual fora dos asserts |

## Regras humanas que permanecem

- Nomes significativos, SRP, ausência de abstração prematura e revisão de side effects.
- Autorização antes de banco remoto, force-push ou ações destrutivas.
- Verificação visual medida para qualquer alteração visual.
- Revisão de nomes físicos e intenção do SQL mesmo quando checks passam.
- Controle negativo para testes que protegem comportamento crítico.
