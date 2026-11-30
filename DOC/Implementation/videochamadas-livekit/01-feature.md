# Videochamadas com LiveKit: a feature

Referências: [README.md](README.md) · [04-progresso.md](04-progresso.md) · [05-decisoes.md](05-decisoes.md)

## Por que a feature existe

O dono acredita que uma sala de vídeo própria traz mais ganho ao CRM em vendas. Hoje o Studio só guarda uma URL externa de reunião (`Lead.meetingLink`), normalmente de Google Meet: ela vem do Calendar do closer, quando ele conectou o Google, ou é colada à mão. Não existe sala própria. Reconhecer automaticamente quem entrou é uma subfeature, não o foco.

**Verificado em 2026-11-30:**
- nenhuma branch ou PR (abertos, mergeados ou fechados) tem estrutura de vídeo; buscas por `webrtc`, `livekit` e `jitsi` em PRs voltaram vazias;
- o PR #306 (`claude/loving-wozniak-y4bmrd`, aberto) e a branch `claude/twilio-auto-dialer-G9DOm` são da discadora de voz (Twilio), sem relação com vídeo;
- no vault (Obsidian), a SPEC "Reuniões — Verificação automática do Google Meet" lista "sala de vídeo própria do Studio" como fora de escopo. Ela continua valendo para reuniões que usam Google Meet;
- a SPEC `corretor-studio-telephony` é voz sobre AWS Connect, sem relação.

## O que a feature implementa

Nada foi implementado. Fases propostas, sem datas e ainda não aprovadas:

| Fase | Entrega | Gatilho para começar | Critério de saída | Estado |
| --- | --- | --- | --- | --- |
| 0. Spike | LiveKit em Docker na KVM 4, `lk load-test`, protótipo de sala com 15 pessoas | VPS contratada pelo dono e SPEC aprovada | Medições de bitrate real de 720p, celular (H264, bateria), créditos de CPU, latência no Brasil e banda por sala. Segue, ou migra para a AWS | Não iniciado |
| 1. Sala | Modelo de dados da sala, rota de token, criação com `max_participants`, janela de entrada, UI própria, chat, tela com áudio | Fase 0 aprovada e briefing de design aprovado | Sala funciona de ponta a ponta no desktop e no celular | Não iniciado |
| 2. Moderação e duração | Co-organizador, silenciar e expulsar, `endsAt`, popups de extensão, Supabase Cron com varredura e limpeza | Fase 1 estável | Sala encerra no horário; extensão até +45 min | Não iniciado |
| 3. Notificações | Avisos in-app e Web Push de início e de entrada | Fase 1 | Organizador é avisado nos dois canais | Não iniciado |
| 4. Monitoramento | `livekit-monitor`, webhooks, página no backoffice | Fase 1 | Painel mostra salas, banda e qualidade por data | Não iniciado |
| 5. Endurecimento | Alertas, teste de carga, revisão dos critérios de migração | Fases 2 a 4 | Alertas configurados e custo real medido | Não iniciado |

As decisões D1 a D20 estão em [05-decisoes.md](05-decisoes.md).

## Decisões

Resumo. Detalhes, porquê, como e quando em [05-decisoes.md](05-decisoes.md).

- LiveKit self-hosted na VPS Hostinger KVM 4; o app segue na Vercel (D5 a D7).
- Sala de até 15 pessoas, entrada por link ou código, sem gravação e com chat efêmero (D1, D2, D12).
- Câmera com alvo de 720p, H264 como padrão, tela em 1080p com áudio só no desktop (D8 a D10).
- Organizador e co-organizadores silenciam e expulsam; co-organizador é só membro do time (D13, D14).
- Duração pela agenda, sala abre 15 minutos antes, extensão até +45 minutos, encerramento por Supabase Cron (D15 a D17).
- Avisos in-app e Web Push (D18).
- Monitoramento por `livekit-monitor`, webhook ao Studio e leitura do banco (D19).
- Código em `deploy/livekit/` e `deploy/livekit-monitor/` (D20).

## Fora de escopo

- Gravação, transcrição, resumo ou análise de conteúdo.
- Sala de espera.
- Compartilhar tela pelo celular.
- Histórico de chat persistido.
- Botões "olho" e circular da referência visual.
- Promoção de convidado a co-organizador.
- Substituir o Google Meet nas reuniões que já o usam.

## Riscos

