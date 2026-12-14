# Decisões: videochamadas com LiveKit

Registro de decisões do brainstorm de 2026-11-30, confirmadas pelo dono na conversa. Cada decisão traz o porquê, o como e o quando. Nada foi implementado: o estado de todas é "Decidido", e a entrada em vigor depende da fase indicada em [01-feature.md](01-feature.md).

Referências: [README.md](README.md) · [01-feature.md](01-feature.md) · [04-progresso.md](04-progresso.md)

Os números de custo e capacidade usam o bitrate máximo e cenários hipotéticos. São tetos, não medições. Ver "Números e premissas" em [01-feature.md](01-feature.md).

## Produto

## D1. Entrada por link ou código, sem conta

- **Decisão:** qualquer pessoa com o link ou o código da sala entra, sem criar conta.
- **Por quê:** o lead é externo e não pode ser obrigado a se cadastrar.
- **Como:** uma rota do Studio emite um token do LiveKit para quem apresenta o link ou o código, com o nome informado. A rota valida a janela de entrada, o limite de 15 pessoas e o estado da sala antes de emitir.
- **Quando:** decidido em 2026-11-30. Entra na Fase 1.
- **Revisar se:** houver abuso por link vazado. O controle forte é a sala de espera (ver D13).
- **Status:** decidido.

## D2. Sem gravação no MVP; chat efêmero

- **Decisão:** nada é gravado. O chat usa o recurso do LiveKit, sem persistência.
- **Por quê:** reduz custo, LGPD, armazenamento e consentimento. O chat do LiveKit não guarda mensagens e quem entra depois não vê as anteriores.
- **Como:** `sendText` e o hook `useChat` do LiveKit, sem tabela de mensagens.
- **Quando:** decidido em 2026-11-30. Vale desde a Fase 1.
- **Revisar se:** o produto pedir histórico no timeline do lead. Isso exigiria o cliente enviar a mensagem também a uma rota do Studio (Route, UseCase, Repository) e uma decisão de LGPD.
- **Status:** decidido.

## D3. Ao estender, mostrar a próxima reunião e quem entrou

- **Decisão:** o popup de extensão avisa em quanto tempo começa a próxima reunião do organizador e se algum participante já entrou.
- **Por quê:** o organizador decide a extensão com contexto, sem conflitar com a agenda.
- **Como:** a UI chama uma rota do Studio que consulta a próxima reunião do organizador e a lista de participantes da sala.
- **Quando:** decidido em 2026-11-30. Entra na Fase 2.
- **Status:** decidido.

## D4. Botões "olho" e circular da referência visual ficam fora

- **Decisão:** a referência visual é implementada sem os botões "olho" e circular.
- **Por quê:** o dono mandou ignorar; o significado não foi esclarecido. O circular parece gravar, o que contraria D2.
- **Quando:** decidido em 2026-11-30.
- **Status:** decidido.

## Provider e infraestrutura

## D5. Provider no MVP: LiveKit Cloud (free tier Build)

- **Decisão:** usar o **LiveKit Cloud** no plano gratuito **Build (US$ 0/mês)** durante o MVP, mantendo a opção de migrar para LiveKit self-hosted apenas se o volume e o custo justificarem.
- **Por quê:**
  - Elimina a necessidade de contratar, configurar e manter uma VPS (Docker, TLS, TURN, Redis, monitoramento de CPU) antes de validar a adoção da sala própria pelos closers e leads.
  - O plano Build inclui **5.000 minutos-participante WebRTC/mês**, **50 GB de banda de saída/mês** e **até 100 participantes simultâneos**, sem cartão de crédito e com limite rígido (não gera cobrança surpresa).
  - A API e os SDKs (web e servidor) são os mesmos do LiveKit self-hosted: se o volume crescer e o custo do plano pago (*Ship* a US$ 50/mês + US$ 0,12/GB excedente) superar o custo operacional de uma VPS, a migração exige apenas subir o container e trocar `LIVEKIT_URL`, `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET`.
