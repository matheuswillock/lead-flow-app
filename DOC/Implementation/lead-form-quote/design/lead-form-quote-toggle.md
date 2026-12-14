# Briefing: toggle de simulação no formulário de captação

Superfície: app autenticado (modo Operate). Tela: `app/[supabaseId]/integrations/lead-form`.

## Objetivo e público

- Quem chega: master, manager ou backoffice configurando o formulário do time. SDRs e closers também abrem a página para copiar o link.
- O que precisam fazer: ver em um segundo se a cotação está ligada no formulário e, se tiverem permissão, ligar ou desligar.
- Sucesso: o estado muda com um clique, sem sair da página, e o link público passa a mostrar a aba Cotação em até poucos segundos.

## Direção

- Autoridade visual: `DESIGN.md` e os componentes do app (shadcn). Nada novo no mundo visual.
- Na linha do link (`LeadFormIntegration.tsx`), depois dos botões copiar e abrir, entra um `Switch` com o rótulo "Cotação" à esquerda, no mesmo container `rounded-full` com borda usado no toggle Pipeline ↔ Kanban (`DESIGN.md` §5).
- Abaixo da linha, uma frase curta explica o efeito: "Com a cotação ligada, o formulário ganha a aba Cotação com o simulador de planos."
- No hub de integrações o componente continua sem o toggle (prop opcional).

## Estados

- Carregando a configuração: o Switch aparece desabilitado com `Skeleton` no lugar do rótulo, sem salto de layout.
- Sem permissão de edição (SDR, closer): Switch visível e desabilitado, com texto de ajuda "Só o gerente ou o master podem alterar".
- Time sem a feature do simulador: o toggle não aparece.
- Salvando: Switch travado até a resposta; toast de sucesso ("Cotação ligada no formulário" / "Cotação desligada no formulário") ou de erro, com o estado revertido.

## Layout e resposta

- Até 640 px a linha quebra: o Input ocupa a primeira linha e os botões e o toggle ficam na segunda, alinhados à direita. Alvos de toque de 44 px.
- Foco visível no Switch e anúncio do estado por `aria-checked` (nativo do Switch).

## Fora de escopo

- Mudar o texto, o link curto ou o destino.
- Configurar quais operadoras entram no diagnóstico.

## Aprovação

Aprovado pelo owner em 12/12/2026, sem ajustes.
