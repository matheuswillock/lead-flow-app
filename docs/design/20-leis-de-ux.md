# 20 leis de UX: guia de revisão do Corretor Studio

Documento de apoio para revisarmos a UX do app (`/<supabaseId>/…`). Para cada lei: o que diz, como aplicar, o que já dá para observar no código do Corretor Studio e uma pergunta para usar na revisão de tela.

## Antes de usar

- **Contexto do produto.** CRM para corretores de planos de saúde (managers, SDRs e closers) que trabalham sob pressão de conversão. O princípio guia do `PRODUCT.md` é "velocidade até a próxima ação": ligar, agendar, cotar, fechar. As leis abaixo são lidas por esse filtro.
- **Convive com o design system.** Este guia não substitui `DESIGN.md` nem `PRODUCT.md`. Onde uma lei sugere algo que contraria um token ou decisão documentada, vale a decisão do `DESIGN.md`, e a divergência vira item de discussão.
- **"Observado no código" é leitura de código, não de tela.** Os itens foram levantados lendo os componentes, sem abrir o app renderizado. Tratar como hipótese até conferir na tela, no mobile (360 px) e no desktop. O que for confirmado segue o gate de design do projeto (`screen-design-gate`).
- **Leis não são regras.** São heurísticas de percepção e comportamento. Quando duas se contradizem, decide o teste com usuário (veja "Quando as leis brigam").
- **A numeração segue o vídeo de origem** (@_produteco, "20 leis de UX em menos de 30 segundos"), para ficar fácil cruzar com ele.

## Mapa rápido

| # | Lei | Em uma frase | Onde olhar primeiro |
|---|-----|--------------|---------------------|
| 1 | Fitts | Alvo grande e perto é mais fácil de acertar | Botões `sm`, ícones de ação, mobile |
| 2 | Hick | Mais opções, decisão mais lenta | Sidebar, filtros do CRM, ações por lead |
| 3 | Jakob | O usuário espera o que já conhece | Switch Pipeline/Kanban, inbox do WhatsApp |
| 4 | Miller | Memória curta comporta poucos itens | Tabela do pipeline (14 colunas), formulário de lead |
| 5 | Tesler | A complexidade não some, só muda de lado | Simulador de planos, importação de leads |
| 6 | Postel | Aceite liberal, envie conservador | Telefone, e-mail, valores nos formulários |
| 7 | Weber | Percebemos mudança em proporção | Cards do dashboard, badges de estágio |
| 8 | Doherty | Respostas abaixo de ~400 ms mantêm o ritmo | `loading.tsx`, skeletons, salvar, drag no Kanban |
| 9 | Von Restorff | O que é diferente é lembrado | CTA laranja, badge de não lidas, alertas |
| 10 | Estética-usabilidade | Bonito parece mais fácil | Acabamento, acentos, consistência |
| 11 | Pico-fim | Julgamos pelo melhor momento e pelo final | "Enviar ao cliente", confirmação de pagamento |
| 12 | Posição serial | Lembramos do primeiro e do último item | Ordem da sidebar e dos grupos |
| 13 | Gradiente de meta | Quanto mais perto do fim, mais esforço | Wizard do simulador, onboarding, checkout |
| 14 | Pareto | 20% das funções geram 80% do uso | Home do app, colunas e filtros padrão |
| 15 | Navalha de Occam | A solução mais simples que resolve | Dashboard, formulário de lead |
| 16 | Proximidade | Perto = relacionado | Campos de formulário, cards de lead |
| 17 | Semelhança | Parecido = mesma função | Hues de estágio, rótulos repetidos |
| 18 | Região comum | Mesmo contorno = mesmo grupo | Cards, sheets, painéis do simulador |
| 19 | Continuidade | O olho segue linhas e alinhamentos | Timeline do lead, stepper, tabela |
| 20 | Fechamento | A mente completa o que falta | Skeletons, itens cortados, ícones |

---

## 1. Lei de Fitts

**O que diz.** O tempo para atingir um alvo depende da distância até ele e do tamanho dele. Alvo pequeno e longe custa mais tempo e mais erros.

**Como aplicar**
- Ações principais grandes e perto de onde o cursor ou o polegar já está.
- Área de toque de 44×44 px (Apple) ou 48×48 dp (Material). O mínimo do WCAG 2.2 é 24×24 px (critério 2.5.8, AA).
- Espaço entre alvos vizinhos, principalmente entre ações opostas (salvar e excluir).
- No mobile, ações frequentes na metade de baixo da tela.