- **Como:** configurar as credenciais do LiveKit Cloud na Vercel. O app emite tokens JWT e recebe webhooks diretamente do Cloud. O cliente usa o SDK JavaScript.
- **Quando:** revisado e decidido em 2026-12-01. Entra na Fase 0 e Fase 1 (MVP).
- **Revisar se:** o uso mensal ultrapassar recorrentemente os 50 GB de saída ou 5.000 minutos-participante do plano Build.
- **Status:** decidido.

## D6. Servidor próprio na VPS Hostinger KVM 4 (adiado para pós-MVP)

- **Decisão:** adiar a contratação e o spike da VPS Hostinger KVM 4 (4 vCPU, 16 GB de RAM, 16 TB de banda/mês, porta de 1 Gbps) para depois do MVP, como destino de migração caso o LiveKit Cloud deixe de compensar financeiramente.
- **Por quê:**
  - No início do MVP, operar uma VPS antes de ter volume real adiciona complexidade operacional e risco de créditos de CPU sem retorno imediato.
  - Em escala (ex.: cenário B de 1.000 reuniões × 3 pessoas × 30 min = ~2,3 TB de saída), o LiveKit Cloud *Ship* custaria US$ 50/mês + ~US$ 246/mês de banda excedente, contra US$ 12,99/mês (promo; renova a US$ 28,99) na Hostinger KVM 4. A migração continua economicamente vantajosa quando houver volume alto, mas só faz sentido executá-la quando os números reais do MVP comprovarem essa demanda.
- **Critérios para avaliar a migração do LiveKit Cloud para VPS (Hostinger KVM 4 ou AWS):**
  1. o consumo mensal ultrapassar com frequência os **50 GB de banda** ou **5.000 minutos-participante** do plano Build;
  2. o custo projetado do plano *Ship* (US$ 50/mês + US$ 0,12/GB acima de 250 GB) superar de forma consistente o custo e o esforço operacional de manter a VPS;
  3. no eventual spike na Hostinger, os critérios técnicos de CPU, latência no Brasil e banda forem aprovados (caso contrário, avaliar AWS).
- **Consequências:** a migração continua simples porque os contratos no Studio dependem apenas das variáveis de ambiente (`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`) e da API padrão do LiveKit.
- **Status:** adiado (pós-MVP). Provisionamento não iniciado.

## D7. O app segue 100% na Vercel

- **Decisão:** nada muda na hospedagem do app. Com o LiveKit Cloud no MVP, **toda a operação roda exclusivamente na Vercel** (sem VPS própria). A Vercel emite tokens, recebe webhooks, serve o backoffice e roda as rotas.
- **Por quê:** o dono confirmou que o app continua na Vercel e um servidor de mídia não roda em funções serverless da Vercel (sem suporte a portas UDP arbitrárias nem roteamento WebRTC contínuo). Usar o LiveKit Cloud resolve a camada de mídia sem exigir infraestrutura adicional no MVP.
- **Como:** nenhum processo de longa duração roda na Vercel. O encerramento por horário usa o Supabase Cron (D17).
- **Quando:** decidido em 2026-11-30 e reforçado em 2026-12-01. Vale para todas as fases.
- **Status:** decidido.

## Mídia e qualidade

## D8. Câmera com alvo de 720p

- **Decisão:** a meta é sempre 720p. Reduz só quando o upload de quem envia ou o download de quem recebe não aguenta.
- **Por quê:** requisito do dono. Os presets oficiais do SDK definem 720p como 1280×720, 1,7 Mbps, 30 fps. O dono aceita a imagem travar antes de cair a resolução.
- **Como:**
  - quem envia: a câmera publica 720p como camada principal, com camadas menores só de reserva (simulcast); Dynacast desliga camadas que ninguém assiste;
  - quem recebe: pede a qualidade alta nos tiles visíveis; o servidor só reduz se a conexão de quem assiste for lenta;
  - prioridade: `degradationPreference: maintain-resolution`, porque o padrão do SDK mantém o fps e corta a resolução.
- **Quando:** decidido em 2026-11-30. Entra na Fase 1; validado no spike.
- **Revisar se:** o spike mostrar que 720p constante não cabe nas conexões reais dos leads.
- **Status:** decidido.

## D9. Codec H264 como padrão; celular é requisito

