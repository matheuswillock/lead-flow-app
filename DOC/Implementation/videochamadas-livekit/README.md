# Videochamadas com LiveKit: índice e estado

Feature: sala de vídeo própria do Studio, usando **LiveKit Cloud (plano gratuito Build)** no MVP para validar o produto 100% na Vercel, com migração futura para self-hosted (VPS Hostinger) apenas se o volume e o custo justificarem.
Data de referência: 2026-12-01 (revisão da decisão inicial de 2026-11-30). Fase de planejamento: nada foi implementado, e não há código, migration nem job de cron. Fases de entrega propostas em [01-feature.md](01-feature.md).

## Documentos

| Documento | Escopo | Estado |
| --- | --- | --- |
| [01-feature.md](01-feature.md) | Por que a feature existe, fases propostas, fora de escopo, riscos, números e perguntas em aberto | Novo em 2026-11-30 |
| [04-progresso.md](04-progresso.md) | Estado da entrega, auditoria, registro e gates | Novo em 2026-11-30 |
| [05-decisoes.md](05-decisoes.md) | Decisões D1 a D20, com porquê, como e quando, e alternativas descartadas | Novo em 2026-11-30 |

Não existem ainda `spec-backend.md`, `spec-frontend.md`, `02-frontend.md`, `03-backend.md` nem `design/`. Nascem na etapa de especificação técnica do MVP (sem bloqueio de VPS). Toda tela exige briefing aprovado pelo `screen-design-gate` antes do JSX.

## Estado das SPECs

| Tela ou capacidade | Backend | Frontend | Integração funcional |
| --- | --- | --- | --- |
| Sala de vídeo (token, limite de 15, janela de entrada) | Não iniciado | Não iniciado | Não iniciado |
| Moderação (silenciar e expulsar) e co-organizador | Não iniciado | Não iniciado | Não iniciado |
| Duração pela agenda, extensão e encerramento (Supabase Cron) | Não iniciado | Não iniciado | Não iniciado |
| Avisos in-app e Web Push | Não iniciado | Não iniciado | Não iniciado |
| Telemetria de qualidade no Studio (webhooks do Cloud + `getStats`) | Não iniciado | Não iniciado | Não iniciado |
| Servidor LiveKit self-hosted na VPS + `livekit-monitor` | Adiado (pós-MVP) | Não se aplica | Adiado (pós-MVP) |

## Fontes externas

A SPEC rascunho original está no vault do Obsidian, em `Specs/Videochamadas — Sala própria com LiveKit/`. Este diretório é a cópia rastreável no repositório.