**Observado no código**
- O `DESIGN.md` fixa 44×44 px como alvo mínimo de toque, e o projeto aplica isso por convenção com `max-lg:h-11` / `max-lg:size-11` (select, calendar, date-time-picker, sidebar e o Switch do CRM já seguem).
- `components/ui/button.tsx` ficou de fora da convenção: `default` era `h-9` (36 px), `lg` `h-10` e `icon` `size-9`, sem ajuste no mobile. Ações só de ícone, como "Abrir no WhatsApp" na linha do pipeline, herdavam isso. `sm` (`h-8`, 32 px) é a variante compacta e continua assim.
- Essa lacuna foi corrigida na branch `bugfix/ux-acentos-loading-crm-botoes-estagios-sidebar` (`default`, `lg` e `icon` passam a 44 px abaixo de `lg`). Botões que sobrescrevem a altura por `className` também crescem no mobile e precisam de conferência visual.

**Revisar**
- No mobile, o alvo real dos botões de ícone na linha do lead e na barra de filtros.
- Se ações destrutivas (excluir, transferir) ficam longe das ações de uso comum.

**Pergunta de revisão.** O alvo mais usado desta tela é fácil de acertar com o polegar, em pé, com uma mão?

## 2. Lei de Hick

**O que diz.** O tempo de decisão cresce com o número e a complexidade das opções (de forma logarítmica, não linear).

**Como aplicar**
- Uma ação primária por tela e as demais como secundárias.
- Esconder o que é raro (menu "mais ações", filtros avançados recolhidos).
- Dividir tarefas longas em etapas (divulgação progressiva).
- Defaults inteligentes e sugestão da próxima ação.

**Observado no código**
- `components/app-sidebar.tsx` agrupa a navegação em blocos recolhíveis (principal, E-mail, WhatsApp, Time/backoffice, Integrações), e o conteúdo muda por papel (`managerOnly`, `sdrCloserOrManager`). Isso já reduz a escolha para operadores.
- O grupo principal chega a 11 itens para um manager (Dashboard, CRM, Transferências, Calendário, Performance, Simulador, Carteira, Comissões, Automações, Radar, Formulários).
- O Simulador usa divulgação progressiva: wizard de 2 passos e `PlanSheet` para o detalhe do plano.
- `CrmFiltersBar.tsx` (380 linhas) concentra os filtros do CRM.

**Revisar**
- O manager vê muitas opções de primeiro nível. Quais são de uso diário e quais poderiam descer para "Gestão"?
- Na linha do lead, quantas ações aparecem de uma vez?

**Pergunta de revisão.** Quantas decisões o usuário toma para concluir a tarefa principal desta tela, e dá para cortar alguma?

## 3. Lei de Jakob

**O que diz.** Os usuários passam a maior parte do tempo em outros produtos e esperam que o seu funcione como eles.

**Como aplicar**
- Usar convenções: lupa é busca, engrenagem é configuração, logo leva à home.
- Aproveitar padrões de apps que o corretor já usa (WhatsApp, Google Agenda, planilha).
- Inovar só onde há ganho claro. No resto, manter o conhecido.

**Observado no código**
- O inbox do WhatsApp segue o modelo conhecido: lista de conversas, painel de mensagens, composer, gravação de áudio.
- O app tem calendário (`calendar-studio.tsx`) e agenda de reuniões. Conferir se visões e navegação seguem o que o corretor já conhece de agendas.
- A alternância Pipeline/Kanban usa um `Switch` entre dois rótulos. Um switch costuma significar ligar e desligar uma configuração, e não trocar de visão. Segmented control ou tabs são o padrão mais comum para isso. O `DESIGN.md` define o Switch de forma deliberada, então isto é ponto de teste, não erro.

**Revisar**
- Os usuários entendem o switch como troca de visão?
- Há ícones sem rótulo que não seguem convenção?

**Pergunta de revisão.** Este componente se comporta como o usuário espera, ou ele precisa aprender uma regra nova?

## 4. Lei de Miller

**O que diz.** A memória de trabalho é limitada. O número clássico é 7±2 itens, e estudos mais recentes apontam cerca de 4 blocos.

**Como aplicar**
- Agrupar informação em blocos: `(11) 91234-5678`, e não `11912345678`.
- Não obrigar o usuário a lembrar algo de uma tela para a outra.
- Reduzir dados por tela e priorizar os de decisão.
- Reconhecer é mais barato que lembrar: mostrar o contexto.

