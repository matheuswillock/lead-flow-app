# Briefing de Design — Configurações do WhatsApp Studio (`/[supabaseId]/whatsapp/configuracoes`)

- **Superfície:** `app` (register `product` / modo `Operate` — tokens de `DESIGN.md`).
- **Ajuste aprovado em 2026-12-12:** interface operacional sem card envolvente; seções separadas por espaço, com destaque apenas para o QR Code. Manter a identidade e as permissões existentes.

## 1. Objetivo e Usuário
- **Usuário:** Exclusivamente **Master** do time ou **Manager** com delegação `canManageTeamWhatsApp === true`.
- **Objetivo:** Conectar o número de WhatsApp único do time via **QR Code** (D-API), acompanhar o pareamento passo a passo, ativar/desativar o WhatsApp para o time e desconectar quando necessário.

## 2. Estados
- **Carregando:** `content-skeleton` na área de status da conexão.
- **Sem permissão:** redirecionamento ou estado de acesso restrito (`403` / aviso claro).
- **Desconectado / `logged_out`:** CTA `Conectar via QR Code` (`smooth-button`).
- **Conectando (`status === "connecting"`):** exibe `qrCodeImage`, guia `animated-stepper` (1. Abra o WhatsApp no celular → 2. Aparelhos conectados → 3. Escaneie o QR Code) e polling automático leve até conectar.
- **QR ainda indisponível ou falha temporária:** não mostrar código expirado; oferecer nova tentativa e toast em pt-BR, sem detalhes internos do provedor.
- **`qrcode_timeout`:** estado claro informando expiração/hibernação com botão `Gerar novo QR Code`.
- **Conectado (`status === "connected"`):** exibe número conectado (`button-copy`), nome de exibição, `morph-toggle` ("WhatsApp ativo para o time") e botão `Desconectar`.

## 3. Ações Principais
- Gerar / atualizar QR Code (`POST .../connection/connect`).
- Ativar / desativar uso pelo time (`PATCH .../connection/toggle`).
- Desconectar sessão (`POST .../connection/disconnect`).
- Navegar de volta para conversas pelo controle à esquerda; breadcrumb `WhatsApp Studio › Configurações`; ativação do time antes da identificação do número. Mostrar progresso no botão acionado.

## 4. Restrições
- Segredos de `webhookToken` e URLs internas nunca são expostos em UI para usuários não autorizados.
- Alvos de toque `>= 44px` em mobile (`360px/375px`), sem overflow horizontal e respeitando `prefers-reduced-motion`.

## 5. Perguntas Abertas
- Nenhuma (wireframe aprovado em `spec-frontend.md`).
