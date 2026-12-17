# Briefing de Design — Thread do chat do WhatsApp Studio (`chat-thread`)

- **Status:** aprovado pelo usuário em 2026-12-15. As perguntas da seção 12 ficaram sem resposta explícita: a implementação usa as recomendações marcadas como padrão, e as perguntas 5 (prazo de edição e exclusão) e 7 (paleta de etiquetas) precisam de resposta antes do código. Nenhum JSX foi escrito.
- **Decisões do usuário (2026-12-15), respostas às perguntas 5 e 7:** Editar aparece desabilitado depois de 15 min do envio, com a dica "Só é possível editar até 15 minutos após o envio"; Apagar fica sempre disponível e, se o WhatsApp recusar, mostra o erro. Etiquetas usam paleta fixa de cores aprovadas que passam 4.5:1 com o texto, no padrão dos estágios do DESIGN.md. As demais perguntas seguem as recomendações marcadas como padrão.
- **Adendo aprovado em 2026-12-17 (teste em produção do PR #1577):** (1) o tick de entrega e leitura fica no cabeçalho, na linha do nome e do horário; (2) itens do menu de contexto com `gap-2` e ícone de 16 px alinhado à primeira linha; (3) o modal "Atribuir conversa" sai: Responsável, SDR e Closer viram três comboboxes inline no cabeçalho (`c-combobox-20`), uma pessoa por papel, com X para remover; escolher o SDR preenche o Responsável só se ele estiver vazio; (4) SDR e Closer sincronizam com o lead (`assignedTo` e `closerId`) nos dois sentidos; o Responsável fica só na conversa; (5) criar lead a partir da conversa, por um botão "Criar novo lead" no diálogo de atrelar; (6) atrelar lead com combobox de autocomplete (`c-combobox-18`) e botões Atrelar e Cancelar.
- **Superfície:** `app` (register `product`, modo `Operate`). Densidade operacional controlada, tokens de `DESIGN.md` (`Poppins + Inter`, laranja como acento primário, `--stage-*` para estágios da pipeline).
- **Componente alvo:** `app/[supabaseId]/whatsapp/features/components/WhatsAppChatThread.tsx` e o prompt `components/smoothui/ai-prompt-input/index.tsx`.
- **Base de componentes (ReUI, consultada em 2026-12-15):** `message` (shadcn), padrões `c-message-3` e `c-message-5`; `badge` (ReUI) com padrão `c-badge-24` (avatar + nome + X) e `c-badge-25` (ícone/flag); `context-menu` (shadcn, dependência do `c-context-menu`). Os componentes ReUI não quotam props do `message` e do `context-menu`: a API deve ser lida do `ui/message.tsx` e do `ui/context-menu.tsx` gerados pelo `npx shadcn@latest add` antes de escrever props.
- **Premissas deste briefing:** o pedido do time já descreve o resultado com precisão. Assumi a leitura abaixo e marquei as dúvidas na seção 9. Nenhum valor visual foi inventado: onde o DESIGN.md decide, o briefing cita a seção.

## 1. Objetivo e usuário

- **Usuário:** Operators (SDR/Closer) e Managers do time comercial de planos de saúde, entre ligações e follow-ups, sob pressão de conversão.
- **Objetivo da thread:** ler e responder a conversa do número compartilhado do time em segundos, saber quem é o responsável e o lead atrelado sem sair da tela, e corrigir mensagens próprias (editar, apagar) ou copiar o conteúdo.
- **Critério de sucesso:** em uma leitura, o operador identifica o lead (status da pipeline), o dono (Responsável, SDR, Closer) e as etiquetas do atendimento; a ação de responder ou corrigir leva no máximo dois cliques ou um clique direito.

## 2. Estrutura da tela (de cima para baixo)

1. **Cabeçalho:** avatar do contato, nome, telefone com botão de copiar, badges de dono e etiquetas, ações de lead e atribuição.
2. **Área de mensagens:** bolhas em `c-message-3`, anexos em `c-message-5`, rolagem com ancoragem no fim.
3. **Barra de resposta:** aparece acima do prompt quando há mensagem respondida.
4. **Prompt:** `ai-prompt-input`, com anexo, contador e envio.

## 3. Bolhas de mensagem (`c-message-3`)

- **Cabeçalho da bolha:** nome do remetente e hora separados por ponto decorativo (`c-message-3`). Recebida: nome do contato. Enviada: nome de quem enviou, quando houver.
- **Rodapé da bolha:** "Editada" quando editada, horário e status de entrega (ícone de `WhatsAppStatusTick`, já existente). Pendente e falha não mostram tick.
- **Alinhamento:** enviadas à direita com tint de `--primary` (16%, já usado hoje); recebidas à esquerda com `bg-card` e borda `border-border/70`.
- **Avatar:** recebida mostra avatar circular de 28px (`components/ui/avatar`, sem borda nem `rounded-*` no próprio avatar, conforme DESIGN.md §5). Mensagens consecutivas do mesmo remetente seguem o padrão `c-message-6`: avatar só na última linha.
- **Bolha não empilha caixas:** o conteúdo fica dentro de uma única superfície de bolha. Sem card dentro de card (DESIGN.md §5).
- **Tipografia:** texto de corpo em `Inter` 14px (`text-sm`), cabeçalho em `text-xs`, rodapé em `text-[11px]`, com `tabular-nums` nas horas.

## 4. Anexos (`c-message-5`)

- **Imagem:** tile com o preview acima da legenda (texto opcional da mensagem), com botão de download nomeado (`Baixar <nome>`). Sem sobreposição de texto sobre a imagem.
- **Documento:** cartão de arquivo sob o texto, com ícone do tipo, nome e tamanho, e botão de download nomeado. Vídeo e áudio seguem o mesmo cartão de documento na v1 (decisão na seção 9).
- **Erro de download:** mensagem curta na própria bolha, com ação de tentar de novo.

## 5. Menu de contexto (clique direito)

- **Estilo:** WhatsApp Web, com `context-menu` (shadcn) envolvendo a bolha.
- **Itens para mensagem própria:** Dados da mensagem, Responder, Copiar, Editar, Apagar.
- **Itens para mensagem recebida:** Responder, Copiar. Sem Editar e sem Apagar.
- **Itens desabilitados sem add-on:** Editar e Apagar aparecem desabilitados com dica "Disponível com o add-on do WhatsApp" quando o add-on não estiver ativo, coerente com o commit `d9e58a2f3`. A exibição exata fica na seção 9.
- **Ações:**
  - Dados da mensagem: abre diálogo (seção 6).
  - Responder: define a mensagem respondida e foca o prompt.
  - Copiar: copia `message.content`; botão confirma com check por 2 s.
  - Editar: abre diálogo de edição.
  - Apagar: abre confirmação antes de executar.
- **Toque e teclado:** clique direito não existe no celular. Precisa de caminho alternativo (pressionar e segurar na bolha e um botão "Mais" visível no hover/foco). Ver seção 9.

## 6. Diálogos

- **Editar mensagem:** textarea com o conteúdo atual, contador de caracteres, Cancelar e Salvar. Salvar fica desabilitado sem mudança ou com texto vazio.
- **Apagar mensagem:** confirmação com o texto "Apagar esta mensagem para todos?" e botões Cancelar e Apagar (destrutivo). Não usa `window.confirm` (DESIGN.md §8).
- **Dados da mensagem:** lista somente leitura com enviado em, entregue em, lido em (quando houver), status atual e id externo. Sem ações de escrita.
- **Estados do diálogo:** salvando (botão com spinner, campos bloqueados), erro (mensagem inline, diálogo permanece aberto), sucesso (fecha e a bolha reflete "Editada").

## 7. Barra de resposta e prompt

- **Barra de resposta:** faixa acima do prompt com borda à esquerda na cor `--primary`, nome e trecho da mensagem respondida, botão X para cancelar. Some ao enviar ou ao cancelar.
- **Prompt (`ai-prompt-input`):**
  - Anel de foco arredondado (`rounded-2xl`), foco visível com `--ring` (DESIGN.md §8).
  - Fundo: hoje o componente usa `bg-background`. O pedido é `bg-card`. Ver seção 9, que trata a divergência do DESIGN.md §6 (superfícies).
  - Sem moldura que pareça fora da thread: a borda usa `border-border`, sem sombra forte.
  - Anexo pendente aparece como chip acima do texto, com X para remover.
  - Estado desconectado: prompt desabilitado com a mensagem já existente em âmbar.

## 8. Cabeçalho: badges de dono e etiquetas

- **Badges de dono (`c-badge-24`):** três chips em outline, cada um com avatar pequeno (14px), primeiro nome e X para remover, nessa ordem: Responsável, SDR, Closer. Função sem dono mostra "Sem atribuição" em texto muted, sem avatar. Clique no chip abre a atribuição daquela função.
- **Badges de etiqueta (`c-badge-25` com Tag):** ícone `Tag` + nome da etiqueta, fundo com `color-mix` da cor da etiqueta (16%) e borda (45%), texto derivado para contraste (padrão do `.lead-status-badge`, DESIGN.md §5). Clique abre popover para adicionar ou remover etiquetas.
- **Ordem no cabeçalho:** nome e status do lead, depois dono (Responsável, SDR, Closer), depois etiquetas. Quebra de linha no mobile.
- **Proibido:** usar variantes semânticas (`success`, `warning`) para etiqueta de usuário. Cor de etiqueta é dado do usuário, não status de sistema.

## 9. Estados

- **Carregando mensagens:** três skeletons de bolha alternando esquerda/direita (já existe).
- **Sem conversa selecionada:** estado vazio desktop com "Nova conversa" (já existe).
- **Sem mensagens:** estado vazio com instrução no prompt (já existe).
- **Enviando:** bolha pendente com relógio, sem tick, texto em opacidade reduzida.
- **Falha no envio:** bolha com ícone de erro e ação "Reenviar"; cor de erro vem de `--semantic-danger` com `-surface`.
- **Enviando anexo:** linha "Enviando arquivo para o chat..." com spinner (já existe).
- **Desconectado ou desativado:** aviso âmbar e prompt bloqueado (já existe).
- **Sem add-on:** edição e exclusão desabilitadas no menu e nos diálogos com dica do add-on.
- **Erro ao carregar:** faixa de erro acima da lista com "Tentar de novo".
- **Verificação obrigatória:** vazio, carregando e erro, em 375 px e 1440 px, sem rolagem horizontal, foco visível em todos os controles.

## 10. Ações

- Responder, copiar, editar, apagar, ver dados (bolha e menu).
- Anexar arquivo por botão e arrastar (já existe).
- Abrir lead, trocar lead, atrelar lead, atribuir (cabeçalho, já existe).
- Remover badge de dono ou etiqueta (X no chip).
- Abrir popover de etiqueta (chip de etiqueta).

## 11. Restrições

- **DESIGN.md:** avatares circulares sem borda; sem card dentro de card; sem variante semântica para etiqueta de usuário; `--stage-*` só para estágios da pipeline; `--primary` não muda; foco com `--ring`.
- **Acessibilidade:** contraste 4.5:1 no texto de bolha e de etiqueta nos dois temas; foco visível; alvo de toque de 44 px (`min-h-11` já usado).
- **Movimento:** respeitar `prefers-reduced-motion`; sem animação em loop na thread.
- **Idioma:** texto de interface em PT-BR; nomes de arquivo e identificadores em inglês.
- **Escopo fora:** a lista de conversas e o filtro são outro briefing (`conversation-list`).
- **Componentes:** `message` e `context-menu` entram por `npx shadcn@latest add`, sem reescrever o que o ReUI já entrega. `badge` usa `@/components/ui/badge` deste repo, que é o shadcn; o ReUI `Badge` de `@/components/reui/badge` tem `size` e `radius` e só entra se o usuário decidir (seção 12).

## 12. Perguntas abertas (precisam de decisão do usuário)

1. **Substituir `AIMessage` (smoothui) pelo `message` do shadcn/ReUI** na thread? O padrão `c-message-3` pede o `message`. A alternativa é manter o `AIMessage` e só replicar o layout. Recomendo o `message`, pela regra "ReUI em tudo".
2. **Fundo do prompt:** `bg-card` (pedido) ou `bg-background` (hoje, e o DESIGN.md §6 usa `--surface-*` para profundidade)? Recomendo `bg-card`, porque o anel de foco e a borda já separam o prompt da thread.
3. **Clique direito no celular:** pressionar e segurar na bolha abre o mesmo menu, e um botão "Mais" aparece no hover e no foco? Confirme.
4. **Editar e apagar sem add-on:** mostrar os itens desabilitados com dica (recomendo) ou esconder?
5. **Prazo de edição e de exclusão:** há janela de tempo no backend ou no WhatsApp? Se houver, o menu precisa mostrar o item como indisponível depois dela. Preciso do valor.
6. **Anexos de vídeo e áudio:** cartão de documento na v1, ou player de mídia? Recomendo cartão na v1.
7. **Cor de etiqueta com contraste:** a cor escolhida pelo usuário pode falhar 4.5:1 (o DESIGN.md já corrige isso para os estágios). Derivar o texto da cor (como `--stage-foreground-mix`) ou restringir a paleta de etiquetas a cores aprovadas?
8. **Badges de dono:** as três funções ficam sempre visíveis no cabeçalho, ou colapsam em "+2" no mobile?
9. **Divergência de `PRODUCT.md`:** o arquivo ainda tem a seção `## Register` e não tem o esquema atual. Não altera este briefing, mas vale rodar `init` depois (ver relatório).

## 13. Verificação prevista (depois da implementação)

- Sequência do gate: `impeccable harden`, `clarify`, `adapt`, `typeset`, `colorize`, `polish`, uma por vez, com `--target chat-thread`.
- `bun run design:check` precisa passar.
- Renderização em 375 px e 1440 px nos estados vazio, carregando e erro. Console limpo e foco visível.
