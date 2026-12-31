# Notas de frontend: cotação no formulário de captação

Briefings aprovados pelo owner em 12/12/2026: `design/lead-form-quote-toggle.md`, `design/public-form-quote-tab.md`, `design/quote-diagnosis.md`.

## Toggle "Cotação" nas configurações do formulário

Estado: Localmente.

Arquivos:
- `app/[supabaseId]/integrations/lead-form/features/components/LeadFormQuoteToggle.tsx`
- `app/[supabaseId]/integrations/lead-form/features/context/LeadFormQuoteSettingsHook.ts`
- `app/[supabaseId]/integrations/lead-form/features/services/LeadFormPageService.ts`
- `app/[supabaseId]/integrations/features/components/LeadFormIntegration.tsx`

- [x] T.G1: toggle liga e desliga e grava no time
  CHECK: `e2e/specs/product/integrations/lead-form.spec.ts` › "toggle Cotação liga e desliga a aba no formulário público", no stack de containers.
  EXPECT: PUT 200, `aria-checked` e `Team.leadFormQuoteEnabled` alternam; valor original restaurado.
  EVIDENCE: passou em 13/12/2026 (18 passed no conjunto de specs).
- [x] T.G2: alvo de toque de 44 px no celular
  CHECK: `runResponsiveChecks` no mesmo spec.
  EXPECT: sem alvo menor que 44×44 em 360 px.
  EVIDENCE: falhou com 36×20 e 36×24; corrigido com o padrão do toggle do CRM (`max-lg:h-11 … max-lg:bg-clip-padding`); passou.

## Aba Cotação do formulário público

Estado: Localmente.

Arquivos: `app/lead-form/[supabaseId]/[teamId]/features/quote/**`, `features/components/PublicLeadForm.tsx` (abas e formulário compartilhado), `components/plan-simulator/psim.css` (classes `dx-`).

- [x] Q.G1: fluxo completo até o lead com a cotação
  CHECK: `e2e/specs/public/lead-form.spec.ts` › "monta o diagnóstico, cria o lead com a cotação e abre o link do cliente".
  EXPECT: nome reaproveitado do formulário de lead, laudo com três opções, POST 201 com só `{ token }`, lead com SDR e idades no formato do CRM, `PlanQuote.source = public_lead_form`, link do cliente sem telefone.
  EVIDENCE: passou em 13/12/2026. Achou dois bugs, corrigidos: `setSelectionRange` em campo de e-mail derrubava a etapa; operadora fora da lista de planos do backoffice recusava o lead.
- [x] Q.G2: responsivo da aba
  CHECK: spec "responsivo: aba Cotação…" (360 px).
  EXPECT: sem rolagem horizontal, alvos de 44 px, movimento reduzido respeitado.
  EVIDENCE: passou depois de subir os gatilhos das abas para `min-h-11` no celular.

## Laudo (SDR e cliente)

Estado: Localmente.

Arquivos: `components/plan-simulator/diagnosis/DiagnosisReport.tsx`, `diagnosisReportModel.ts`, `app/cotacao/[token]/features/container/ClientQuoteContainer.tsx`.

- [x] L.G1: laudo do cliente a partir do snapshot
  CHECK: `e2e/specs/public/cotacao/token.spec.ts` › "cotação do formulário de captação abre o laudo…".
  EXPECT: ordem do diagnóstico, fita no primeiro plano, WhatsApp do consultor, sem rolagem horizontal.
  EVIDENCE: passou em 13/12/2026.

## Validação visual

- `impeccable` (harden, clarify, adapt, typeset, colorize, polish), uma etapa por vez, sobre o código e as capturas. Ajustes aplicados: espaço duplo nos rótulos da barra do SDR, logo da operadora atual na barra "hoje", linha de ações alinhada à direita no celular, área de toque do toggle e das abas.
- Inspeção renderizada: Playwright no container de testes, contra o stack com o catálogo real de planos copiado do Postgres local. Configurações, perguntas, laudo, diálogo do link e link do cliente em 1440 px (claro) e 375 px (claro e escuro). Nenhuma rolagem horizontal. Console só com ruído do ambiente (scripts do Vercel Insights ausentes no stack e 401/404 de recursos do shell).

## Não verificado

- `browser-harness`: a aba aberta no Chrome compartilhado ficou em segundo plano, sem renderizar (DOM vazio, captura expirou). A inspeção foi feita com Playwright no container. Não traga o Chrome para frente sem pedido do owner.
- Supabase Auth/Storage reais e o envio pelo WhatsApp (só o link `wa.me` foi conferido).
- SDRs e closers não abrem `/integrations/*` hoje: o proxy só deixa passar perfis com papel de gerente. Por isso o modo somente leitura do toggle só aparece para esses perfis.

## Regra de anexo em lead existente

Decidido pelo owner em 30/12/2026 (substitui a regra de 13/12/2026): quando o contato já é um lead do time, a cotação é anexada a ele mesmo que o lead seja de outro SDR ou não tenha responsável. O responsável não muda e os campos do lead não são sobrescritos; o feed registra o novo envio e a cotação. Só um lead na lixeira fica sem a cotação, que permanece na lista do SDR. A resposta pública é a mesma em todos os casos (só o token).

- [x] A.G1: regra coberta por teste com controle negativo
  CHECK: `bun test app/api/useCases/integrations/PublicLeadQuoteUseCase.test.ts`
  EXPECT: duplicata ativa anexa, com qualquer responsável; duplicata na lixeira não anexa e responde igual. O E2E `lead-form.spec.ts` confere que o responsável não muda e que a atividade é gravada.
