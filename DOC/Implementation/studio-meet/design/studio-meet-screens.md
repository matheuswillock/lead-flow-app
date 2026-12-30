# Design Brief — Studio Meet (MVP Fases 1 e 2)

## Superfícies
1. **Backoffice (`/backoffice/studio-meet`)** — Superfície: `backoffice`. Densidade operacional com cards de configuração LiveKit (URL `wss://`, API Key, API Secret mascarado) + painel de monitoramento (salas ao vivo, agendadas, encerradas, minutos dos últimos 30 dias, perda média de pacotes, RTT médio e amostras recentes de telemetria).
2. **Workspace (`/ [supabaseId]/studio-meet`)** — Superfície: `app`. Lista de salas Studio Meet do time, criação rápida de sala com link copiável (`/studio-meet/[code]`), filtro por status e entrada direta na videoconferência embutida (`StudioMeetRoomStage`).
3. **Sala Pública (`/studio-meet/[code]`)** — Superfície: `public-room`. Pré-sala limpa e confiável com título da reunião, organizador, janela de entrada (15 min antes até `endsAt`), campo de nome para convidado e entrada direta na sala sem conta.

## Palco da Videoconferência (`StudioMeetRoomStage`)
- Layout de palco escuro consistente com `DESIGN.md` (`--surface-*`, `--primary` laranja para destaque de fala ativa/CTA principal, `--destructive` para encerrar/sair).
- Grade responsiva de vídeos (`@livekit/components-react` `GridLayout` + `ParticipantTile`), foco em compartilhamento de tela (1080p apenas desktop), barra inferior com controles acessíveis (microfone, câmera 720p H264, compartilhar tela no desktop, chat efêmero lateral, lista de participantes com moderação para organizador/co-organizador, sair/encerrar).
- Alerta de prorrogação 5 minutos antes de `endsAt` exibindo o contexto da próxima reunião agendada e botão `+15 min` (até `+45 min`).
- Telemetria WebRTC enviada periodicamente (`resolutionHeight`, `fps`, `bitrateKbps`, `packetLossPercent`, `rttMs`, `qualityLimitationReason`).

## Estados Obrigatórios
- Carregando, vazio (sem salas ou sem telemetria), erro (LiveKit não configurado / fora da janela de 15 min / sala encerrada / lotada) e ativo.
- Responsivo em 375 px e 1440 px sem rolagem horizontal, texto 100% em pt-BR, uso exclusivo de `@/components/reui/*`.
