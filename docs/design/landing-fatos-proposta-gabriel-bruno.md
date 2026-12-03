# Fatos da landing: proposta comercial Gabriel Mendes e Bruno Munaro

Superfície: **marketing** (`.landing-page`, light-only), página privada de proposta.
Acesso: somente por link com token (`/proposta/<token>`), `noindex`/`nofollow`, fora do sitemap; qualquer outro token mostra a página de não encontrada, sem dados da proposta.

## Gate (Etapa 1)

| # | Pergunta | Resposta do dono |
|---|---|---|
| 1 | Tema | `.landing-page`, claro |
| 2 | Leitor | Gabriel Mendes e Bruno Munaro, corretores que recebem a proposta comercial |
| 3 | Ação única | WhatsApp 11 93953-4668 com "Quero fazer parte do Corretor Studio" |
| 4 | Números | Tabela abaixo, todos informados pelo dono |
| 5 | Depoimentos | Não há; a seção não existe |
| 6 | Claims proibidos | Resultado garantido, comparação com concorrente; números só como estimativa |
| 7 | Seções | Hero · O que entregamos · Como funciona · Corretor Studio · Investimento · CTA final |
| 8 | Preserve/overhaul | Página nova |

## Inventário de fatos (Etapa 1b)

| Claim | Valor | Fonte | Pode ir ao ar |
|---|---|---|---|
| Público dos leads | PME porte 1 e 2 | Dono (briefing de 2026-12-02) | S |
| Volume de e-mail marketing | 2 mil e-mails por dia | Dono (briefing de 2026-12-02) | S |
| Leads do e-mail marketing | 2 a 4 leads por dia útil, estimativa | Dono (briefing e gate de 2026-12-02) | S, como estimativa |
| Posição de SDR | 1 posição de atendimento | Dono (briefing de 2026-12-02) | S |
| Reuniões do SDR | 3 a 5 reuniões agendadas por semana, estimativa | Dono (briefing e gate de 2026-12-02) | S, como estimativa |
| E-mail marketing | R$ 3.600 pelos 3 meses (R$ 1.200/mês) | Dono (gate de 2026-12-02: valor total do período) | S |
| Posição de SDR | R$ 6.000 pelos 3 meses (R$ 2.000/mês) | Dono (gate de 2026-12-02: valor total do período) | S |
| Total | R$ 9.600 pelos 3 meses · R$ 3.200/mês | Soma dos dois itens acima | S |
| Cartão | até 6x de R$ 1.600 sem juros | Dono (briefing de 2026-12-02) | S |
| Acesso ao Corretor Studio | Incluso nos R$ 9.600 | Dono (resposta à crítica de design, 2026-12-02) | S |
| Print do Kanban | `public/images/landing/crm-kanban.webp` (tela real, já usada na home) | Dono aprovou o uso (2026-12-02) | S |
| CRM, Kanban, Pipeline | Módulos do produto | Dono · `app/[supabaseId]/crm`, `board`, `pipeline` | S |
| Simulador de planos | Simulador PME | Dono · `app/[supabaseId]/pme-simulador` | S |
| Gestão de carteira e renovações | Módulo de carteira | Dono · `app/[supabaseId]/carteira` (`CarteiraRenovacoesView.tsx`) | S |
| Colaboradores com papéis | Gerente, SDR, closer, back-office | Dono · `prisma/schema.prisma` (`UserRole`, `UserFunction`) | S |

## Copy (Etapa 2)

**Cabeçalho:** Corretor Studio · Proposta exclusiva

**Hero**
- Proposta comercial · Gabriel Mendes e Bruno Munaro
- Leads PME na sua agenda e a operação inteira no **Corretor Studio**
- Prospecção ativa por e-mail marketing e SDR dedicado para empresas PME de porte 1 e 2. Cada lead entra direto no seu CRM.
- Botão: Quero fazer parte do Corretor Studio
- Resumo: Plano de 3 meses · E-mail marketing R$ 3.600 · Posição de SDR R$ 6.000 · Total R$ 9.600 · ou 6x de R$ 1.600 sem juros no cartão

**O que entregamos**
- Duas frentes de prospecção no **mesmo público**
- E-mail marketing · 2 mil e-mails por dia · Campanhas diárias para empresas PME de porte 1 e 2. Estimativa: 2 a 4 leads qualificados por dia útil.
- Posição de SDR · 1 posição de atendimento · Um SDR dedicado aborda, qualifica e agenda. Estimativa: 3 a 5 reuniões agendadas por semana.
- Nota: Os números são estimativas de entrega. O volume varia conforme a base trabalhada e o momento do mercado e não representa garantia de resultado.

**Como funciona**
- Do primeiro contato à **reunião**
- 1 Base segmentada · Selecionamos empresas PME de porte 1 e 2 para as campanhas e para a prospecção.
- 2 E-mail marketing diário · 2 mil e-mails por dia apresentam a sua oferta e captam quem demonstra interesse.
- 3 SDR qualifica e agenda · O SDR faz o contato, entende a necessidade da empresa e marca a reunião na sua agenda.
- 4 Você fecha · O lead chega ao seu CRM no Corretor Studio. Você conduz a reunião e fecha.

**Corretor Studio**
- Tudo dentro do **Corretor Studio**
- Os leads da campanha chegam numa operação pronta para converter.
- CRM · Leads e contatos em um só lugar, com responsável e etapa de cada negociação.
- Kanban · Arraste cada lead pelas etapas e veja o que precisa de ação hoje.
- Pipeline · O funil completo, etapa por etapa, para acompanhar o que está perto de fechar.
- Simulador de planos · Monte simulações de planos PME durante o atendimento.
- Gestão de carteira · Acompanhe os clientes ativos e as renovações da sua carteira.
- Seu time com acessos próprios · Cadastre colaboradores e defina o papel de cada um: gerentes, SDRs, closers e back-office.

**Investimento**
- Investimento para **3 meses**
- Composição: E-mail marketing (3 meses) R$ 3.600 · Posição de SDR (3 meses) R$ 6.000 · Total R$ 9.600
- Mensal · R$ 3.200/mês · 3 parcelas: R$ 1.200 de e-mail marketing e R$ 2.000 de SDR
- Cartão de crédito (destaque) · 6x de R$ 1.600 · sem juros, total de R$ 9.600

**CTA final**
- Pronto para colocar sua prospecção PME para **rodar**?
- Fale com a nossa equipe no WhatsApp e comece pelo Corretor Studio.
- Botão: Quero fazer parte do Corretor Studio
- Mensagem pré-preenchida: "Olá! Quero fazer parte do Corretor Studio. Vim pela proposta de Gabriel Mendes e Bruno Munaro."

**Aprovação da copy:** aprovada pelo dono em 2026-12-02, antes de qualquer código em `app/`.
