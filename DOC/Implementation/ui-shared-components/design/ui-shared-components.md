# Briefing de design: componentes compartilhados (Fase B)

Status: **aguardando aprovação do usuário** (gate `screen-design-gate`). Nenhum JSX foi escrito.

Superfície: app autenticado, backoffice e checkout de adesão (`/adesao`). Tokens de `DESIGN.md` valem em todas. Regras de origem: `DESIGN.md` seção 5 e `DOC/Implementation/whatsapp-studio/design/ajustes-visuais-v2.md` (seções 6 a 8).

## Entrega 1: ButtonCopy em todo o app

**Objetivo.** Todo botão que copia para a área de transferência usa `components/smoothui/button-copy`. Hoje 53 arquivos `.tsx` (61 chamadas de `navigator.clipboard`) fazem isso à mão com ícone `Copy`. Quatro já usam o ButtonCopy.

**Usuário.** Corretor e equipe interna (backoffice) copiando link, código PIX, ID de lead, segredo de webhook, HTML de e-mail, CNAME.

**Estados.** Repouso, copiando, copiado (2 s), erro. O erro hoje não aparece quando `onCopy` não devolve a promise do clipboard; cada troca passa a devolver a promise (`return navigator.clipboard.writeText(...)`) para o estado de erro funcionar.

**Ações.** Copiar o mesmo texto de antes. Onde havia toast de sucesso, o toast permanece (decisão P2 abaixo).

**Restrições.**
- `size="compact"` ao lado de texto inline (telefone, link, código, ID); tamanho padrão nos demais.
- Alvo de toque de 44 px em ponteiro grosso já está no componente.
- O wrapper `div.flex.justify-center` do ButtonCopy pode quebrar alinhamento em linha; verificar cada tela em 375 px e 1440 px.

**Lacunas do componente (mudança mínima necessária).**
1. O rótulo de acessibilidade é fixo e em inglês ("Copy", "Copied", "Copying...", "Copy failed. Try again"). Hoje o app usa rótulos específicos em PT-BR ("Copiar link", "Copiar ID do lead", "Copiar código PIX", "Copiar segredo de assinatura"). Para preservar o `aria-label`, proponho uma prop opcional `label` (ex.: "Copiar link") que gera "Copiar link", "Copiando...", "Copiado", "Falha ao copiar. Tente de novo". Sem `label`, o padrão passa de inglês para PT-BR (corrige o WhatsApp Studio também; não muda tamanho nem visual).
2. Cerca de 7 botões têm texto visível ("Copiar link" 5x, "Copiar HTML" 2x). O ButtonCopy é só ícone.

## Entrega 2: Empty no CRM e no board

**Objetivo.** Time com zero leads vê `components/ui/empty` em tela cheia, no lugar das colunas vazias.

**Estados.**
- Carregando: skeleton atual, sem Empty.
- Erro: mensagem de erro atual, sem Empty.
- Vazio (zero leads no time, sem filtro ativo): `Empty` com `EmptyMedia` (ícone), `EmptyTitle` "Nenhum lead ainda", `EmptyDescription` curta, `EmptyContent` com a ação primária **Novo lead**.
- Com leads: board e pipeline como hoje; "Solte aqui" por coluna permanece.
- Filtro sem resultado com time que tem leads: **não** vira Empty de zero leads; mantém o comportamento atual.

**Ações.** Uma só: Novo lead (mesmo handler do botão existente).

## Entrega 3: limpeza de caixas aninhadas

**Objetivo.** Aplicar a regra "não empilhar caixas" nas telas mais visíveis. Fica para depois: auditar, listar os piores casos e propor a lista ao usuário antes de qualquer edição. Sem JSX nesta entrega até a lista ser aprovada.

## Perguntas abertas (preciso de decisão)

- **P1.** Os ~7 botões com texto ("Copiar link", "Copiar HTML") viram ícone compacto com `aria-label`/tooltip, ou mantemos o texto ao lado do ButtonCopy? Recomendo ícone compacto com `label`, para seguir a regra do DESIGN.md.
- **P2.** Manter os toasts "copiado" onde existem? Recomendo manter todos (comportamento preservado); o ícone de check do ButtonCopy fica como feedback adicional.
- **P3.** Aprova a prop `label` em ButtonCopy e o padrão PT-BR nos rótulos?
- **P4.** `components/smoothui/ai-message` copia texto de mensagem de IA e `leadForm` / `ApiCatalog` copiam trechos de código; entram na troca ou ficam como exceção justificada se o layout não comportar?

## Verificação planejada

`design:check`, typecheck, lint, governance, `lint:pt-br:strict`, testes afetados; renderização em 375 px e 1440 px via stack em container. `impeccable` CLI e `browser-harness` podem não estar disponíveis; o que não rodar será registrado.
