# Briefing: página de assinatura sem a estrutura de blocos

**Status:** aprovado pelo dono no chat em 2026-11-30 e implementado (`SubscriptionSummary.tsx`, `SubscriptionUpgradeSection.tsx`). Decisão em [05-decisoes.md](../05-decisoes.md) (D29). Visto numa renderização com os componentes reais e dados de exemplo em 1280 px e 375 px, sem rolagem horizontal; a página real não sobe localmente (Postgres local quebrado). Mudanças em relação à proposta: o upgrade também some do diálogo (a seção fica na página) e o botão "Atualizar" (sincronizar) ficou ao lado de "Detalhes" na seção do plano.

## Pedido do dono (2026-11-30)

A página de assinatura inteira é uma grade de blocos (cartões) e isso é um erro de design: o conteúdo precisa fluir como uma página só. (A frase do dono chegou cortada em "precisa ser inte…"; a leitura adotada aqui é "contínuo e integrado". Corrigir se for outra.)

## Superfície

`app/[supabaseId]/subscription`, aba "Resumo", no shell com sidebar. Modo **Operate**. A aba "Faturas" não muda neste briefing.

## Estado atual

Grade de cartões (`md:grid-cols-2 xl:grid-cols-4`): plano (cartão grande), Times, Usuários, Período, Detalhamento da cobrança, Créditos e Cliente. Cada um com borda, sombra e cabeçalho próprio. A informação fica espalhada e o olho salta de caixa em caixa. O upgrade de prazo abre um diálogo.

## Direção

Uma coluna de leitura, largura máxima de uns 720 px, seções separadas por espaço e uma linha fina (`border-t`), sem cartões, sem sombra e sem ícone decorativo por seção. Sempre os mesmos tokens e componentes do projeto (`Badge`, `Button`, `Progress`).

1. **Seu plano.** O nome do plano com o selo de status, o valor com o prazo ("R$ 129,90 por mês"), a próxima cobrança (dd/mm/aaaa) e "Detalhes" como link. Logo abaixo, o upgrade **na própria página**: os prazos mais longos como linhas selecionáveis, com "pagar agora" e o novo vencimento, e o botão "Continuar para o pagamento". Sem diálogo. No anual, a frase "Você já está no maior prazo."
2. **Capacidade.** Times e Usuários como duas linhas de texto com a barra de uso fina ("Times · 1 de 2 · 1 disponível"), sem caixa.
3. **Cobrança.** O detalhamento do valor (plano, usuários e times adicionais) como linhas de rótulo e valor, com o total ao final.
4. **Créditos.** Uma linha com o texto e o botão "Atualizar créditos" (só para o master), que continua abrindo o diálogo que já existe.
5. **Cliente.** Nome e e-mail em duas linhas, no fim.
6. **Celular (375 px).** A mesma ordem, uma coluna, botões `h-11`, valores sem quebra de linha. Sem rolagem horizontal.

## O que não muda

Regras de acesso, o servidor do upgrade (só prazo mais longo, só master), os avisos de cancelada e atrasada no topo, a aba Faturas, e os créditos de e-mail desligados.

## Estados

Master com upgrade disponível, master no anual, gerente delegado (vê a página sem o upgrade e sem o botão de créditos), carência, leitura e atraso (sem upgrade; aviso de regularização no topo), vitalícia (só plano e cliente).

## Verificação prevista

- Testes de tela das seções e das regras de exibição; os testes do cartão de plano e do período são reescritos para as linhas novas.
- Renderização com os componentes reais em 1280 px e 375 px, com `impeccable` e `design:check`, e prints para o dono.
- Não verificado: a página real (o Postgres local não sobe), leitor de tela e WebKit.