- **Decisão:** H264 como padrão. O VP9 só é testado no desktop. Funcionar bem no celular é requisito.
- **Por quê:**
  - o dono disse que o celular é "super importante";
  - a doc do LiveKit recomenda H264 quando a CPU é limitada (codificador de hardware, menos bateria) e VP9 quando a prioridade é qualidade, ao custo de mais CPU;
  - no celular, 6 tiles em 720p dão ~10 Mbps de download, o que não cabe em 4G e gasta bateria.
- **Como:** desktop com até 6 tiles em 720p. Celular com 1 tile grande (orador) e uma faixa pequena para os demais.
- **Quando:** decidido em 2026-11-30. Entra na Fase 1; celular validado no spike.
- **Em aberto:** o dono aceitou o H264, mas não confirmou a regra de tiles no celular, que contraria um pouco o "720p sempre". Ver pergunta 8 em [01-feature.md](01-feature.md).
- **Status:** decidido para o codec. Regra de tiles aguarda confirmação.

## D10. Tela compartilhada em no mínimo 1080p, com áudio, só no desktop

- **Decisão:** compartilhar tela com áudio em 1080p ou mais, apenas no desktop. O celular só assiste.
- **Por quê:** requisito do dono. Quem *assiste* funciona em qualquer aparelho. Quem *compartilha* tem limite de plataforma: Chrome e Firefox no Android não suportam `getDisplayMedia`, e o iOS Safari só passou a suportar na versão 27 (setembro de 2026).
- **Como:**
  - vídeo: 1080p a 30 fps usa 5 Mbps; 1080p a 15 fps usa 2,5 Mbps; a resolução original chega a 7 Mbps. `contentHint: 'detail'` para texto e slides, `'motion'` para vídeo em movimento;
  - áudio: depende do navegador. No Chrome, escolher uma aba e marcar o áudio da aba. O áudio do sistema só no Chromium (`systemAudio: 'include'`) e pode gerar eco; o SDK expõe `restrictOwnAudio` para evitar;
  - permissões: `canPublishSources` do token inclui `screen_share` e `screen_share_audio`.
- **Quando:** decidido em 2026-11-30. Entra na Fase 1.
- **Revisar se:** o produto exigir compartilhar do celular (exigiria app nativo; o LiveKit tem SDK para isso).
- **Status:** decidido.

## D11. Sala vazia fecha em ~10 minutos

- **Decisão:** `empty_timeout` de cerca de 10 minutos.
- **Por quê:** evita sala aberta sem ninguém. O padrão do LiveKit é 300 segundos.
- **Quando:** decidido em 2026-11-30. Entra na Fase 1.
- **Status:** decidido.

## Acesso e moderação

## D12. Sala de até 15 pessoas, com aviso de sala lotada

- **Decisão:** limite de 15 participantes. Quem tenta entrar numa sala cheia vê o aviso de sala lotada.
- **Por quê:** limite de produto do dono, que acredita que a sala nunca chegará ao teto. O `max_participants` do LiveKit é definido na criação e não pode ser alterado depois; por padrão não há limite.
- **Como:**
  1. o Studio cria a sala explicitamente com `max_participants = 15`, antes de emitir o primeiro token;
  2. antes de cada token, a rota consulta `listParticipants`; com 15 presentes, responde "sala lotada" e a UI avisa na tela de entrada, sem tentar conectar;
  3. o limite do servidor é a rede de segurança para a corrida no último lugar.
- **Quando:** decidido em 2026-11-30. Entra na Fase 1.
- **Status:** decidido.

## D13. Silenciar e expulsar: organizador e co-organizadores

- **Decisão:** organizador e co-organizadores silenciam para todos e expulsam. O expulso pode voltar.
- **Por quê:**
  - requisito do dono;
  - a API de administração do LiveKit exige o segredo do servidor, que nunca vai ao navegador, então a validação do backend é o controle real e esconder o botão é só UX;
  - reativar o som de outra pessoa vem desligado por padrão no servidor (`enable_remote_unmute`); silenciar funciona sem isso;
  - no LiveKit self-hosted não há revogação de token (recurso disponível no LiveKit Cloud); caso o produto passe para self-hosted no futuro, quem foi removido pode entrar de novo (aceito pelo dono).
