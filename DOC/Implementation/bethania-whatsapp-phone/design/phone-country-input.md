# Seletor de país no telefone de perfil e lead

- **Superfície e público:** app autenticado; perfil e formulários de lead usados por corretores. Modo **Operate**.
- **Objetivo:** aceitar números internacionais sem perder compatibilidade com `phone`; Brasil é o país inicial, com escolha explícita de país.
- **Interação aprovada:** manter `phone` como número nacional sem DDI e persistir o país ISO em `phoneCountry` e o número completo em `phoneE164`. Atualizar esses valores juntos ao editar perfil ou criar/editar lead.
- **Escopo e limites:** alterar o input compartilhado e seus dois fluxos consumidores; preservar layout, rótulos, tokens e validações atuais. Não redesenhar formulários nem alterar outros campos.
- **Estados e acessibilidade:** valor vazio, incompleto, válido, seleção de país e edição de registro existente; manter label, foco e alvos de toque do componente atual; responsivo a partir de 360px.
