# Briefing: aba Cotação do formulário público

Superfície: formulário público de captação (modo Operate). Tela: `app/lead-form/[supabaseId]/[teamId]`, aberta pelo link curto `/s/<código>`.

## Objetivo e público

- Quem chega: o SDR ou corretor do time, normalmente com o cliente na linha (ligação ou WhatsApp). Pressa, atenção dividida, muitas vezes no celular.
- O que precisa fazer: montar em menos de dois minutos um diagnóstico com três planos reais e transformar isso em lead com cotação no CRM.
- Sucesso: lead no CRM com a cotação anexada e um link pronto para mandar ao cliente.

## Direção

- Topo da página: `Tabs` do app com "Formulário de lead" e "Cotação". A aba Formulário de lead fica exatamente como hoje.
- **Autoridade visual da aba Cotação: o mundo do simulador (`PlanSimulatorShell` + `psim.css`).** É o visual do protótipo validado, já em produção no simulador e na página do cliente: Poppins, laranja de acento, verde só para economia, logos das operadoras em fundo branco. O MVP usa a mesma identidade, então as regras novas entram no `psim.css`, escopadas sob `.psim`, e não no CSS solto do MVP.
- Tese de interação: uma pergunta por tela, como no MVP (estilo Typeform). Número da pergunta em laranja, pergunta grande, resposta logo abaixo, botão OK com dica "Enter ↵". Opções com letra (A, B, C) e atalho de teclado. Barra de progresso fina no topo da aba. Navegação ↑/↓ fixa no canto inferior direito.
- Sequência:
  1. SDR responsável (obrigatório; lista de SDRs do bootstrap).
  2. Nome, telefone, e-mail e CNPJ (opcional).
  3. Tipo: redução de custo ou novo plano.
  4. Estado.
  5. Idades, uma linha por pessoa, titular primeiro.
  6. Redução: operadora atual (grade de logos), acomodação atual, coparticipação, valor atual, tempo no plano. Novo plano: acomodação desejada.
  7. Hospital de referência (opcional, busca no catálogo).
- **Reaproveitamento:** nome, telefone, e-mail, CNPJ, idades, plano atual, valor e hospital vêm do mesmo estado da aba Formulário de lead. Pergunta já respondida aparece com a resposta preenchida e o OK ativo; o SDR passa com Enter. O que for preenchido na Cotação também aparece na aba Formulário de lead.
- Ao terminar, uma tela curta "Montando o diagnóstico" (três itens marcados em sequência, respeitando `prefers-reduced-motion`) e depois o laudo (briefing `quote-diagnosis.md`).

## Estados

- Bootstrap carregando ou com erro: os mesmos do formulário atual.
- Validação inline por pergunta (mensagens do MVP): telefone com DDD, e-mail, CNPJ com 14 números, idades de 0 a 110, valor mínimo plausível.
- Busca de hospital: vazio ("Nenhum hospital com esse nome na rede do estado"), carregando e erro de rede com nova tentativa.
- Simulação sem planos para o perfil: mensagem clara e opção de editar respostas.
- Erro ao simular (rede ou catálogo): mensagem com "Tentar de novo"; as respostas são mantidas.
- Rascunho salvo no navegador por time; "Nova simulação" limpa tudo.

## Layout e resposta

- Coluna única de até 680 px centralizada; a partir de 360 px sem rolagem horizontal. No celular a dica de Enter some e a numeração vai para cima da pergunta.
- Grade de operadoras em `auto-fill` de no mínimo 140 px. Alvos de toque de 44 px.

## Restrições e decisões em aberto

- Texto em PT-BR, falando com o SDR ("Nome do cliente", "Idades").
- Sem agendamento de reunião nesta aba; o lead entra como nova oportunidade.
- Mistura de dois mundos na mesma página (Tabs do app e conteúdo `.psim`): aceita porque as famílias tipográficas e o acento são os mesmos. Para aprovar ou ajustar.

## Aprovação

Aprovado pelo owner em 12/12/2026, sem ajustes.
