# Briefing de Design — Verificar perfil do contato

- **Superfície:** app autenticado, conversa do WhatsApp Studio.
- **Estado:** aprovado pelo dono do produto em 2026-12-18.
- **Objetivo:** consultar sob demanda os dados atuais do contato no WhatsApp e exibi-los sem persistir informação externa.

## Composição e estados

- Ação “Verificar perfil” no header da conversa abre um Sheet lateral.
- Carregamento sob demanda, com avatar e identidade atual; estado vazio para número fora do WhatsApp; erro recuperável com nova tentativa.
- Exibir nome salvo/publicado, username, recado, tipo de conta e, quando presente, campos públicos do perfil comercial.
- Reutilizar avatar do chat como fallback, componentes RE UI e tokens de `DESIGN.md`.
- Mobile-first a partir de 360px; conteúdo do Sheet rola sem deslocar o chat.

## Restrições

- Consultar a D-API pelo backend autenticado e validar acesso à conversa e conexão do time.
- Nunca persistir perfil, e-mail, endereço ou dados comerciais retornados.
- O perfil business é opcional; tratar `businessProfile` ausente sem erro.
- Não alterar como mensagens, mídia ou avatar já persistido são apresentados.
