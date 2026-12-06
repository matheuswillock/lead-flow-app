# Progresso: videochamadas com LiveKit

Referências: [README.md](README.md) · [01-feature.md](01-feature.md) · [05-decisoes.md](05-decisoes.md)

## Estado da entrega (2026-12-01)

Este arquivo é append-only: entradas antigas não são reescritas; correções entram como entrada nova e datada.

| Item | Situação |
| --- | --- |
| Código de produto | **Não iniciado.** Esta pasta contém apenas documentação de planejamento em `DOC/Implementation/videochamadas-livekit/`. |
| Decisões D1 a D20 | **Decidido** em 2026-11-30 e **revisado em 2026-12-01** (MVP no LiveKit Cloud Build, free tier). Detalhes em [05-decisoes.md](05-decisoes.md). |
| LiveKit Cloud (Build, US$ 0/mês) | Escolhido para o MVP (conta/chaves ainda a configurar na Vercel). |
| VPS Hostinger KVM 4 | **Adiada (pós-MVP).** Só será contratada se o volume e o custo do Cloud justificarem a migração. |
| Migrations, jobs de Supabase Cron, notificações novas | Não criados. Só a pipeline aplica migrations, depois do merge, com autorização do dono. |
| Fase 0 (Validação inicial no Cloud) | Não iniciado. |
| Branch | `feature/videochamadas-livekit` (mergeada na `develop` via PR #1464); revisão de 2026-12-01 aplicada na documentação. |
| Commit e push | Ver o registro cronológico abaixo. |

## Árvore de execução

| Fase | Estado |
| --- | --- |
| 0. Validação inicial (Cloud) | Não iniciado |
| 1. Sala (MVP) | Não iniciado |
| 2. Moderação e duração | Não iniciado |
| 3. Notificações | Não iniciado |
| 4. Monitoramento e telemetria | Não iniciado |
| 5. Migração self-hosted (condicional) | Adiado (pós-MVP) |

## Auditoria

| Verificação | Comando | Resultado |
| --- | --- | --- |
| Nenhum PR com estrutura de vídeo | `gh pr list --state all --search "<termo>"` para `video`, `chamada`, `meet`, `webrtc`, `livekit` e `jitsi` | `webrtc`, `livekit` e `jitsi` vazios; os demais voltaram PRs sem relação com vídeo (agenda, billing, webhooks) |
| Nenhuma branch com nome de vídeo | `git branch -a` filtrado por `video`, `chamad`, `meet`, `webrtc`, `livekit`, `jitsi`, `zoom`, `agora` | Só `bugfix/webhooks-13-meeting-link-legacy-http` (link de reunião legado) e `claude/twilio-auto-dialer-G9DOm` (voz) |
| Nenhuma dependência de SDK de vídeo no código | `grep -rIliE 'livekit\|webrtc\|jitsi\|agora\|daily-co\|twilio-video'` em `.ts`, `.tsx`, `.json`, `.md`, `.prisma`, `.sql` | Sem uso de SDK de vídeo; os acertos foram campos de link de reunião e docs de outros assuntos |
| Link de reunião hoje é URL externa | leitura de `ScheduleMeetingDialog.tsx` e `prisma/schema.prisma` (`Lead.meetingLink`) | Campo de texto; placeholder `https://meet.google.com/...`; link do Calendar do closer ou colado à mão |
| Infraestrutura reaproveitável | `grep` por `web-push`, `dispatchWebPush`, `Notification` e `MEETING_REMINDER` | Existem `dispatchWebPush`, casos de uso de assinatura e consentimento, a tabela `Notification` e o tipo `MEETING_REMINDER` |
| `pg_cron` ainda não usado no repositório | `grep -rIlE 'pg_cron\|cron\.schedule\|pg_net'` em `.sql`, `.ts`, `.md` | Só em arquivos de skills; nenhum código ou migration do produto |
| Precedente de serviço na VPS | `ls deploy/` | `deploy/openwa-gateway/` (Bun e TypeScript, Dockerfile, auth, webhook, testes), `deploy/hostinger/` (com Caddyfile) |
| Preços e limites de provedores | páginas oficiais, consultadas em 2026-11-30 | Ver "Números e premissas" em [01-feature.md](01-feature.md) |

## Registro cronológico (append-only)

### 2026-11-30: documentação inicial

- Brainstorm conduzido com o dono; as decisões D1 a D20 foram confirmadas na conversa.
- Criados `README.md`, `01-feature.md`, `04-progresso.md` e `05-decisoes.md` nesta pasta. Nenhum arquivo de código foi alterado.
- Branch `feature/videochamadas-livekit` criada a partir de `origin/develop` em `5afab7799`.
- Commit e push: registrados na próxima entrada.

### 2026-11-30: commit e push

- Commit `62af8fffc` (`docs(videochamadas): registra decisões, porquês e fases da sala de vídeo com LiveKit`).
- Primeiro push barrado pelo hook de pre-push: governança, lint e typecheck passaram, e `bun test` reprovou 1 de 145 testes de UI (`BackofficeBethaniaOverview > paginates the event log with the API page size`). Esse arquivo de teste, rodado sozinho três vezes, passou nas três (7 pass, 0 fail). A falha ocorreu só na suíte completa e não tem relação com esta branch, que só adiciona documentação.
- Segundo push, sem alterar nada: validação completa passou (`governance:*`, `lint:pt-br:strict`, `prisma:generate`, `lint`, `typecheck` e `test`) e a branch foi criada em `origin/feature/videochamadas-livekit`, rastreando a si mesma.
- Pull request: aberto pela CI, não criado à mão. Número a registrar quando existir.

### 2026-11-30: pull request aberto pela CI

- Segundo commit `8bc33cb7a` enviado: validação completa do pre-push passou de novo e a branch no remoto ficou em `8bc33cb7a`.
- PR [#1464](https://github.com/matheuswillock/lead-flow-app/pull/1464), base `develop`, aberto pela CI, mergeável e sem rascunho.
- Checks no momento da leitura: `Validate branch prefix` passou; `CI Light (VPS)`, `Typecheck` e `E2E (Playwright)` em andamento; `Build` e `Supabase Preview` pulados. Resultado final não verificado.
- O app não vinculou o PR à sessão. A chamada `bind_pr` foi negada pelo classificador do modo automático, então o acompanhamento de CI fica por conta do dono.

### 2026-12-01: revisão de estratégia do MVP para LiveKit Cloud (free tier Build)

- Por decisão do dono, o MVP passa a usar o **LiveKit Cloud no plano gratuito Build** (US$ 0/mês: 5.000 minutos-participante WebRTC, 50 GB de banda de saída e até 100 participantes simultâneos, com limite rígido), rodando a operação inteira apenas na Vercel + LiveKit Cloud.
- A contratação da VPS Hostinger KVM 4, o spike de infraestrutura e o serviço `deploy/livekit-monitor/` ficam adiados para o pós-MVP (Fase 5 condicional), a serem avaliados conforme o consumo real e o custo do plano pago (*Ship*) no Cloud.
- Atualizados [README.md](README.md), [01-feature.md](01-feature.md), [05-decisoes.md](05-decisoes.md) (especialmente D5, D6, D7, D13, D19 e D20) e este arquivo.

## Pendências que bloqueiam

- Criar a conta/projeto no LiveKit Cloud (plano Build) e aprovar a SPEC para iniciar a Fase 0 e as SPECs técnicas (`spec-backend.md` e `spec-frontend.md`).
- Confirmar a regra de tiles no celular (D9).
- Responder as perguntas em aberto para o MVP em [01-feature.md](01-feature.md).

## Gates raiz

- [x] R1: `lint:pt-br:strict` passa com a documentação nova.
  - CHECK: `bun run lint:pt-br:strict`
  - EXPECT: exit 0
  - EVIDENCE: EXIT=0, "1284 arquivo(s) verificado(s), nenhum erro de acentuação encontrado" (2026-11-30)
- [x] R2: `governance:check` passa.
  - CHECK: `bun run governance:check`
  - EXPECT: exit 0
  - EVIDENCE: EXIT=0, "[governance:check] OK" (2026-11-30). A lista de specs E2E órfãs que aparece na saída já existe na `develop` e não vem desta branch.
- [x] R3: links relativos entre os documentos resolvem.
  - CHECK: abrir cada link relativo de `README.md`, `01-feature.md` e `05-decisoes.md`
  - EXPECT: todos os destinos existem na pasta
  - EVIDENCE: 12 links relativos verificados com `[ -f ]`, todos existem (2026-11-30)
- [x] R4: nenhum segredo, chave ou token nos documentos.
  - CHECK: `grep -riE 'secret|token|api[_-]?key|senha' DOC/Implementation/videochamadas-livekit`
  - EXPECT: só menções conceituais, sem valores
  - EVIDENCE: só a própria linha do CHECK acima e menções conceituais a token e segredo; nenhuma string longa com cara de chave (2026-11-30)
