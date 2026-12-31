# Brief de Design: Landing Page Pública da Reunião (`/meet/[token]/[slug]`)

- **Superfície:** página pública transacional + landing de conversão (`/meet/[token]/[slug]`), modo **light** alinhado a `DESIGN.md` (tokens `--background`, `--card`, `--foreground`, `--primary`, `--btn-primary-bg`, fonte `Poppins` + `Inter`).
- **Objetivo e público:** apresentar ao lead convidado os detalhes da reunião agendada, permitir RSVP (quando aplicável), abrir o link do Google Calendar e reforçar o valor do diagnóstico/estudo com CTAs consistentes de participação.
- **Estrutura da tela (fiel à referência enviada e adaptada ao Design System Corretor Studio):**
  1. **Topbar:** marca Corretor Studio à esquerda + botão pill/outline `"Participar da reunião"` à direita.
  2. **Hero (2 colunas no desktop, 1 no mobile):**
     - Esquerda: título display `"Plano de saúde de empresário se decide com estudo, não com tabela."` (com destaque de peso e cor semântica do sistema).
     - Direita: **Card de Calendário da Reunião** (`mês` no topo escuro, `dia` grande, `dia da semana` abaixo; ao lado: `"<leadName>, seu diagnóstico com nosso Especialista"`, horário formatado `HH'h'mm`, `"Pelo Google Meet"`, contador regressivo ao vivo, botão `"Participar da reunião"`, link `"Ver evento no Google Calendar"` e bloco RSVP quando `canRespondToRsvp` for `true`).
  3. **Faixa de Operadoras (marquee contínuo):** logos reais do app (`/operadoras/sulamerica.svg`, `hapvida.svg`, `notredame.svg`, `alice.svg`, `amil.svg`, `bradesco.svg`, `porto-seguro.svg` e `/landing-templates/alvora/assets/operators/omint.svg`).
  4. **Seção "Dois caminhos. Qual é o seu?":** 2 cards lado a lado — *Reestruturação inteligente* (superfície clara) e *Proteger o empresário* (superfície escura contrastada) — ambos com link/ação `"Participar da reunião"`.
  5. **Seção "Como trabalhamos":** 3 colunas (`01 Diagnóstico`, `02 Estudo personalizado`, `03 Proposta ideal`) com ícones em `--primary`.
  6. **Seção "O que fazemos por você":** seção em superfície escura contrastada com grade 3×2 de 6 entregas (*Prévia de reembolso*, *Inclusão e exclusão de beneficiários*, *Autorizações*, *Marcação de consultas e exames*, *Análise de reajuste*, *Treinamentos e apoio ao RH*).
  7. **Seção final "O primeiro passo é o diagnóstico.":** reutiliza o componente de **Card de Calendário + `"Participar da reunião"`**.
  8. **Rodapé:** `"Made with 🧡 by Corretor Studio"` (sem dados de endereço de terceiros).
- **Título da aba do navegador (`document.title` / `generateMetadata`):**
  - Dinâmico no formato `Corretor Studio - [nome do lead]` e, no cliente, atualizado a cada segundo com o contador regressivo (ex.: `Corretor Studio - Matheus · 08h 05min 58s` ou `Corretor Studio - Matheus · Reunião pronta`).
- **Estados e restrições:**
  - Estados `loading`, `error` e `ready` preservados.
  - Botão `"Participar da reunião"` só habilita a entrada externa quando `data.joinAllowed && data.meetingLink`; antes do horário liberado (`T - 5 min`), clicar nos CTAs secundários da página faz scroll suave até o card de calendário/contador no topo ou exibe o estado de espera.
  - Usar exclusivamente `@/components/reui/*` e tokens de `DESIGN.md`; alvos de toque >= 44px; responsivo em 375px e 1440px.
- **Perguntas abertas:** nenhuma — aprovado o briefing, iniciar implementação.
