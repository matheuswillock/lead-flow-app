# Design Brief (`impeccable shape`) — Discador: SGS Analítico, Performance e Backoffice Matriz (Fase 4)

**Superfícies:**
- `app` (`/[supabaseId]/discador/desempenho`, `/[supabaseId]/discador/operacao` abas complementares, `/[supabaseId]/performance` enriquecimento condicional)
- `backoffice` (`/backoffice/(app)/discador` abas `Projetos` e `Matriz`)

**Autoridade visual:** `DESIGN.md` (RE UI `@/components/reui/*`, laranja `#FF6900`, `Poppins + Inter`, mobile-first `360px+`, zero `iframe`, zero IA).

---

## 1. Desempenho (`/[supabaseId]/discador/desempenho`)

Abas deep-linkáveis `?tab=ranking|executivo|reunioes|monitoria` com filtro de período (`Hoje`, `Últimos 7 dias`, `Últimos 30 dias`):
1. **`Ranking`:** tabela/cards com posição, operador, ligações, atendidas, taxa de conexão, DMC, conversões e TMA.
2. **`Executivo`:** 4 KPIs consolidados + série diária (`America/Sao_Paulo`) de volume, atendidas, DMC e conversões.
3. **`Reuniões`:** listagem das chamadas convertidas (`isConversion = true`) com operador, telefone, qualificação e data.
4. **`Monitoria`:** ligações com fala (`speakingSeconds >= 15`) e botão **Ouvir** abrindo player inline auditado via `GET /api/v1/discador/sgs/recordings/[callId]`.

## 2. Operação (`/[supabaseId]/discador/operacao` — Abas Fase 4)

Extensão das abas existentes (`ligacoes`, `campanhas`) com:
- **`Listas`:** nome do mailing, total de contatos, contatos restantes e status.
- **`Qualificações`:** catálogo de tabulações com badges semânticas (`DMC`, `Conversão`, `Ativa`).
- **`Agentes`:** licenças atribuídas ao time, ramal, estado atual e métricas do período.
- **`Login`:** histórico diário consolidado (`DialerDailyAgentSnapshot`) com chamadas, conexões, DMC, conversões e tempo falado.

## 3. Enriquecimento condicional em Performance (`/[supabaseId]/performance`)

- **Regra inegociável:** times **sem** a feature `discador` habilitada não sofrem nenhuma alteração visual ou funcional.
- Quando o time possui `discador` habilitada, exibimos um bloco discreto e isolado (`PerfDialerEnrichmentCard`) abaixo dos KPIs principais com total de ligações, atendimentos, DMC e conversões da discadora no período.

## 4. Backoffice Matriz (`app/backoffice/(app)/discador`)

- Aba **`Matriz`:** comparação determinística multi-time (sem IA) exibindo cada projeto/time configurado, assentos ativos, campanhas, ligações/DMC/conversões dos últimos 7 dias, contagem de alertas do Radar e veredito (`Saudável`, `Atenção`, `Crítico`, `Desativado`).
- Aba **`Projetos`:** gestão de contas, times, pool de licenças e kill switch por time.

---

## 5. Restrições

- Zero exposição de tokens `3cs_`.
- White-label integral ("discadora").
- Alvos ≥ 44 px, texto ≥ 11 px, sem empilhamento de caixas e sem `iframe`.