- **Como:**
  - a UI só mostra os botões a organizador e co-organizadores;
  - o backend revalida o papel a cada ação e chama `MutePublishedTrack` ou `RemoveParticipant` com uma credencial `roomAdmin` que nunca entra no token do participante;
  - toda ação de moderação é registrada para auditoria e aparece no histórico do backoffice.
- **Quando:** decidido em 2026-11-30. Entra na Fase 2.
- **Revisar se:** houver abuso de retorno de expulsos. O controle forte é uma sala de espera, fora do MVP.
- **Status:** decidido.

## D14. Co-organizador: apenas membros do time

- **Decisão:** só membros do time, autenticados no Studio, podem ser co-organizadores. Convidado anônimo nunca é, e não existe promoção.
- **Por quê:** convidados são anônimos (D1); promover um exigiria guardar identidade e papel de alguém sem conta.
- **Como:** ao emitir o token, a rota verifica se quem entra é membro autenticado do time dono da agenda e marca o papel no token e nos metadados. O organizador é o closer da agenda. Nem todo helper de `teamAccess` reconhece o master do time, então o helper usado precisa ser explícito e testado.
- **Quando:** decidido em 2026-11-30. Entra na Fase 2.
- **Status:** decidido.

## Duração e agenda

## D15. Duração vem da agenda, com extensão de até 45 minutos

- **Decisão:** a reunião dura o que a agenda diz. O organizador pode estender dentro da sala, em pedidos de 15 minutos, até +45 minutos no total.
- **Por quê:** o LiveKit não tem duração máxima de sala (os parâmetros de criação são `empty_timeout`, `departure_timeout`, `max_participants` e metadata), então o Studio aplica o limite. Isso também deixa o custo previsível: o teto mensal de banda vira a soma dos minutos da agenda × participantes.
- **Como:**
  - `endsAt = início da agenda + duração`, no banco e nos metadados da sala; a contagem regressiva vem do cliente;
  - aos 5 minutos do fim, popup a organizador e co-organizadores: "A sala será encerrada em 5 minutos. Estender por mais 15 minutos?";
  - a extensão passa pelo backend, que valida o papel, atualiza `endsAt` e avisa os clientes;
  - o popup é só aviso; o fim real vem do servidor (D17).
- **Quando:** decidido em 2026-11-30. Entra na Fase 2.
- **Status:** decidido.

## D16. A sala abre 15 minutos antes

- **Decisão:** a entrada é aceita a partir de `início − 15 min` e até `endsAt`.
- **Por quê:** evita sala aberta indefinidamente e dá tempo de preparação.
- **Como:** a rota de token recusa fora da janela e informa a hora de abertura.
- **Quando:** decidido em 2026-11-30. Entra na Fase 1.
- **Status:** decidido.

## D17. Encerramento pelo Supabase Cron, agendado na criação da sala

- **Decisão:** o encerramento por horário usa um job do Supabase Cron por sala, criado na criação da sala.
- **Por quê:** a Vercel não tem processo sempre ligado. Verificado na doc do Supabase:
  - agendar com o mesmo nome de job substitui o job, o que cobre a extensão;
  - a precisão do cron comum é de 1 minuto, suficiente com o aviso de 5 minutos;
  - chamar o Studio exige `pg_net`, que está em beta e não reenvia se a requisição falhar.
- **Como:**
  - um job por sala, com nome único; ele chama (`net.http_post`) uma rota do Studio que executa `deleteRoom` e se remove ao rodar;
  - extensão, remarcação e cancelamento reagendam ou removem o job da sala;
  - rede de segurança: um job de varredura a cada poucos minutos fecha salas vencidas que o job por sala tenha perdido;
  - limpeza: um job remove registros antigos de `cron.job_run_details`, que não se limpa sozinho e continua depois de `unschedule`;
  - credenciais no Vault do Supabase (a credencial descriptografada fica na fila do `pg_net` enquanto a requisição espera);
  - o agendador fica atrás de uma interface, para os testes não dependerem de `pg_cron`.