**Observado no código**
- A tabela do pipeline (`PipelineColumns.tsx`) define 14 colunas de dados: nome, código, e-mail, telefone, contatos, plano atual, valor atual, status, ticket, responsável, closer, reunião, criado em e atualizado em, mais a coluna de arraste.
- `components/forms/leadForm.tsx` tem 1.280 linhas e campos condicionais (indicação, closer, ticket, vencimento do contrato, plano vendido).
- No simulador, o passo 2 mantém o contexto (nome da cotação editável, vidas e filtros no painel lateral), o que ajuda a não decorar nada.

**Revisar**
- Quais colunas aparecem por padrão e o usuário consegue ocultar as demais?
- O lead form mostra campos só quando o estágio os exige?

**Pergunta de revisão.** O usuário precisa guardar alguma informação na cabeça para completar esta etapa?

## 5. Lei de Tesler (conservação da complexidade)

**O que diz.** Todo sistema tem uma complexidade que não dá para eliminar. Ou o produto absorve, ou o usuário absorve.

**Como aplicar**
- Decidir de propósito quem carrega a complexidade, e preferir que seja o sistema.
- Autopreencher, inferir, sugerir e importar em vez de pedir.
- Manter um modo avançado para quem precisa, sem forçar quem não precisa.

**Observado no código**
- O simulador calcula o preço por operadora e faixa (`priceFor`), com base nas vidas informadas. O corretor não lida com tabelas de preço.
- `SendDialog` gera o link da cotação (snapshot imutável), copia com um clique, vincula a um lead de forma opcional e abre no WhatsApp com a mensagem pronta.
- O app tem importação de leads (`components/import`) e captação por formulário, pixel e webhooks.

**Revisar**
- Onde o usuário ainda digita algo que o sistema já sabe (por exemplo, dados do lead ao criar uma cotação)?
- Ao simplificar uma tela, para onde foi a complexidade: suporte, backoffice, outro passo?

**Pergunta de revisão.** Que trabalho estamos deixando para o usuário que o sistema poderia fazer?

## 6. Lei de Postel (princípio da robustez)

**O que diz.** Seja conservador no que você envia e liberal no que você aceita.

**Como aplicar**
- Aceitar formatos variados e normalizar no servidor: telefone com ou sem DDD, parênteses ou traços; valores com vírgula ou ponto.
- Mensagens de erro que dizem o que fazer ("Falta o DDD"), e não só o que está errado.
- Na saída, um formato único de data, moeda e telefone.
- Validação de segurança continua obrigatória no servidor.

**Observado no código**
- O wizard do simulador mostra a dica do que falta ao lado do botão desabilitado ("Adicione pelo menos uma vida para continuar", "Escolha o estado para continuar"). É o padrão a replicar.
- O fluxo de leads vem de várias origens (formulário público, webhooks, importação, Meta Lead Ads), o que torna a normalização na entrada ainda mais importante.

**Revisar**
- Colar um telefone com máscara, com +55 ou com espaços: o campo aceita e normaliza?
- Os erros dos formulários dizem como corrigir?

**Pergunta de revisão.** Estamos rejeitando alguma entrada que o sistema conseguiria interpretar?

## 7. Lei de Weber

**O que diz.** A menor mudança perceptível é proporcional ao valor inicial. R$ 10 a mais em um plano de R$ 20 é notado. Os mesmos R$ 10 em R$ 2.000 passam despercebidos.

**Como aplicar**
- Escalas relativas: tipografia em escala modular e espaçamento em múltiplos, e não "mais 2 px".
- Diferenças que importam devem ser grandes em relação ao contexto: um ponto de notificação em um ícone pequeno funciona, em um card grande some.
- Em preços, mostrar a diferença (valor ou percentual) ao lado quando ela decide a escolha.

**Observado no código**
- O `DESIGN.md` usa uma escala tipográfica definida (30, 22, 16, 15, 13, 12 px) com tracking apertado nos títulos, o que dá saltos proporcionais.
- Os cards do dashboard destacam o valor em `text-2xl`/`3xl` e o rótulo em tamanho de descrição.
- O simulador lista operadoras com preço total por mês.

**Revisar**
- Na comparação de planos, a diferença de preço entre operadoras é visível sem subtração mental?
- Variações pequenas em KPIs (por exemplo, +1 ponto na conversão) têm sinal visual proporcional?

