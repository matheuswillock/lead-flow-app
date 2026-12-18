# Briefing aprovado — tags Em breve e Lista de espera

- **Superfícies:** backoffice (`/backoffice/features`) e app (`sidebar` e página do Discador); modo Operate.
- **Objetivo:** configurar e apresentar separadamente o badge “Em breve” e o fluxo funcional de lista de espera, sem confundir os estados para gestão e operação.
- **Interação:** “Lista de espera” controla a exibição/navegação do item e o fluxo de inscrição. Master/Manager acessam o formulário; Operator abre uma página informativa “Acesso será liberado em breve”, sem possibilidade de inscrição.
- **Dependência e compatibilidade:** “Em breve” controla apenas o badge e só tem efeito quando a lista de espera está ativa. A lista pode funcionar sem badge. Dados existentes com lista ativa preservam o badge por migração.
- **Limites:** manter permissões atuais, aparência/tokens existentes e estrutura das telas; sem redesenho. Validar switches, navegação Operator/Master e responsividade.