- **Quando:** decidido em 2026-11-30. Entra na Fase 2. Criar jobs no Supabase é alteração remota e exige autorização explícita; a migration só é aplicada pela pipeline depois do merge.
- **Observação:** a SPEC do Meet no vault tem a mesma decisão em aberto ("repositório de fila atrasada existente ou nova tabela de jobs"). Este mecanismo pode servir às duas.
- **Não verificado:** disponibilidade de `pg_cron` na imagem local do Postgres e o fuso do cron.
- **Status:** decidido.

## Notificações

## D18. Avisos in-app e no navegador (Web Push)

- **Decisão:** o organizador recebe aviso in-app e no navegador do início da reunião e da entrada de participantes.
- **Por quê:** requisito do dono. O app já tem a infraestrutura: tabela `Notification`, tipo `MEETING_REMINDER`, `dispatchWebPush`, assinatura e consentimento de Web Push.
- **Como:**
  - entrada de participante: o webhook `participant_joined` do LiveKit chega ao Studio, que cria a notificação e dispara o Web Push;
  - início da reunião e sala aberta (15 minutos antes): verificar se `MEETING_REMINDER` já cobre e estender;
  - tipos novos de notificação exigem migration do Prisma, aplicada só pela pipeline;
  - a lista de eventos de webhook do LiveKit deve ser confirmada na doc antes de codar.
- **Quando:** decidido em 2026-11-30. Entra na Fase 3.
- **Status:** decidido.

## Monitoramento

## D19. Monitoramento no MVP (Cloud + `getStats`) e `livekit-monitor` se migrar para self-hosted

- **Decisão:** no MVP com LiveKit Cloud, o backoffice lê do banco do Studio os fatos de negócio (webhooks do LiveKit Cloud e rotas do Studio) e as amostras `getStats` dos navegadores. O serviço `livekit-monitor` no Docker da VPS (lendo `:6789/metrics`) fica adiado para uma eventual migração self-hosted. Sem Prometheus e Grafana.
- **Por quê:**
  - o dono pediu uma página com salas em uso e agendadas, qualidade do vídeo, banda e métricas por data;
  - no LiveKit Cloud não há servidor próprio expondo `:6789/metrics`, e o painel do próprio Cloud já acompanha consumo de minutos e banda da cota Build;
  - a telemetria de qualidade por participante (resolução, fps, motivo de limitação) vem do `getStats` do WebRTC no navegador e continua sendo coletada pelo Studio;
  - caso o projeto migre para self-hosted na VPS, entra o `livekit-monitor` lendo `:6789/metrics` pela rede interna do Docker e enviando em lote por webhook assinado ao Studio (evitando Prometheus/Grafana consumindo CPU da mesma VPS).
- **Como:**
  - o monitor lê as métricas pela rede interna do Docker, agrega (por exemplo, por participante e por minuto) e envia em lote; com o Studio fora, mantém uma fila limitada em disco e reenvia com backoff;
  - as amostras dos navegadores usam um token curto por participante, emitido junto com o token do LiveKit, com limite de tamanho e de taxa;
  - fatos de negócio (salas, entradas, saídas, duração real, extensões, moderação, "sala lotada") vêm dos webhooks do LiveKit e das rotas do Studio, ligados à agenda e ao lead;
  - escritas em lote e consultas leves, por causa do limite de conexões do Postgres;
  - seções da página: Agora, Agendadas, Qualidade, Capacidade e custo, Histórico por data e Alertas;
  - alertas candidatos: banda acima de ~800 Mbps, p95 da latência de entrada acima de 500 ms, falha de ICE/TURN, fila de webhooks crescendo, servidor sem enviar sinal e CPU presa no teto.
- **Métricas pedidas** (nomes de um inventário de terceiros, versão 1.13.3, não oficial):

| Pedido | Métrica |
| --- | --- |
| Salas e pessoas agora | `livekit_room_total`, `livekit_participant_total`, tracks publicados e assinados |
| Banda real de mídia | `livekit_packet_bytes` por direção |
| Qualidade | `livekit_packet_loss_percent`, `livekit_jitter_us`, `livekit_rtt_ms`, `livekit_quality_score`, retransmissões em `livekit_packet_total` |
| Entrada | `livekit_participant_join_total` (funil) e `livekit_session_join_latency_ms` |
| Histórico | `livekit_room_duration_seconds` |
| Saúde do servidor | `livekit_node_packet_total{type="dropped"}`, `livekit_webhook_queue_length` |