- **Métricas `*_total` do LiveKit que são gauges.** `livekit_room_total`, `livekit_participant_total`, `livekit_track_published_total` e `livekit_track_subscribed_total` guardam o valor atual, não um acumulado. Usar `rate()` nelas dá números errados: cada queda é lida como reset de contador e vira taxa positiva fantasma. Para taxa de publicação, use `rate(livekit_track_publish_counter{state="success"}[5m])`. Contadores de verdade: `livekit_participant_join_total`, `livekit_packet_total`, `livekit_pli_total`. Confie nas linhas `# TYPE`, não no nome. Muitas famílias só aparecem depois do primeiro evento relevante, então série ausente não indica exportador quebrado. O inventário vem de terceiros e vale para a versão 1.13.3.
- **Porta de métricas sem autenticação.** `:6789/metrics` não tem autenticação. Fica só na rede interna do Docker, nunca no firewall público.
- **Créditos de CPU da Hostinger.** Quando o saldo acaba, a CPU cai para 20% até os créditos voltarem. Um SFU usa CPU de forma constante durante reuniões. É o maior risco do KVM 4 e só o spike mede.
- **Expulsar não revoga token no self-host.** Quem foi removido pode entrar de novo, inclusive com outro navegador e outro nome. Aceito pelo dono.
- **Servidor único.** Uma VPS é ponto único de falha. Cada sala do LiveKit precisa caber em um único nó; várias instâncias exigem Redis.
- **Supabase Cron e `pg_net`.** `cron.job_run_details` não se limpa sozinho. O nome do job não pode ser editado e o mesmo nome sobrescreve. Recomendação oficial: no máximo 8 jobs simultâneos, cada um com no máximo 10 minutos. `pg_net` está em beta, não reenvia e deixa a credencial descriptografada na fila enquanto espera.
- **Tela compartilhada com áudio.** Depende do navegador: no Chrome, escolher uma aba e marcar o áudio da aba; o áudio do sistema só no Chromium e pode gerar eco.
- **Dados pessoais (LGPD).** A página de monitoramento deve usar identificadores pseudonimizados. IP e país entram só se o dono decidir. Sem gravação, o conteúdo da conversa não é armazenado; só metadados de uso e qualidade.
- **Banco e pool de conexões.** Ingestão e consultas de monitoramento consomem conexões do Postgres. Escritas em lote e consultas leves.

## Números e premissas

**Medidos em 2026-11-30 nas páginas oficiais:**
- preços de provedores gerenciados por minuto-participante: Daily US$ 0,0040 (10 mil minutos grátis; US$ 0,0037 acima de 100 mil), Whereby US$ 0,0042 (mais US$ 10,99/mês), Chime US$ 0,0017 (valor do exemplo da página). LiveKit Cloud Ship: US$ 50/mês, 150 mil minutos incluídos, banda a US$ 0,12/GB após 250 GB. JaaS: US$ 99 (300 usuários), US$ 499 (1.500), US$ 999 (3.000);
- presets de vídeo do SDK: h720 = 1280×720, 1,7 Mbps, 30 fps; h1080 = 3 Mbps; tela 1080p30 = 5 Mbps; tela original = 7 Mbps;
- Hostinger KVM 1, 2, 4 e 8: 4, 8, 16 e 32 TB de banda; porta de 1 Gbps; as vCPU usam créditos e caem a 20% quando o saldo acaba;
- AWS: saída para a internet a US$ 0,09/GB (Virgínia) e US$ 0,15/GB (São Paulo); 100 GB grátis;
- benchmark do LiveKit: 150 publicadores e 150 assinantes em 720p com 85% de CPU numa máquina de 16 núcleos.

**Cenários usados nas contas** (hipóteses, não volume real):

| Cenário | Descrição | Minutos-participante | Banda de saída (teto) |
| --- | --- | --- | --- |
| A | 100 reuniões × 3 pessoas × 30 min | 9.000 | ~230 GB |
| B | 1.000 reuniões × 3 pessoas × 30 min | 90.000 | ~2,3 TB |
| C | 1.000 reuniões × 8 pessoas × 45 min | 360.000 | ~27,5 TB |

**Não verificado:**
- volume real de reuniões (não consultei o banco remoto);
- bitrate real: usei o máximo de 1,7 Mbps por tile em 720p, e o consumo real costuma ser menor;
- se a banda de entrada conta na cota da Hostinger;
- se a Hostinger expõe o saldo de créditos de CPU por API;
- se a conta da Hostinger tem datacenter no Brasil (um comparador de terceiros lista o Brasil);
- comportamento em celular: H264, bateria e tiles não foram testados.

## Perguntas em aberto

1. Como o Studio decide "membro do time" ao emitir o token de co-organizador, incluindo o master do time.
2. Cobertura de testes de `deploy/livekit-monitor/` na stack de containers e tratamento pelo `governance:check`.
3. Domínios e certificados da VPS: um para o LiveKit (`wss`) e outro para o TURN.
4. Região do datacenter da Hostinger.
5. A Hostinger expõe o saldo de créditos de CPU por API?
6. Persistir o chat no timeline do lead? Padrão do MVP: não.
7. Retenção das amostras de qualidade no banco do Studio (volume e prazo).
8. Confirmar a regra de tiles no celular (1 tile grande e faixa pequena) e se o dono quer 720p também nos tiles pequenos.
9. Bloquear o retorno de expulsos por sessão de navegador como mitigação simples? Opcional, não decidido.
10. Silenciar só para si (ação local de cada participante): opcional, não decidido.

## Fontes

Consultadas em 2026-11-30.

- LiveKit: pricing, deploy self-hosted, benchmark, screen share, participant management, Room service API, tokens e grants, text streams, SDK de cliente (`options.ts`, presets) e knowledge base de qualidade de vídeo (docs.livekit.io, livekit.com/pricing, github.com/livekit).
- Inventário de métricas do LiveKit, versão 1.13.3, de terceiros: github.com/lfazliev/livekit-prometheus-alerts.
- Hostinger: página de planos de VPS e página de limites de planos.
- AWS: tarifas de transferência de dados e páginas de preços do Lightsail e do Chime SDK.
- Daily, Whereby, 8x8 JaaS e 100ms: páginas oficiais de preços.
- Supabase: guias de Cron, pg_net e agendamento de Edge Functions.
- caniuse, MDN e web-platform-dx: `getDisplayMedia`.
- Vault do Obsidian: SPEC "Reuniões — Verificação automática do Google Meet" e SPEC `corretor-studio-telephony`.
