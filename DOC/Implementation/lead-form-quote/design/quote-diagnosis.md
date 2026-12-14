# Briefing: laudo do diagnóstico (SDR e cliente)

Superfícies:
- Visão do SDR, ao fim da aba Cotação (`app/lead-form/[supabaseId]/[teamId]`).
- Visão do cliente, em `app/cotacao/[token]`, quando a cotação veio do formulário.

Um único componente, `components/plan-simulator/diagnosis/DiagnosisReport.tsx`, serve aos dois. Modo Read com fechamento em ação.

## Objetivo e público

- SDR: conferir o resultado com o cliente e criar o lead com a cotação em um clique.
- Cliente: entender em segundos quanto pode economizar (ou quanto custa entrar) e quais três opções foram escolhidas, com rede hospitalar e preço por pessoa.
- Sucesso: o cliente chama o consultor ou aceita uma das opções.

## Direção

- Autoridade visual: o mundo do simulador (`.psim`), como no MVP. O laudo é "um exame com o resultado no topo".
- Sequência (igual ao MVP):
  1. Faixa de destaque: data, frase com o primeiro nome do cliente e número grande em laranja ("pode economizar até R$ X/mês" ou "a partir de R$ X/mês"). Ao lado, barras "hoje × opções" com os logos.
  2. "O que encontramos no seu perfil": vidas, estado, plano atual ou acomodação, hospital; achados com ícone (mediana do mercado, tempo no plano e carências, hospital na rede, aviso de PME).
  3. "Três opções selecionadas": cartões com logo, plano, selos (acomodação, coparticipação, PME), total, preço por pessoa, economia em verde (ou aviso), hospital de referência, tabela por idade e rede expansível.
  4. Próximos passos (3) e faixa de CTA.
  5. Rodapé com a data das tabelas e o aviso legal.
- Foco: o número grande da economia. O primeiro cartão leva a fita "Melhor equilíbrio" ou "Mais recomendado".

## Diferenças entre SDR e cliente

- SDR: barra superior sólida com "Editar respostas", "Nova simulação" e o botão principal **"Criar lead com cotação"**. Depois de criar, um diálogo mostra o link `/cotacao/<token>` com "Copiar link" e "Enviar no WhatsApp" (mensagem do MVP com o telefone do cliente). O botão principal vira "Ver link do cliente".
- Cliente: sem barra de ferramentas e sem telefone, e-mail ou CNPJ. A faixa de CTA mostra "Falar com o consultor" via WhatsApp do SDR responsável, se o SDR tiver telefone.

## Estados

- Sem economia possível (`noSave`): título "O seu plano já está com um bom preço" e as alternativas mais próximas.
- Menos de três planos: título e grade se ajustam ("Opções selecionadas"); nenhum plano: mensagem e volta para editar.
- Criar lead: botão travado no primeiro clique com indicador; erro com toast e nova tentativa; sucesso abre o diálogo do link.
- Link do cliente inválido ou expirado: a página "Cotação indisponível" que já existe.

## Layout e resposta

- Faixas de largura total com conteúdo de até 1180 px. A faixa de destaque divide em duas colunas a partir de 860 px; abaixo disso empilha.
- Cartões em `auto-fit` de no mínimo 320 px; empilham no celular. Barras de comparação animam uma vez na entrada (desligado com `prefers-reduced-motion`).
- Números com algarismos tabulares. Logos sempre em fundo branco nos dois temas.

## Restrições e decisões em aberto

- O laudo do cliente é imutável: vem do snapshot gravado no compartilhamento, não do catálogo atual.
- Cotações antigas, sem diagnóstico, continuam na página atual de `/cotacao`.

## Aprovação

Aprovado pelo owner em 12/12/2026, sem ajustes.
