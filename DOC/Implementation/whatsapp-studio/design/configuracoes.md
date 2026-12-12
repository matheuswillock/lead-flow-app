# Briefing de Design — Configurações do WhatsApp Studio (`/[supabaseId]/whatsapp/configuracoes`)

- **Superfície:** `app` (register `product` / modo `Operate` — tokens de `DESIGN.md`).

## 1. Objetivo e Usuário
- **Usuário:** Exclusivamente **Master** do time ou **Manager** com delegação `canManageTeamWhatsApp === true`.
- **Objetivo:** Conectar o número de WhatsApp único do time via **QR Code** (D-API), acompanhar o pareamento passo a passo, ativar/desativar o WhatsApp para o time e desconectar quando necessário.

## 2. Estados
- **Carregando:** `content-skeleton` no card de status da conexão.
- **Sem permissão:** redirecionamento ou estado de acesso restrito (`403` / aviso claro).
- **Desconectado / `logged_out`:** CTA `Conectar via QR Code` (`smooth-button`).
- **Conectando (`status === "connecting"`):** exibe `qrCodeImage`, guia `animated-stepper` (1. Abra o WhatsApp no celular → 2. Aparelhos conectados → 3. Escaneie o QR Code) e polling automático leve até conectar.
- **`qrcode_timeout`:** estado claro informando expiração/hibernação com botão `Gerar novo QR Code`.
- **Conectado (`status === "connected"`):** exibe número conectado (`button-copy`), nome de exibição, `morph-toggle` ("WhatsApp ativo para o time") e botão `Desconectar`.

## 3. Ações Principais
- Gerar / atualizar QR Code (`POST .../connection/connect`).
- Ativar / desativar uso pelo time (`PATCH .../connection/toggle`).
- Desconectar sessão (`POST .../connection/disconnect`).

## 4. Restrições
- Segredos de `webhookToken` e URLs internas nunca são expostos em UI para usuários não autorizados.
- Alvos de toque `>= 44px` em mobile (`360px/375px`), sem overflow horizontal e respeitando `prefers-reduced-motion`.

## 5. Perguntas Abertas
- Nenhuma (wireframe aprovado em `spec-frontend.md`).