- **Quando:** decidido em 2026-11-30. Entra na Fase 4.
- **Revisar se:** o volume de amostras pressionar a Vercel ou o banco.
- **Status:** decidido.

## Código e governança

## D20. Código no próprio repositório (adiado para eventual migração self-hosted)

- **Decisão:** `deploy/livekit/` (compose, `livekit.yaml`, Caddyfile) e `deploy/livekit-monitor/` (serviço TypeScript em Bun), no próprio `lead-flow-app`, só serão criados se houver migração do LiveKit Cloud para self-hosted.
- **Por quê:** decisão do dono. Há precedente: `deploy/openwa-gateway/` é um serviço Bun e TypeScript que roda na VPS, com Dockerfile, middleware de autenticação, webhook e testes. Também existem `deploy/hostinger/` (com Caddyfile) e `docker-compose.vps.yml`.
- **Como:** seguir o padrão do `openwa-gateway` caso a migração ocorra. Todo script operacional precisa ser testável.
- **Quando:** revisado em 2026-12-01. Adiado para a Fase 5 (condicional).
- **Não verificado:** como o `governance:check` e a stack de testes em container (`docker-compose.test.yml`) tratam o diretório novo caso seja criado.
- **Status:** adiado (pós-MVP).

## Restrições de governança para a implementação

- Fluxo de backend: Route, UseCase, [Service], Repository. Rotas só fazem HTTP; UseCases dependem de interfaces e não chamam Prisma.
- Identificadores e nomes de arquivo em inglês; só o texto da UI fica em PT-BR.
- Bun como gerenciador e executor. Código novo em TypeScript. `app/**` e `lib/**` rodam em Node e não usam o global `Bun.*`.
- Tela nova ou alterada segue o `screen-design-gate`: briefing aprovado antes do JSX, depois `impeccable`, `design:check` e verificação visual renderizada com o `browser-harness`.
- Migrations só são aplicadas depois do merge na `develop`, pela pipeline. Nenhuma migration, SQL ou configuração remota sem autorização explícita do dono.
- Validação local roda na stack de containers (`podman compose`). Serviço novo entra em `docker-compose.test.yml`.

## Alternativas descartadas

| Alternativa | Por que foi descartada |
| --- | --- |
| Daily, Whereby Embedded, Chime SDK | Não são self-hosted. Servem de comparação de preço. |
| 8x8 JaaS (Jitsi gerenciado) | Cobra por usuário ativo no mês e não é self-hosted. Com lead novo a cada reunião, o custo cresce com os usuários únicos. |
| Jitsi self-hosted (`lib-jitsi-meet`) | Permite UI própria, mas exige o servidor Jitsi completo, mais pesado de operar que o binário do LiveKit. Não foi testado. |
| mediasoup, Janus | Não foram avaliados a fundo. O mediasoup é só biblioteca de SFU e exigiria escrever a sinalização. |
| LiveKit self-hosted na VPS (início imediato) | Adiado para pós-MVP (revisado em 2026-12-01). No MVP, o foco é validar o produto no LiveKit Cloud Build (US$ 0/mês) sem custo operacional de VPS. |
| LiveKit Cloud (plano pago Ship) | Fica como etapa intermediária ou gatilho de comparação caso o free tier (Build) estoure; acima disso, reavaliar migração para Hostinger KVM 4. |
| AWS EC2 | Banda de saída de 8 a 15 vezes mais cara no cenário B. Fica como destino de migração (D6). |
| Lightsail | Plano de US$ 84/mês com 6 TB (3 TB em São Paulo), e a franquia soma entrada e saída. Mais caro que a Hostinger. |
| Prometheus e Grafana na VPS | Usam CPU do mesmo servidor e ficam fora do backoffice. |
| Sala de espera no MVP | O dono aceitou que o expulso possa voltar. Controle forte para depois. |
| Tiles fixos em 360p | Proposta minha, corrigida pelo dono: a meta é 720p. |
