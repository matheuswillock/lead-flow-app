# Dados do pagador nos checkouts

## Objetivo e usuário

Permitir que clientes paguem sem descobrir dados cadastrais ausentes somente após o envio. A pessoa revisa e corrige os dados de cobrança antes de avançar ou iniciar o pagamento.

## Direção e sequência

Superfície checkout, modo Operar. Preservar a identidade e os componentes atuais; tornar explícita a etapa de dados do pagador nos fluxos em que ela ainda não existe. O fluxo segue a ordem já definida por cada checkout: plano/itens, dados exigidos do pagador e pagamento.

## Escopo e regras

- Pré-preencher cada campo com os dados disponíveis na base; valor ausente permanece vazio, visível e editável.
- Os dados editados são usados para a cobrança e não sobrescrevem o perfil de uma conta existente.
- No `/checkout` de nova contratação, os dados do formulário também continuam sendo usados para criar a conta.
- Exibir os campos exigidos pelo contrato do checkout e pela forma de pagamento escolhida. Endereço e cartão permanecem condicionais às regras existentes; campos de cartão continuam no componente seguro.
- Bloquear avanço/envio enquanto algum dado obrigatório estiver ausente ou inválido. Validar no cliente e manter validação no servidor.
- Informar no formulário que a edição é dos dados do pagador e não altera o perfil existente. Toast de erro deve explicar o problema em linguagem útil, sem detalhes internos do provedor.

## Estados e interação

- Carregamento: manter os estados e skeletons existentes; não mostrar formulário com dados de prefill parcialmente carregados.
- Dados incompletos ou inválidos: erro associado ao campo; avanço/pagamento não acontece e o foco vai ao primeiro campo inválido.
- Pagamento rejeitado: toast claro; manter os valores digitados para correção e nova tentativa.
- Sucesso: manter a tela e o estado de confirmação existentes.

## Restrições

PT-BR, componentes e tokens canônicos de `DESIGN.md`, foco visível e compatibilidade responsiva. Verificar a interface renderizada em 375 px e 1440 px, incluindo console, overflow horizontal e estados de carregamento, vazio e erro.

## Aprovação

Brief aprovado pelo usuário em 2026-12-15. Regras confirmadas: carregar os dados da base, permitir edição livre e manter os valores alterados como dados do pagador, sem alterar o perfil existente.
