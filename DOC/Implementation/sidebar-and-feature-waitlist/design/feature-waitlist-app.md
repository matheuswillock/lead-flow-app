# Briefing de Design — Lista de Espera de Feature no Produto

- **Superfície:** `app` (`Operate`)
- **Direção:** Tokens canônicos de `DESIGN.md` (`Poppins`, `bg-card`, `rounded-xl`, botão primário padrão). Sem blur/orbs nem `py-28`.
- **Objetivo e público:** Masters e Managers que acessam uma funcionalidade marcada como `"Em breve e Lista de espera"` (ex.: `Discador` em `/[supabaseId]/discador`), para entender o recurso e registrar interesse prioritário.
- **Layout e estados:**
  - Painel centralizado (`max-w-2xl`) com ícone de feature (`bg-primary/15 text-primary`), título, badge `"Em breve"` e 3 benefícios objetivos.
  - Formulário (`FieldGroup` + `Field`) com identificação somente leitura do solicitante (nome, e-mail, time, papel `Master`/`Manager`), campo opcional de WhatsApp e campo opcional de observação de uso.
  - Estados: `loading` (`Skeleton`), `idle` (botão `"Entrar na lista de espera"` com trava no primeiro clique), `joined` (confirmação `"Você já está na lista de espera"` com data e opção de atualizar contato), `error` (`Alert`/`sonner`) e `forbidden` (bloqueio para operadores que tentarem abrir a URL).
