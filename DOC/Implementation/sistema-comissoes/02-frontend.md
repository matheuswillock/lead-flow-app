# Comissões: gate de design da tela

Tela `app/[supabaseId]/comissoes`, briefing aprovado em [design/comissoes.md](design/comissoes.md) (2026-12-01).

## Validação feita (2026-12-02)

| Etapa | Como | Resultado |
|---|---|---|
| `impeccable` harden, clarify, adapt, typeset, colorize, polish | Revisão da tela por cada lente, em sequência, mais `detect.mjs` sobre a pasta da feature | Detector sem achados. Ajustes aplicados: botão principal estourando a largura no celular e no desktop (corrigido), rótulos dos filtros truncados (encurtados), "Antecipada" repetido na linha (virou "Tudo recebido"), vigência espremida no formulário (linha própria), foco no primeiro campo com erro, título no tamanho de título de página do `DESIGN.md` |
| `bun run design:check` | CLI | EXIT=0 |
| Render | Next dev da árvore atual + Chrome (Playwright), harness local com API simulada pelas funções reais de `lib/commissions` | 1440, 375 e 360 px: `scrollWidth == innerWidth`; alvos de toque da tela ≥ 44 px em 375; foco visível (anel de 2 px); estados com dados, vazio, carregando e erro; detalhe, formulário vindo do CRM e erros de validação conferidos |

## Não verificado

- Tela com banco e login reais: o ambiente desta sessão não tem acesso ao registry de imagens (stack em container) nem aos binários do Prisma, então a spec `e2e/specs/product/comissoes.spec.ts` não rodou aqui. Ela precisa ficar verde na CI.
- As seis etapas do `impeccable` foram feitas como revisão por lente, não como seis execuções separadas da skill.
- Tema escuro e leitor de tela.
