# Briefing de Design — Ajustes visuais v2 do WhatsApp Studio (inbox, configurações e estados vazios)

- **Superfície:** `app` (register `product` / modo `Operate`). Tokens de `DESIGN.md`: laranja `#ff6900` como acento primário, rosa da marca `--brand-pink` (`#cd6cdd` no tema claro) como acento secundário, `Poppins + Inter`.
- **Origem:** revisão visual do dono do produto sobre os prints do PR #1525 (2026-12-10). Este briefing substitui, nos pontos abaixo, o desenho aprovado em `inbox.md` e `configuracoes.md`.
- **Estado:** aprovado pelo dono do produto em 2026-12-10 (respostas às perguntas abertas abaixo). Fase A implementada; Fase B em sessão própria.

## 1. Objetivo e Usuário
- **Usuário:** corretores (Operators SDR/Closer), Managers e Master do time, atendendo pelo WhatsApp sob pressão comercial.
- **Objetivo:** tirar o peso visual de caixas e bordas, tornar as mensagens legíveis sobre o fundo do chat, trocar rótulos escritos por ícones com tooltip e dar um estado vazio com ação clara.

## 2. Ajustes (um por pedido do dono do produto)

| # | Pedido | Decisão de design |
| --- | --- | --- |
| 1 | Dois ícones de anexo na barra de mensagem | Manter **um só** controle de anexo: botão de ícone (clipe) com tooltip "Anexar mídia". Remove o botão "Anexar mídia" com texto. |
| 2 | Botão "Configurar" | Botão só com ícone (engrenagem), `min-h-11 min-w-11`, `aria-label="Configurações do WhatsApp Studio"` e tooltip. |
| 3 | Tag "Desconectado" e número escritos | Tag só com ícone: **wifi verde** quando conectado, **wifi desligado** (tom de erro/muted) quando não. O texto ("Conectado · +55 11 99999-0000", "Desconectado") vai no **tooltip** (`components/ui/tooltip`, Radix). `aria-label` obrigatório, porque o ícone sozinho não é acessível. |
| 4 | Bolha do lead quase invisível | Mensagem recebida: bolha **branca sólida** (`--card`) com borda suave e sombra leve, texto `--foreground`. Mensagem enviada: **laranja translúcido** (tint de `#ff6900` sobre branco) com texto escuro, para manter contraste AA no texto pequeno. Pesquisa de contraste feita sobre o novo fundo antes de fixar os valores. |
| 4b | Fundo do chat (imagem enviada em preto e branco) | Regerar o desenho de doodles (arquivo `5.webp`) em **branco e laranja** da marca: fundo off-white, traços em laranja de baixa opacidade, opcionalmente alguns em rosa da marca. Gerado de forma determinística (máscara de luminância do original + tinta da marca), sem IA generativa. Versão clara e versão escura (traços laranja a ~8% sobre `--background` escuro). Salvo em `public/` como `webp` otimizado. Padrão repete sem emenda visível. |
| 5 | Excesso de "blocks" | Retirar caixas aninhadas com borda e fundo próprios nas telas do WhatsApp Studio: lista de conversas sem cartões separados (itens separados por espaço e linha fina), cabeçalho da conversa e composer **sem moldura** própria (apoiam-se no fundo), modais com menos divisões internas. Mantém a hierarquia por tipografia, espaço e um único nível de superfície. |
| 6 | Botão de copiar "grotesco" | Usar `components/smoothui/button-copy` (SmoothUI `button-copy`) com ícone de 16 px em tamanho de botão `icon-sm` (não mais o círculo grande). Migrar **todos** os botões de copiar do app para esse componente (ver Fase B). |
| 7 | QR Code | Moldura do QR com brilho **neon laranja + rosa da marca** (gradiente cônico girando devagar, `prefers-reduced-motion` desliga a animação). Os módulos do QR continuam **pretos sobre branco**, sem cor, para a leitura pelo celular ser confiável. |
| 8 | Estado vazio | Usar o primitivo **`Empty`** (`components/ui/empty.tsx`, SmoothUI/shadcn) no WhatsApp Studio: sem conversas (CTA **Nova conversa**) e nenhuma conversa selecionada (texto e CTA). E no **CRM/pipeline e no Kanban (board)** quando o time não tem nenhum lead (CTA **Novo lead**). |