**Pergunta de revisão.** A mudança que queremos que o usuário perceba é grande o bastante em relação ao que está ao redor?

> Weber é uma lei de psicofísica e a tradução para interface é por analogia. Usar como guia de proporção, e não como fórmula.

## 8. Limiar de Doherty

**O que diz.** A produtividade dispara quando sistema e usuário interagem em menos de cerca de 400 ms, sem que ninguém precise esperar o outro.

**Como aplicar**
- Referências de Nielsen: até 0,1 s parece instantâneo; até 1 s mantém o fluxo de pensamento; até 10 s é o limite de atenção.
- Feedback imediato (estado de pressionado, spinner no botão), mesmo que o resultado demore.
- Atualização otimista, revertendo se falhar (mover um card no Kanban).
- Skeleton no lugar de tela em branco, e progresso real em operações longas.

**Observado no código**
- 19 das 20 rotas de `app/[supabaseId]/*` têm `loading.tsx` com skeleton. A exceção é `crm/loading.tsx`, que retorna `null`. O CRM é a tela mais usada, então vale conferir o que o usuário vê entre o clique e o conteúdo (o `PipelineContainer` pode ter o skeleton próprio).
- O inbox do WhatsApp tem `InboxSkeleton` e `MessageBubbleSkeleton`.
- A governança do frontend exige que mutations travem no primeiro clique, desabilitem o gatilho e liberem no `finally`, o que evita clique duplo.

**Revisar**
- Mover card no Kanban e salvar lead respondem em menos de 400 ms (com atualização otimista) ou mostram progresso?
- Em rede móvel lenta, a primeira tela do CRM mostra algo ou fica em branco?

**Pergunta de revisão.** Toda ação tem resposta visível em menos de 400 ms, e o que demora mais mostra progresso?

## 9. Efeito Von Restorff (isolamento)

**O que diz.** Quando vários itens parecidos aparecem juntos, o que é diferente é o mais lembrado.

**Como aplicar**
- Um destaque forte por tela, geralmente o CTA principal.
- Reservar o maior contraste para a ação principal.
- Combinar cor com forma, ícone ou texto, para não depender só da cor.

