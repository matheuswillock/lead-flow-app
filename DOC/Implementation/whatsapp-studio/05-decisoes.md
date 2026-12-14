# Decisões — WhatsApp Studio

## D1 — Provedor D-API com API não oficial

- **Decisão:** Adotar a D-API (`https://api.d-api.cloud`, pacote `d-api-sdk`) utilizando sessões **não oficiais** (`type: "unofficial"`) conectadas via QR Code.
- **Por quê:** Permite conexão rápida pelo próprio número do time sem burocracia de aprovação de WABA/templates da Meta, atendendo ao objetivo de liberar uma conversa simples em fase Beta.
- **Consequências:**
  - Toda comunicação com o provedor passa por uma camada isolada de adapter/provider no backend (`IDApiWhatsAppProvider` / `DApiWhatsAppProvider`), mantendo `DAPI_API_KEY` exclusivamente no servidor.
  - Histórico completo e chamadas VoIP ficam fora desta fase; foco em mensagens em tempo real e mídia básica.
- **Status:** Decidido (2026-12-09, alinhamento de produto).

## D2 — Add-on pago em Beta com limite de 1 número por time

- **Decisão:** Comercializar o WhatsApp Studio como add-on pago por time, limitado a **1 conexão ativa por time**, exibindo o rótulo **Beta** na navegação.
- **Por quê:** Alinha custo de infraestrutura por conexão da D-API à receita recorrente por time e controla a adoção inicial durante a fase Beta.
- **Consequências:**
  - O acesso às rotas e telas do WhatsApp Studio exige assinatura/add-on ativo no time (respeitando o mecanismo de feature flags e bypass Beta/assinatura do Corretor Studio).
  - O schema garante unicidade de conexão por time (`teamId @unique`).
- **Status:** Decidido (2026-12-09, alinhamento de produto).

## D3 — Remoção total da implementação legada de WhatsApp

- **Decisão:** Remover integralmente o código legado de WhatsApp (`OpenWaWhatsAppProvider`, UseCases, rotas de `teams/[teamId]/whatsapp`, `whatsapp/cron/*`, `backoffice/whatsapp`, `radar/sync/whatsapp`, telas de `app/[supabaseId]/whatsapp/**` e tabelas antigas do Prisma).
- **Por quê:** A implementação atual não funciona, possui alta complexidade acidental (outbox, auto-respostas, tags, sync pesado) e atrapalha a construção limpa da nova experiência.
- **Consequências:**
  - A Fase 0 remove os artefatos legados e limpa `prisma/schema.prisma` (preservando `bethania-verification`, que trata verificação de telefone de perfil, e revisando `SendWhatsAppMessageExecutor` se houver dependência).
- **Status:** Decidido (2026-12-09, alinhamento de produto).

## D4 — Papéis: Master conecta, time usa, Manager pode receber delegação

- **Decisão:** O **Master** do time conecta o WhatsApp via QR Code e, uma vez conectado, todos os membros do time visualizam e participam das conversas. O **Manager** pode receber delegação explícita do Master (`canManageTeamWhatsApp`) para ativar, desativar e configurar o WhatsApp do time.
- **Por quê:** Mantém governança sobre quem pode conectar/desconectar o número oficial do time, permitindo delegação operacional para gestores de confiança no mesmo padrão de `canCreateAccountUsers` e `canManageAccountTeams`.
- **Consequências:**
  - Novo campo booleano `canManageTeamWhatsApp` (default `false`) em `TeamMember`.
  - Membros comuns (corretores/closers) acessam o Inbox e conversam, mas não veem nem executam ações de conexão/desconexão/configuração.
- **Status:** Decidido (2026-12-09, alinhamento de produto).

## D5 — Conversa simples e vínculo explícito com Lead

- **Decisão:** Entregar apenas conversa simples (texto e mídia básica: imagem, áudio, vídeo, documento) com vínculo opcional a um Lead (`leadId`). Na interface, conversas com lead mostram a identificação do lead; conversas sem lead exibem o botão **"Atrelar lead"**.
- **Por quê:** Reduz atrito no atendimento diário do corretor e conecta o canal diretamente ao funil do CRM sem sobrecarregar a primeira versão com automações.
- **Consequências:**
  - Conversas podem ser iniciadas tanto pela página do **WhatsApp Studio** quanto diretamente pelo **card do lead** (`LeadDialog`).
  - Ao iniciar pelo card do lead, a conversa já nasce atrelada ao `leadId`.
- **Status:** Decidido (2026-12-09, alinhamento de produto).

## D6 — Nome da funcionalidade: WhatsApp Studio

- **Decisão:** Nomear a funcionalidade como **WhatsApp Studio** na barra lateral e nos títulos de tela, com badge `Beta`.
- **Por quê:** Reforça a identidade da suíte Corretor Studio e diferencia claramente a nova experiência da versão legada descartada.
- **Consequências:**
  - Item dedicado no menu lateral (`components/app-sidebar.tsx`) apontando para `/${supabaseId}/whatsapp`.
- **Status:** Decidido (2026-12-09, alinhamento de produto).

## D7 — Foto de perfil no card do lead e atribuição SDR/Closer com visibilidade estrita

- **Decisão:**
  1. Quando um lead é atrelado a uma conversa, a foto de perfil do WhatsApp do contato (`contactAvatarUrl`) passa a ser exibida no card do lead.
  2. Conversas possuem atribuição de **SDR** e **Closer** (Operators), com botão **Atribuir** ao lado da identificação/botão de Lead no cabeçalho do chat.
  3. **Operator** só enxerga e pesquisa conversas onde é o SDR/Closer atribuído (além de conversas sem dono para poder assumir para si). **Manager**, **Backoffice** e **Master** visualizam todas e podem atribuir a qualquer Operator.
- **Por quê:** Garante privacidade operacional entre operadores, agiliza a identificação visual do lead pela foto real do WhatsApp e organiza o atendimento entre pré-venda (SDR) e fechamento (Closer).
- **Consequências:**
  - `WhatsAppStudioConversation` armazena `contactAvatarUrl`, `sdrProfileId` e `closerProfileId`.
  - Queries de listagem e busca filtram estritamente pelo papel do usuário no time.
- **Status:** Decidido (2026-12-09, alinhamento de produto).
