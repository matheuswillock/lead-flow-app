# Design Brief (`impeccable shape`) — Discador: Operador Nativo, Submenu e Click-to-Call (Fase 2)

**Superfície:** `app` (autenticada, register `product`, modo **Operate**).  
**Autoridade visual:** `DESIGN.md` (tokens semânticos `--surface-*`, laranja `#FF6900` apenas em CTAs primários/estados ativos, `Poppins + Inter`, RE UI `@/components/reui/*`, zero cores hardcoded, zero `iframe`).

---

## 1. Objetivo e Público

- **Usuário principal:** Operadores (SDR / Closer) e Managers com ramal `ASSIGNED` operando sob pressão comercial diária em ligações ativas e receptivas.
- **Problema resolvido:** Eliminar múltiplas abas, senhas separadas da discadora e `iframe` de formulário externo. A partir do login único do Corretor Studio, o operador conecta o ramal WebRTC nativo (`JsSIP`), atende/disca, atualiza o lead diretamente no CRM nativo e qualifica a chamada na mesma tela.
- **Fluxo de entrada:**
  - Menu lateral **Discador** (badge **Beta**) com 4 sub-rotas: `Operador` (`/discador/operador`), `Painel ao vivo` (`/discador/ao-vivo`, `managerOnly`), `Desempenho` (`/discador/desempenho`, `managerOnly`) e `Operação e Base` (`/discador/operacao`, `managerOnly`). `/discador` redireciona conforme o papel.
  - Botão **Ligar** no `LeadCard.tsx` (e ficha do lead) visível apenas quando `FEATURE_SLUGS.DIALER` está habilitado no time.

---

## 2. Estados da Interface

1. **Carregando (`loading.tsx` / Skeleton):** skeletons semânticos da barra de status e das colunas sem layout shift.
2. **Sem licença / Sem permissão / Kill-switch desligado (`Empty`):** estado `Empty` claro explicando que nenhum ramal está vinculado ao perfil ou que a discadora do time está desativada, sem exibir credenciais nem detalhes técnicos do provedor.
3. **Pronto / Em espera (Idle / Offline / Conectando):**
   - Barra superior compacta com seletor de campanha (apenas campanhas autorizadas ao time), botão de entrar/sair da campanha, status do ramal de áudio (microfone + registro SIP), controle de modo manual, pausa e mudo.
   - Área principal com resumo do dia do operador (ligações, tempo falado, agendamentos), teclado manual, meus agendamentos e log recente de eventos.
4. **Em ligação / Pós-atendimento (TPA / ACW):**
   - Workspace em 3 colunas (em desktop `lg:grid-cols-12`, empilhada em mobile `360px+`):
     - **Esquerda (3 cols):** Ficha do contato atual (nome, telefone com `ButtonCopy`, origem/campanha, tentativas, cronômetro da chamada).
     - **Centro (5 cols):** **Formulário/Ficha nativa do Lead no Corretor Studio** (busca automática pelo telefone ou criação rápida vinculada ao time, edição de nome/e-mail/CNPJ/observações e agendamento nativo no calendário do Studio — nunca `iframe`).
     - **Direita (4 cols):** Painel de Qualificações com busca, seleção de tabulação, observação e agendamento de retorno (`schedule_at`).
5. **Em pausa (Work break):** banner/painel dedicado com motivo da pausa, cronômetro em contagem regressiva e botão único de retorno (`Sair da pausa`).
6. **Erro / Falha de microfone / Queda de rede:** alerta acionável com botão de reconectar áudio/sessão sem perder o rascunho da qualificação ou edição do lead; notificações via Smooth UI `toast`.

---

## 3. Ações Principais

- Conectar/desconectar na campanha (login transparente via backend, zero senha).
- Ligar manualmente (teclado numérico + DDI/DDD) ou via **Botão Ligar** no `LeadCard` (orquestração automática: conectar áudio → entrar na campanha em modo manual → discar).
- Silenciar microfone (`Mudo`), enviar DTMF e encerrar chamada (`Desligar`), com bloqueio no primeiro clique durante requisição em voo.
- Buscar, criar ou atualizar o Lead nativo do Studio durante ou logo após a chamada.
- Qualificar a chamada (obrigatório quando em TPA/ACW) com observação e retorno opcional.
- Alternar pausa e consultar fila de agendamentos pessoais.

---

## 4. Restrições e Anti-Objetivos

- **Zero `iframe`:** nem para ficha de lead, nem para webphone/áudio.
- **Zero segredos no browser:** nenhum token `3cs_` ou credencial master trafega para o client; apenas parâmetros efêmeros do ramal autenticado (`telephonyId`, `extensionPassword`, `sipUri`, `wssUrl`).
- **White-label total:** toda copy e mensagem de erro usa exclusivamente **"discadora"** (PT-BR).
- **Mobile-first (`360px`+) & Governança:** componentes exclusivamente de `@/components/reui/*`, `ButtonCopy`, `Empty`, `toast`, alvos de toque ≥ 44px (`max-lg:h-11` / `min-h-11`), texto funcional ≥ 11px, `API_CLIENT_BASE` para chamadas HTTP, e cobertura E2E com `runResponsiveChecks`.
- **Board intacto para quem não usa discadora:** `LeadCard.tsx` não altera altura nem exibe o botão **Ligar** em times sem `FEATURE_SLUGS.DIALER`.

---

## 5. Decisões Confirmadas pelo Owner

1. **Submenu Beta já completo na Fase 2:** As 4 rotas reais (`/discador/operador`, `/discador/ao-vivo`, `/discador/desempenho`, `/discador/operacao`) são criadas na Fase 2, com `/discador` redirecionando por papel e estado inicial estruturado nas abas das Fases 3–4.
2. **Troca de campanha restrita a Manager/Master:** Operadores visualizam apenas a campanha em que estão operando (sem seletor para trocar de campanha). Apenas `manager` e `master` podem selecionar/trocar a campanha.
3. **Click-to-call com seleção automática e sem fluxo automatizado:** Ao clicar em **Ligar** no `LeadCard` sem campanha ativa, o backend seleciona automaticamente a primeira campanha ativa do time com `allowsManual = true`, entra em modo manual e disca. Ao finalizar a ligação originada do card, o operador permanece em modo manual (não retorna automaticamente ao fluxo preditivo/automatizado da discadora).