## 3. Estados
- **Carregando:** `content-skeleton` como hoje; sem caixa extra.
- **Vazio:** `Empty` com ícone, título curto, descrição de uma linha e ação principal. Em mobile, ocupa a largura útil, sem rolagem horizontal.
- **Erro:** `toast` como hoje.
- **Conectado / desconectado / conectando / `qrcode_timeout`:** a tag de ícone muda de ícone e cor; o tooltip traz o texto. O QR com neon aparece só em "conectando".
- **Tema escuro:** fundo do chat, bolhas e neon revisados para o tema escuro com tokens, sem cor fixa.

## 4. Ações Principais
Inalteradas: buscar, nova conversa, atrelar/trocar lead, atribuir, abrir lead, enviar mensagem, anexar, configurar, conectar via QR. Muda só a apresentação (itens 1 a 8).

## 5. Restrições e Anti-objetivos
- Tokens de `DESIGN.md`/`globals.css`; nenhuma cor hexadecimal fixa em componente (o laranja e o rosa saem de variáveis).
- Controles com `min-h-11` (toque 44 px), foco visível, `aria-label` em todo botão só de ícone, sem rolagem horizontal em 375 px.
- Respeitar `prefers-reduced-motion` (neon do QR, `button-copy`).
- Não alterar comportamento, rotas, contratos de API nem a regra de visibilidade do Operator.
- Fora de escopo agora: redesenho do restante do app além do que está nas Fases A e B.

## 6. Plano em fases
- **Fase A (WhatsApp Studio, esta tela):** itens 1 a 5, 6 (só no chat e nas configurações), 7 e 8 (WhatsApp).
- **Fase B (todo o app):** (i) trocar **todos** os botões de copiar por `button-copy` (hoje ~40 arquivos usam clipboard ou ícone `Copy`); (ii) `Empty` no CRM/pipeline e no Kanban sem leads. Mudança mecânica e ampla, em sessão própria, uma área por commit.

## 7. Decisões (respostas às perguntas abertas)
1. **"Blocks":** vale para o **app todo**. Registrado em `DESIGN.md` (seção 5, anti-padrões). A limpeza das demais telas entra na Fase B.
2. **Bolha enviada:** laranja translúcido com texto escuro (`color-mix` de `--primary` 16% sobre `--card`, borda `primary/25`). Recebida: `--card` sólido com borda suave.
3. **Estado vazio do CRM/Kanban:** só quando o time tem zero leads (tela inteira, CTA **Novo lead**); a dica "Solte aqui" por coluna permanece. Fase B.
4. **Tooltip:** `components/ui/tooltip` (Radix) já existente.
5. **Fases:** A agora (WhatsApp Studio); B (copy button em todo o app, `Empty` no CRM/Kanban, limpeza de blocks) em sessão própria.

## 8. Implementação da Fase A
- Fundo do chat: `public/whatsapp-studio/chat-pattern.webp` (doodles em laranja `#ff6900`, rosa `#cd6cdd` só no miolo do ladrilho para a emenda não aparecer), aplicado por `.whatsapp-chat-pattern` em `globals.css` (opacidade 10% claro, 7% escuro).
- Neon do QR: `.whatsapp-qr-neon` (gradiente cônico laranja e rosa, desligado com `prefers-reduced-motion`); módulos do QR continuam pretos sobre branco.
- Ícones com tooltip: `ConnectionStatusIcon` (wifi verde / wifi desligado), engrenagem de configurações e clipe de anexo (`AIPromptInput` ganhou `attachLabel` e tooltip).
- `ButtonCopy` ganhou `size="compact"` (fantasma discreto; 44 px em ponteiro de toque).
- `Empty` no inbox: nenhuma conversa selecionada (CTA **Nova conversa**), lista vazia e thread sem mensagens.
