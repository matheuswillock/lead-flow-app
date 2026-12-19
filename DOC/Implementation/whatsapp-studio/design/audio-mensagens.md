# Briefing de Design — Áudio no WhatsApp Studio (gravar no composer e bolha de áudio)

- **Superfície:** `app` (register `product` / modo `Operate`). Tokens de `DESIGN.md`; RE UI primeiro.
- **Origem:** pedido do dono do produto (2026-12-18), com referências do `speech-input` (shadcn.io) para o botão e do "Voice Message Bubble" para a bolha. Sem reconhecimento de voz: só gravação.
- **Estado:** aprovado pelo dono do produto em 2026-12-18.

## 1. Objetivo e Usuário
- **Usuário:** corretores (Operators SDR/Closer), Managers e Master atendendo leads pelo WhatsApp entre ligações.
- **Objetivo:** responder por nota de voz sem sair do chat e ouvir os áudios do lead no próprio fio, sem baixar arquivo. Hoje o áudio aparece como cartão "Arquivo" com download.

## 2. Direção
- **Botão de gravar (composer):** botão redondo de ícone (microfone) ao lado do clipe, mesmo tamanho e peso visual do clipe. Um clique grava; outro para. Gravando, ele vira o estado destrutivo (vermelho) com um anel que pulsa, e ao lado aparecem o tempo (`0:07`, números tabulares) e "Descartar". É o mesmo idioma do `speech-input`, sem texto ditado.
- **Anexo pendente:** ao parar, o áudio vira o anexo pendente do composer, como as imagens e documentos de hoje. Uma bolha de áudio compacta acima do campo permite ouvir antes de enviar; "Descartar" remove; o botão de enviar de sempre envia como nota de voz.
- **Bolha de áudio (enviada e recebida):** play/pause redondo, ondas de 30 barras e tempo `0:07 / 0:15`. O preenchimento das barras acompanha a reprodução; clicar nas ondas pula para o ponto. Enviada usa o tint laranja das bolhas enviadas; recebida usa `card` com borda, como as bolhas de texto. Um áudio por vez: tocar outro pausa o anterior.
- **Ondas:** formato fixo por mensagem (derivado do id), para não tremer a cada render e sem baixar o áudio só para desenhar.

## 3. Estados
- **Botão:** ocioso; pedindo permissão (carregando, desabilitado); gravando (vermelho, anel, tempo, descartar); processando (carregando); indisponível (desconectado, enviando ou subindo mídia: desabilitado).
- **Erros:** permissão negada, sem microfone, microfone em uso ou sem HTTPS viram `toast` em pt-BR com a ação que resolve.
- **Limite:** 15 minutos; ao atingir, a gravação para sozinha e vira anexo pendente.
- **Bolha:** carregando duração (mostra `--:--`), tocando, pausada, fim (volta ao início), falha ao carregar ("Áudio indisponível", mesmo cartão de mídia indisponível de hoje).
- **Desligado no backoffice:** o microfone não aparece. Bolhas de áudio continuam.

## 4. Restrições e Anti-objetivos
- `prefers-reduced-motion`: sem anel pulsante (fica só o vermelho).
- Alvo de toque de 44 px em mobile; `aria-label` em play/pause, gravar, parar e descartar; tooltip no microfone; tempo com `aria-live="polite"`.
- Sem hex fixo; cores por token. Sem caixa dentro de caixa: a bolha de áudio é uma superfície só.
- Não muda o clipe, a regra de anexos, as bolhas de texto nem o envio de outros tipos.
- Fora de escopo: transcrição, velocidade de reprodução, seleção de microfone, bolha de vídeo.

## 5. Decisões em aberto
- Nenhuma de produto. Formato de gravação (Ogg/Opus no navegador) e fluxo (revisar antes de enviar) já decididos.
