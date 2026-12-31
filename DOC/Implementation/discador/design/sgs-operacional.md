# Design Brief (`impeccable shape`) — Discador: SGS Operacional (Fase 3)

**Superfície:** `app` (autenticada, register `product`, modo **Operate**, restrita a `manager` e `master`).  
**Autoridade visual:** `DESIGN.md` (RE UI `@/components/reui/*`, laranja `#FF6900` em CTAs/ênfase ativa, `Poppins + Inter`, mobile-first `360px+`, zero `iframe`, zero cores hardcoded).

---

## 1. Objetivo e Público

- **Usuário principal:** Managers e Masters que lideram times comerciais usando a discadora e precisam acompanhar a operação do dia em segundos (quem está falando, quem está em pausa longa, campanhas ativas, alertas do Radar e escuta segura de gravações).
- **Telas cobertas na Fase 3:**
  - **`/[supabaseId]/discador/ao-vivo`:** abas deep-linkáveis `?tab=visao-geral|ao-vivo|radar`.
  - **`/[supabaseId]/discador/operacao`:** abas operacionais `?tab=ligacoes|campanhas` (as demais abas `listas`, `qualificacoes`, `agentes`, `login` ficam estruturadas para a Fase 4).

---

## 2. Estados e Conteúdo por Aba

1. **`Visão geral` (`/discador/ao-vivo?tab=visao-geral`):**
   - Filtro de período (`Hoje`, `Últimos 7 dias`, `Últimos 30 dias` ou intervalo customizado em `America/Sao_Paulo`).
   - 4 cards de resumo sem empilhar caixas (`Total de ligações`, `Conexões / Atendidas`, `DMC / Contato efetivo`, `Conversões e TMA`), mais breakdown por qualificação.
2. **`Ao vivo` (`/discador/ao-vivo?tab=ao-vivo`):**
   - Assinatura em tempo real via Supabase Realtime Broadcast (`dialer:team:{teamId}:live`) com atualização controlada e botão manual de atualizar.
   - Tabela/cards responsivos de operadores do time com estado atual (`Disponível`, `Em ligação`, `TPA`, `Pausa`, `Manual`, `Offline`), campanha atual e tempo no estado.
3. **`Radar` (`/discador/ao-vivo?tab=radar`):**
   - Painel de alertas gerado pelas **15 regras operacionais** (`Crítico`, `Atenção`, `Conforme`), com resumo por operador.
   - Drawer/Dialog de configuração dos limiares da equipe (`PUT /api/v1/discador/sgs/radar/rules`: jornada diária, meta diária de conversões, limite de pausa, TMA mínimo, taxa mínima de conexão/DMC etc.).
4. **`Ligações` (`/discador/operacao?tab=ligacoes`):**
   - Lista paginada a partir de `DialerCallLog` do time com filtro por data/status/busca, exibição da qualificação/direção/duração e **player de áudio inline** acionado sob demanda via `GET /api/v1/discador/sgs/recordings/[callId]` (registrando auditoria).
5. **`Campanhas` (`/discador/operacao?tab=campanhas`):**
   - Lista apenas as campanhas autorizadas em `DialerTeamConfig.externalCampaignIds`, exibindo status (`Ativa` / `Pausada`), modo manual habilitado (`allowsManual`), preditiva e tempo de TPA.
6. **Estados padrão:** Skeletons no carregamento, `Empty` quando não houver dados ou quando a discadora do time estiver desativada/sem permissão, e `toast` de erro amigável via Smooth UI.

---

## 3. Restrições e Anti-Objetivos

- **Dupla barreira multi-tenant:** nunca exibir campanhas, operadores ou gravações de outro time.
- **Zero exposição de tokens `3cs_`:** o player de áudio solicita URL assinada sob demanda pelo backend (`callLogId` interno, nunca ID externo de discagem).
- **White-label total:** sempre utilizar **"discadora"** nas cópias e mensagens.
- **Conformidade técnica:** `page -> context -> service`, `API_CLIENT_BASE`, alvos ≥ 44 px, texto ≥ 11 px, e cobertura E2E com `runResponsiveChecks`.