**Observado no código**
- O botão primário usa o laranja `--btn-primary-bg` (#ff6900) com sombra própria, e é a única cor de ação do app. A sidebar mostra o contador de mensagens não lidas do WhatsApp.
- O `PRODUCT.md` lista como anti-referência a "startup barulhenta" com vários acentos competindo, o que é a mesma ideia.

**Revisar**
- Há telas com mais de um botão primário laranja?
- O que "grita" no dashboard além do CTA? Seis KPIs com o mesmo peso não destacam nenhum.

**Pergunta de revisão.** Se eu apertar os olhos, o que ainda se destaca, e é o que deveria?

## 10. Efeito estética-usabilidade

**O que diz.** Interfaces agradáveis são percebidas como mais fáceis de usar, e o usuário perdoa mais pequenas falhas.

**Como aplicar**
- Cuidar do acabamento: alinhamento, espaçamento, tipografia, paleta, microinterações discretas.
- Manter consistência pelos tokens do design system.
- Lembrar que o efeito distorce testes: tela bonita gera menos relatos de problema do que existem.

**Observado no código**
- O `DESIGN.md` (Supercombo v3) define tokens, tipografia e superfícies, e `bun run design:check` valida a sincronia.
- Havia textos sem acento na interface: `Calendario` no menu lateral, `Taxa de Conversao` no dashboard, os estágios `Cotacao`, `Negociacao` e `Negocio fechado` (`lib/lead-status.ts`, usados em badges, Kanban e filtros), o título das páginas de cookies e privacidade, e cerca de 60 linhas do manual embutido (`docsManualData.ts`). O `lint:pt-br` não via nada disso: só varria `.tsx`, ignorava literais de uma palavra e tinha um dicionário curto. Foi estendido nesta branch (veja `scripts/lint-pt-br.ts`). Os estágios têm capitalização mista (`No Show`, `Venda Futura`, `Negado operadora`), que segue como ponto de revisão. Num produto que vende "alta performance", o acabamento comunica confiança (princípio "Pratique o que prega").

**Revisar**
- Varrer a UI por textos sem acento, capitalização inconsistente e termos misturados (inglês/português).
- Nos testes de usabilidade, medir comportamento (onde trava, onde erra), e não só a opinião.

**Pergunta de revisão.** Se a tela fosse feia, ela continuaria fácil de usar? Se não, a beleza está escondendo um problema.

## 11. Regra do pico-fim

**O que diz.** Avaliamos uma experiência principalmente pelo seu momento mais intenso (pico) e pelo seu final, e não pela média.

**Como aplicar**
- Identificar o pico positivo e reforçá-lo.
- Cuidar do final: confirmação clara, humana, com o próximo passo.
- Reduzir o pior momento (erro, espera) com tratamento bom.

**Observado no código**
- O pico provável do simulador é a lista de operadoras com preços prontos, e o final é o `SendDialog` ("Enviar ao cliente"): link gerado, copiar, vincular ao lead, abrir no WhatsApp.
- O fluxo de assinatura termina por webhook e redirecionamento para o login (`NEW_USER_ONBOARDING_FLOW.md`).

**Revisar**
- O final do envio confirma o que foi enviado, para quem e como o cliente verá?
- No onboarding de pagamento, o corretor entende que a confirmação vem por webhook e pode demorar um instante?

**Pergunta de revisão.** Qual é o pior momento deste fluxo, e como o usuário se sente ao terminar?

## 12. Posição serial

**O que diz.** Lembramos melhor dos primeiros itens (primazia) e dos últimos (recência) de uma lista, e pior dos do meio.

**Como aplicar**
- O mais importante no começo e no fim de menus e listas.
- Em tab bar, itens principais nas pontas.
- Evitar esconder a ação-chave no meio de uma lista longa.

**Observado no código**
- A sidebar abre com Dashboard e CRM, o que é bom para o dia a dia.
- O Simulador de Planos, que cobre a ação "cotar" do `PRODUCT.md`, fica no meio do grupo principal (sexto item para um manager).
- Os grupos E-mail, WhatsApp e backoffice são recolhíveis (começam abertos). Quando recolhidos, escondem seus itens e o contador de não lidas do WhatsApp deixa de ser visto, se estiver dentro do grupo.

**Revisar**
- A ordem reflete a frequência de uso, ou a ordem em que as funções foram construídas?
- O Inbox do WhatsApp fica em um grupo separado. O corretor o acha rápido?

**Pergunta de revisão.** O que está no meio desta lista que o usuário precisaria achar rápido?

## 13. Gradiente de meta

**O que diz.** Quanto mais perto do objetivo, mais motivados ficamos a terminar. Progresso já iniciado reforça o efeito (endowed progress).

**Como aplicar**
- Indicador de progresso em fluxos longos: "Etapa 2 de 5".
- Começar com progresso parcial quando for verdade.
- Mostrar o que falta e quanto custa terminar.

**Observado no código**
- O wizard do simulador tem `ol.steps` com duas etapas (Beneficiários e Perfil do cliente), passos concluídos marcados e o botão "Continuar" bloqueado com a dica do que falta.
- O fluxo de contratação tem várias etapas: ativação da conta, escolha do plano, pagamento, confirmação.

**Revisar**
- O onboarding de um corretor novo mostra o que falta para o app estar pronto (WhatsApp conectado, time criado, primeiro lead)?
- O checkout deixa claro em que etapa está e quantas faltam?

**Pergunta de revisão.** O usuário sabe onde está, o que falta e quanto custa terminar?

## 14. Princípio de Pareto (80/20)

**O que diz.** Cerca de 80% dos efeitos vêm de 20% das causas.

**Como aplicar**
- Descobrir as 20% de funções que respondem por 80% do uso e colocá-las na frente.
- Polir o fluxo mais frequente antes das funções de cauda longa.
- Usar para cortar: o que quase ninguém usa sai da primeira camada.

**Observado no código**
- O `PRODUCT.md` descreve o dia do operador como "ligar, agendar, cotar, fechar", e o app tem mais de 30 destinos de navegação (E-mail, Landing pages, Radar, Integrações, Comissões, Carteira…).
- Existe o `whats-new-modal` versionado, que apresenta as novidades por papel.

**Revisar**
- Com os dados de uso, quais telas respondem pela maior parte das sessões por papel (manager, SDR, closer)?
- Esses fluxos estão a um ou dois cliques da entrada do app?

**Pergunta de revisão.** Quais funções respondem pela maior parte do uso, e elas estão no caminho mais curto?

## 15. Navalha de Occam

**O que diz.** Entre soluções que resolvem igualmente bem, a mais simples tende a ser a melhor.

**Como aplicar**
- Para cada elemento: "se eu tirar, o que se perde?". Se nada, tirar.
- Menos passos, campos, texto e cores.
- Resolver com padrão existente antes de criar componente novo.

**Observado no código**
- O badge de status do lead é só rótulo, sem ponto, sem ícone (`DESIGN.md`: "no dot — label only"). Boa aplicação.
- O dashboard tem seis cards de KPI (Vendas, Negociação, Implementação, Agendamentos, Taxa de Conversão, Receita Total) mais gráfico e reuniões.
- A tabela do pipeline tem 14 colunas.

**Revisar**
- Cada KPI muda alguma decisão do dia? Os que não mudam são candidatos a sair ou virar detalhe.
- O que da tabela pode ficar oculto por padrão?

**Pergunta de revisão.** O que dá para remover desta tela sem prejudicar a tarefa?

## 16. Proximidade

**O que diz.** Elementos próximos entre si são percebidos como um grupo.

**Como aplicar**
- Distância dentro do grupo menor que entre grupos.
- Espaço em branco antes de linhas e caixas.
- Rótulo mais perto do próprio campo que do campo acima.

**Observado no código**
- A governança exige `FieldGroup` e `Field` com `gap-*` nos formulários, o que padroniza o ritmo vertical.
- O painel do simulador separa "Vidas e filtros" (lateral) de "Operadoras" (resultado).

**Revisar**
- No lead form de 1.280 linhas, campos relacionados (contato, plano atual, venda) formam grupos pelo espaço?
- Se eu tirar bordas e títulos, ainda dá para ver os blocos?

**Pergunta de revisão.** Se eu tirar todas as linhas e caixas, ainda dá para ver os grupos só pelo espaço?

## 17. Semelhança

**O que diz.** Elementos parecidos (cor, forma, tamanho, estilo) são percebidos como relacionados ou com a mesma função.

**Como aplicar**
- Mesma função, mesma aparência. Funções diferentes, aparência diferente.
- Sistema consistente de cor e ícone para status.
- Cor nunca sozinha: reforçar com texto ou ícone.

**Observado no código**
- Os estágios do funil têm 14 hues em `DESIGN.md`, e o badge sempre leva o rótulo (a cor não é o único sinal, o que é correto). O texto do badge é derivado do hue para manter contraste de 4,5:1.
- Alguns estágios compartilham a mesma cor: Cotação e DPS | Contrato (#8ac4e0), Documentos pendentes e Boleto (#c99530), e os três estágios de perda/negado (#c96060). Para perdas, o agrupamento faz sentido. Nos outros pares, estágios com significados diferentes parecem iguais no Kanban e nos filtros.
- O rótulo "Configurações" aparece em dois grupos da sidebar (E-mail e WhatsApp) com o mesmo texto e funções diferentes.

**Revisar**
- No Kanban, o usuário distingue "Cotacao" de "DPS | Contrato" só pela cor? E "Documentos pendentes" de "Boleto"?
- Os dois "Configurações" aparecem fora de contexto (busca, breadcrumb)?

**Pergunta de revisão.** Dois elementos com a mesma aparência fazem a mesma coisa, e dois com funções diferentes parecem diferentes?

## 18. Região comum

**O que diz.** Elementos dentro de uma mesma área delimitada (borda, fundo, card) são percebidos como grupo.

**Como aplicar**
- Cards, painéis e fundos sutis para delimitar blocos relacionados.
- Usar com moderação: caixas dentro de caixas poluem.
- Separar por fundo ou elevação antes de usar contorno forte.

**Observado no código**
- O `DESIGN.md` define uma escada de superfícies (`--surface-*`) e o conceito "border-first, premium shadows by context".
- O `PRODUCT.md` lista como anti-referência o "excesso de bordas e divisores sem propósito" do CRM legado.
- O simulador usa `PlanSheet` (sheet lateral) para o detalhe do plano, separando visualmente o detalhe da lista.

**Revisar**
- Cards aninhados em cards (por exemplo, dentro de dialogs com seções)?
- Cada borda agrupa algo, ou só decora?

**Pergunta de revisão.** Cada borda ou fundo está agrupando algo de verdade, ou só decorando?

## 19. Continuidade

**O que diz.** O olho tende a seguir linhas, curvas e alinhamentos, e percebe elementos dispostos em uma linha como relacionados e em sequência.

**Como aplicar**
- Alinhar elementos em eixos claros.
- Mostrar fluxos como linha contínua: stepper, timeline, funil.
- Listas e carrosséis que passam da borda indicam que há mais.

**Observado no código**
- O stepper do simulador (`ol.steps`) e a tabela do pipeline (cabeçalhos ordenáveis em colunas alinhadas) usam o eixo para guiar a leitura.
- O Kanban organiza os estágios em colunas na ordem do funil, da esquerda para a direita.

**Revisar**
- O Kanban com 14 estágios tem rolagem horizontal clara, com a próxima coluna parcialmente visível?
- O histórico de contatos do lead aparece em ordem cronológica contínua?

**Pergunta de revisão.** O olho percorre esta tela em uma ordem natural, sem saltos?

## 20. Fechamento

**O que diz.** A mente completa formas incompletas e percebe um todo (como no vídeo, o círculo e o triângulo formados por pedaços).

**Como aplicar**
- Ícones e logos simples, sem fechar cada contorno.
- Skeletons e placeholders sugerem a estrutura enquanto o conteúdo carrega.
- Item cortado na borda (peek) mostra que dá para rolar.

**Observado no código**
- A governança manda usar `Skeleton` e proíbe `animate-pulse` artesanal.
- O inbox tem skeleton de lista e de bolhas de mensagem, que reproduzem a forma do conteúdo.
- O `crm/loading.tsx` retorna `null`, então não há forma para a mente completar durante o carregamento (ver Doherty).

**Revisar**
- Os skeletons têm a mesma estrutura da tela final (colunas, cards), ou são blocos genéricos?
- Em listas longas no mobile, o último card aparece cortado?

**Pergunta de revisão.** Onde explicamos com texto ou moldura algo que a forma já comunicaria?

---

## Quando as leis brigam

| Conflito | Como decidir |
|----------|--------------|
| Hick (menos opções) × Jakob (convenção) | Se a convenção tem muitas opções, seguir o padrão e organizar em grupos. |
| Occam (simplificar) × Tesler (complexidade não some) | Antes de cortar, perguntar quem vai absorver o que saiu. |
| Von Restorff (destacar) × Occam (menos elementos) | Um destaque forte, o resto neutro. |
| Estética-usabilidade × honestidade do teste | Testar com tarefas e observar comportamento, não só gosto. |
| Doherty (rapidez) × feedback honesto | Feedback imediato sim, resultado falso não. |
| Pareto (focar no mais usado) × casos raros e críticos | Funções raras e críticas (cancelar, exportar, transferir leads) precisam existir e ser achadas, mesmo fora da home. |
| Densidade do CRM × Miller/Occam | O `PRODUCT.md` pede "densidade sem legado". O power user precisa de dados, e o padrão fica enxuto com opção de expandir. |

## Primeiros achados para conferir na tela

Lista curta, tirada da leitura do código, ordenada pelo impacto provável. Cada item precisa de confirmação visual antes de virar tarefa. Os itens marcados com **[corrigido na branch]** foram tratados em `bugfix/ux-acentos-loading-crm-botoes-estagios-sidebar`, ainda sem verificação visual no app renderizado.

1. **`crm/loading.tsx` retornava `null`** (8, 20). **[corrigido na branch]** Passa a reutilizar o skeleton do pipeline.
2. **Tabela do pipeline com 14 colunas** (4, 14, 15). Conferir o padrão de colunas visíveis.
3. **Botões de 36 px e alvos de ícone** (1). **[corrigido na branch]** `Button` `default`/`lg`/`icon` chegam a 44 px abaixo de `lg`. Conferir o mobile a partir de 360 px.
4. **Cores repetidas entre estágios** (17). **[corrigido na branch]** DPS | Contrato passou a `#8fb85a` e Boleto a `#d47aa8`. Só os três estágios de perda compartilham cor, de propósito.
5. **Textos sem acento** (10). **[corrigido na branch]** Interface, manual embutido e metadados de páginas públicas. Fora do escopo: mensagens de erro da API (veja a nota abaixo).
6. **Simulador no meio da sidebar** (12, 14). **[ajustado na branch]** Passou para logo abaixo do CRM. Confirmar com dados de uso, e reverter se não se sustentar.
7. **Switch Pipeline/Kanban** (3). O alvo de toque já estava tratado (`max-lg`). Resta testar se a troca de visão é entendida.
8. **Dois "Configurações" na sidebar** (17). Mantido: os grupos E-mail e WhatsApp rotulam cada um, e a busca mostra o grupo. Rever só se a busca por "configurações" confundir.
9. **Seis KPIs com o mesmo peso no dashboard** (9, 15). Conferir quais mudam uma decisão.
10. **Lead form longo e condicional** (4, 16). Conferir o agrupamento e o que aparece em cada estágio.

**Fora do escopo da correção de acentos: mensagens de erro da API.** Dezenas de `Output(false, [], ["Ja existe um lead…"])` e similares estão sem acento, e várias são exibidas em toast. Elas não foram tocadas porque há código que compara essas mesmas strings sem acento (`includes("nao encontrada")`, `DUPLICATE_LEAD_ERROR_MARKERS` em `publicFormLeadSync.ts`, e as rotas `integrations/*` que testam as duas grafias). Trocar o texto sem atualizar os comparadores quebra o fluxo. Precisa de uma tarefa própria: mapear cada comparador, trocar por código de erro estável e só então corrigir o texto.

## Checklist de revisão por tela

Usar em cada tela ou fluxo novo ou alterado, junto com o gate de design do projeto. Marcar o que falha e anotar a lei correspondente.

**Estrutura e decisão**
- [ ] Há uma ação primária clara. (2, 9)
- [ ] Os componentes seguem convenções conhecidas, ou a exceção é deliberada. (3)
- [ ] Nada que o usuário precise lembrar de outra tela. (4)
- [ ] O sistema faz o que pode fazer sozinho: autopreencher, inferir, sugerir. (5)
- [ ] As entradas aceitam formatos variados, e os erros dizem como corrigir. (6)
- [ ] Nenhum elemento pode sair sem perda. (15)

**Resposta do sistema**
- [ ] Toda ação responde em menos de 400 ms, ou mostra progresso. (8)
- [ ] Existe `loading.tsx` com skeleton na estrutura final da tela. (8, 20)
- [ ] O final do fluxo confirma o que aconteceu e o próximo passo. (11)
- [ ] O progresso é visível em fluxos longos. (13)

**Percepção visual**
- [ ] Os grupos aparecem pelo espaço. (16)
- [ ] Mesma função, mesma aparência. Funções diferentes, aparências diferentes. (17)
- [ ] Bordas e cards só onde agrupam de verdade. (18)
- [ ] O olhar segue uma ordem natural, com bom alinhamento. (19)
- [ ] Um tipo de destaque por tela, e não só por cor. (9)
- [ ] Mudanças importantes são grandes em relação ao contexto. (7)
- [ ] Textos sem erros de acento ou de capitalização. (10)

**Ergonomia e prioridade**
- [ ] Alvos de toque com pelo menos 44 px e espaçamento. (1)
- [ ] O que mais se usa está no caminho mais curto. (14)
- [ ] Os itens essenciais estão no começo ou no fim de menus e listas. (12)
- [ ] O visual bonito não está escondendo um problema de uso. (10)

## Como conduzir a revisão

1. **Escolher os fluxos mais frequentes por papel.** Por exemplo: SDR recebe lead, responde e agenda; closer cota e envia proposta; manager acompanha performance e transfere leads. Começar por eles (Pareto).
2. **Passar por cada fluxo no mobile (360 px) e no desktop.** O mobile expõe Fitts, Miller e Hick mais rápido.
3. **Registrar os achados** com tela, lei, gravidade (bloqueia, atrapalha, polimento) e sugestão.
4. **Validar visualmente** com `browser-harness` e `impeccable`, como pede a governança do frontend, antes de abrir tarefa.
5. **Testar com 3 a 5 corretores** nos fluxos críticos antes de debater estética.
6. **Medir depois**: tempo para concluir a tarefa, erros, abandono por etapa.

## Referências

- Jon Yablonski, *Laws of UX* (lawsofux.com): origem do formato e da maioria das leis.
- Jakob Nielsen, *Response Times: The 3 Important Limits* (0,1 s, 1 s e 10 s).
- W3C, WCAG 2.2: critérios 2.5.5 (Target Size, AAA) e 2.5.8 (Target Size Minimum, AA).
- Kahneman e colegas, trabalhos sobre a regra do pico-fim.
- Nunes e Drèze (2006), sobre o progresso inicial (endowed progress).
- Neste repositório: `DESIGN.md`, `PRODUCT.md`, `.governance/ai/frontend.md`, `docs/design/ROTEAMENTO-SKILLS-DESIGN.md`.
