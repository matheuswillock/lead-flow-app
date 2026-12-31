import {
  ADDON_PURCHASED_EVENT_KEY,
  BACKOFFICE_EVENT_KEYS,
  CRITICAL_ERROR_EVENT_KEY,
  NEW_OPPORTUNITY_EVENT_KEY,
  PURCHASE_CONFIRMED_EVENT_KEY,
  STUDIO_SIGNUP_EVENT_KEY,
  WAITLIST_JOINED_EVENT_KEY,
  type AddonPurchasedEventInput,
  type BackofficeEventCatalogItem,
  type BackofficeEventKey,
  type BackofficeEventPayloadByKey,
  type CriticalErrorCategory,
  type CriticalErrorEventInput,
  type EventNotifierHttpDeliveryResult,
  type EventNotifierVariableDescriptor,
  type EventNotifierWebhookDeliverer,
  type IBackofficeEventNotifierService,
  type NewOpportunityEventInput,
  type PurchaseConfirmedEventInput,
  type PurchaseConfirmedSaleOrigin,
  type StudioSignupEventInput,
  type WaitlistJoinedEventInput,
} from "./IBackofficeEventNotifierService"

const SALE_ORIGIN_LABELS: Record<PurchaseConfirmedSaleOrigin, string> = {
  adhesion: "Adesão backoffice",
  self_checkout: "Self-checkout",
  platform_purchase: "Add-on / Compra na plataforma",
  subscription_renewal: "Renovação de assinatura",
  operator_checkout: "Checkout de operador",
  pending_action: "Ação pendente paga",
  subscription_change_order: "Alteração de assinatura",
  standalone_charge: "Cobrança avulsa",
}

const LEAD_ORIGIN_LABELS: Record<string, string> = {
  manual: "Manual",
  webhook_meta: "Webhook Meta",
  landing_page: "Landing page",
  public_form: "Formulário público",
  demo: "Demonstração",
}

const LEAD_STATUS_LABELS: Record<string, string> = {
  new_opportunity: "Nova oportunidade",
  scheduled: "Agendado",
  no_show: "No-show",
  new_adhesion: "Nova adesão",
  lost: "Perdido",
  implementation: "Implementação",
  finalized: "Finalizado",
  proposal: "Proposta",
  future_contact: "Contato futuro",
  deal_closed: "Negócio fechado",
  disqualified: "Desqualificado",
}

const ERROR_CATEGORY_LABELS: Record<CriticalErrorCategory, string> = {
  payment_failed: "Falha de pagamento",
  delinquency: "Inadimplência",
  cron_failure: "Falha de rotina (Cron)",
  system_error: "Erro crítico do sistema",
}

export const DEFAULT_PURCHASE_CONFIRMED_TEMPLATE = JSON.stringify(
  {
    event: "{{event}}",
    saleOrigin: "{{saleOrigin}}",
    saleOriginLabel: "{{saleOriginLabel}}",
    message:
      "Compra confirmada ({{saleOriginLabel}}): {{buyerName}} — {{planName}} ({{amountFormatted}})",
    data: {
      saleId: "{{saleId}}",
      paymentId: "{{paymentId}}",
      buyerName: "{{buyerName}}",
      buyerEmail: "{{buyerEmail}}",
      buyerPhone: "{{buyerPhone}}",
      planName: "{{planName}}",
      amountCents: "{{amountCents}}",
      amountFormatted: "{{amountFormatted}}",
      paymentMethod: "{{paymentMethod}}",
      provider: "{{provider}}",
      confirmedAt: "{{confirmedAt}}",
    },
  },
  null,
  2
)

export const DISCORD_PURCHASE_CONFIRMED_TEMPLATE = JSON.stringify(
  {
    content:
      "Compra confirmada ({{saleOriginLabel}}): **{{buyerName}}** — {{planName}} ({{amountFormatted}})",
    embeds: [
      {
        title: "Compra confirmada ({{saleOriginLabel}})",
        color: 10414700,
        fields: [
          { name: "Comprador", value: "{{buyerName}}", inline: true },
          { name: "E-mail", value: "{{buyerEmail}}", inline: true },
          { name: "Telefone", value: "{{buyerPhone}}", inline: true },
          { name: "Plano / Produto", value: "{{planName}}", inline: true },
          { name: "Valor", value: "{{amountFormatted}}", inline: true },
          { name: "Pagamento", value: "{{paymentMethod}} ({{provider}})", inline: true },
          { name: "ID da venda", value: "{{saleId}}", inline: true },
          { name: "ID do pagamento", value: "{{paymentId}}", inline: true },
        ],
        timestamp: "{{confirmedAt}}",
      },
    ],
  },
  null,
  2
)

export const SLACK_PURCHASE_CONFIRMED_TEMPLATE = JSON.stringify(
  {
    text: "Compra confirmada ({{saleOriginLabel}}): {{buyerName}} — {{planName}} ({{amountFormatted}})",
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: "Compra confirmada ({{saleOriginLabel}})" },
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: "*Comprador:*\n{{buyerName}}" },
          { type: "mrkdwn", text: "*E-mail:*\n{{buyerEmail}}" },
          { type: "mrkdwn", text: "*Plano / Produto:*\n{{planName}}" },
          { type: "mrkdwn", text: "*Valor:*\n{{amountFormatted}}" },
          { type: "mrkdwn", text: "*Pagamento:*\n{{paymentMethod}} ({{provider}})" },
          { type: "mrkdwn", text: "*ID do pagamento:*\n{{paymentId}}" },
        ],
      },
    ],
  },
  null,
  2
)

const DEFAULT_NEW_OPPORTUNITY_TEMPLATE = JSON.stringify(
  {
    event: "{{event}}",
    status: "{{status}}",
    statusLabel: "{{statusLabel}}",
    origin: "{{origin}}",
    originLabel: "{{originLabel}}",
    message: "Nova oportunidade ({{originLabel}}): {{leadName}} — {{leadEmail}}",
    data: {
      leadId: "{{leadId}}",
      leadName: "{{leadName}}",
      leadEmail: "{{leadEmail}}",
      leadPhone: "{{leadPhone}}",
      organization: "{{organization}}",
      avgUsers: "{{avgUsers}}",
      profileFit: "{{profileFit}}",
      notes: "{{notes}}",
      createdAt: "{{createdAt}}",
    },
  },
  null,
  2
)

const DISCORD_NEW_OPPORTUNITY_TEMPLATE = JSON.stringify(
  {
    content: "Nova oportunidade ({{originLabel}}): **{{leadName}}**",
    embeds: [
      {
        title: "Nova oportunidade — {{leadName}}",
        color: 15879747,
        fields: [
          { name: "Nome", value: "{{leadName}}", inline: true },
          { name: "E-mail", value: "{{leadEmail}}", inline: true },
          { name: "Telefone", value: "{{leadPhone}}", inline: true },
          { name: "Origem", value: "{{originLabel}}", inline: true },
          { name: "Empresa", value: "{{organization}}", inline: true },
          { name: "Média de usuários", value: "{{avgUsers}}", inline: true },
          { name: "Observações", value: "{{notes}}", inline: false },
        ],
        timestamp: "{{createdAt}}",
      },
    ],
  },
  null,
  2
)

const SLACK_NEW_OPPORTUNITY_TEMPLATE = JSON.stringify(
  {
    text: "Nova oportunidade ({{originLabel}}): {{leadName}} — {{leadEmail}}",
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: "Nova oportunidade — {{leadName}}" },
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: "*E-mail:*\n{{leadEmail}}" },
          { type: "mrkdwn", text: "*Telefone:*\n{{leadPhone}}" },
          { type: "mrkdwn", text: "*Origem:*\n{{originLabel}}" },
          { type: "mrkdwn", text: "*Empresa:*\n{{organization}}" },
          { type: "mrkdwn", text: "*Média de usuários:*\n{{avgUsers}}" },
          { type: "mrkdwn", text: "*Fit de perfil:*\n{{profileFit}}" },
        ],
      },
    ],
  },
  null,
  2
)

const DEFAULT_STUDIO_SIGNUP_TEMPLATE = JSON.stringify(
  {
    event: "{{event}}",
    message: "Novo cadastro no Studio: {{userName}} ({{userEmail}})",
    data: {
      profileId: "{{profileId}}",
      userName: "{{userName}}",
      userEmail: "{{userEmail}}",
      userPhone: "{{userPhone}}",
      role: "{{role}}",
      planName: "{{planName}}",
      subscriptionStatus: "{{subscriptionStatus}}",
      createdAt: "{{createdAt}}",
    },
  },
  null,
  2
)

const DISCORD_STUDIO_SIGNUP_TEMPLATE = JSON.stringify(
  {
    content: "Novo cadastro no Studio: **{{userName}}** ({{userEmail}})",
    embeds: [
      {
        title: "Novo cadastro no Corretor Studio",
        color: 3066993,
        fields: [
          { name: "Nome", value: "{{userName}}", inline: true },
          { name: "E-mail", value: "{{userEmail}}", inline: true },
          { name: "Telefone", value: "{{userPhone}}", inline: true },
          { name: "Perfil", value: "{{role}}", inline: true },
          { name: "Plano", value: "{{planName}}", inline: true },
          { name: "Status da assinatura", value: "{{subscriptionStatus}}", inline: true },
        ],
        timestamp: "{{createdAt}}",
      },
    ],
  },
  null,
  2
)

const SLACK_STUDIO_SIGNUP_TEMPLATE = JSON.stringify(
  {
    text: "Novo cadastro no Studio: {{userName}} ({{userEmail}})",
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: "Novo cadastro no Corretor Studio" },
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: "*Nome:*\n{{userName}}" },
          { type: "mrkdwn", text: "*E-mail:*\n{{userEmail}}" },
          { type: "mrkdwn", text: "*Telefone:*\n{{userPhone}}" },
          { type: "mrkdwn", text: "*Plano:*\n{{planName}}" },
        ],
      },
    ],
  },
  null,
  2
)

const DEFAULT_CRITICAL_ERROR_TEMPLATE = JSON.stringify(
  {
    event: "{{event}}",
    category: "{{category}}",
    categoryLabel: "{{categoryLabel}}",
    source: "{{source}}",
    title: "{{title}}",
    message: "[{{categoryLabel}}] {{title}}: {{errorMessage}}",
    data: {
      referenceId: "{{referenceId}}",
      customerEmail: "{{customerEmail}}",
      occurredAt: "{{occurredAt}}",
    },
  },
  null,
  2
)

const DISCORD_CRITICAL_ERROR_TEMPLATE = JSON.stringify(
  {
    content: "Alerta crítico ({{categoryLabel}}): **{{title}}**",
    embeds: [
      {
        title: "{{title}}",
        description: "{{errorMessage}}",
        color: 15158332,
        fields: [
          { name: "Categoria", value: "{{categoryLabel}}", inline: true },
          { name: "Origem", value: "{{source}}", inline: true },
          { name: "Referência", value: "{{referenceId}}", inline: true },
          { name: "Cliente", value: "{{customerEmail}}", inline: true },
        ],
        timestamp: "{{occurredAt}}",
      },
    ],
  },
  null,
  2
)

const SLACK_CRITICAL_ERROR_TEMPLATE = JSON.stringify(
  {
    text: "Alerta crítico ({{categoryLabel}}): {{title}} — {{errorMessage}}",
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: "{{categoryLabel}}: {{title}}" },
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: "*Origem:*\n{{source}}" },
          { type: "mrkdwn", text: "*Referência:*\n{{referenceId}}" },
          { type: "mrkdwn", text: "*Cliente:*\n{{customerEmail}}" },
          { type: "mrkdwn", text: "*Erro:*\n{{errorMessage}}" },
        ],
      },
    ],
  },
  null,
  2
)

const DEFAULT_WAITLIST_JOINED_TEMPLATE = JSON.stringify(
  {
    event: "{{event}}",
    featureSlug: "{{featureSlug}}",
    featureName: "{{featureName}}",
    message:
      "Novo interesse na lista de espera ({{featureName}}): {{userName}} — {{accountName}} ({{userRoleLabel}})",
    data: {
      waitlistEntryId: "{{waitlistEntryId}}",
      profileId: "{{profileId}}",
      userName: "{{userName}}",
      userEmail: "{{userEmail}}",
      userPhone: "{{userPhone}}",
      userRole: "{{userRole}}",
      userRoleLabel: "{{userRoleLabel}}",
      accountName: "{{accountName}}",
      teamName: "{{teamName}}",
      notes: "{{notes}}",
      createdAt: "{{createdAt}}",
    },
  },
  null,
  2
)

const DISCORD_WAITLIST_JOINED_TEMPLATE = JSON.stringify(
  {
    content:
      "Lista de espera ({{featureName}}): **{{userName}}** · {{accountName}}",
    embeds: [
      {
        title: "Novo inscrito na lista de espera — {{featureName}}",
        color: 16738560,
        fields: [
          { name: "Funcionalidade", value: "{{featureName}} ({{featureSlug}})", inline: true },
          { name: "Usuário", value: "{{userName}}", inline: true },
          { name: "Papel", value: "{{userRoleLabel}}", inline: true },
          { name: "E-mail", value: "{{userEmail}}", inline: true },
          { name: "WhatsApp", value: "{{userPhone}}", inline: true },
          { name: "Conta / Time", value: "{{accountName}} · {{teamName}}", inline: true },
          { name: "Observação", value: "{{notes}}", inline: false },
        ],
        timestamp: "{{createdAt}}",
      },
    ],
  },
  null,
  2
)

const SLACK_WAITLIST_JOINED_TEMPLATE = JSON.stringify(
  {
    text: "Lista de espera ({{featureName}}): {{userName}} ({{accountName}})",
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: "Lista de espera — {{featureName}}" },
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: "*Usuário:*\n{{userName}} ({{userRoleLabel}})" },
          { type: "mrkdwn", text: "*E-mail:*\n{{userEmail}}" },
          { type: "mrkdwn", text: "*WhatsApp:*\n{{userPhone}}" },
          { type: "mrkdwn", text: "*Conta / Time:*\n{{accountName}} · {{teamName}}" },
          { type: "mrkdwn", text: "*Observação:*\n{{notes}}" },
        ],
      },
    ],
  },
  null,
  2
)

const DEFAULT_ADDON_PURCHASED_TEMPLATE = JSON.stringify(
  {
    event: "{{event}}",
    saleOrigin: "{{saleOrigin}}",
    saleOriginLabel: "{{saleOriginLabel}}",
    message:
      "Compra adicional confirmada ({{addonName}}): {{buyerName}} — {{teamName}} ({{amountFormatted}})",
    data: {
      saleId: "{{saleId}}",
      paymentId: "{{paymentId}}",
      buyerName: "{{buyerName}}",
      buyerEmail: "{{buyerEmail}}",
      buyerPhone: "{{buyerPhone}}",
      addonName: "{{addonName}}",
      productSlug: "{{productSlug}}",
      teamName: "{{teamName}}",
      billingCycle: "{{billingCycle}}",
      amountCents: "{{amountCents}}",
      amountFormatted: "{{amountFormatted}}",
      paymentMethod: "{{paymentMethod}}",
      provider: "{{provider}}",
      confirmedAt: "{{confirmedAt}}",
    },
  },
  null,
  2
)

const DISCORD_ADDON_PURCHASED_TEMPLATE = JSON.stringify(
  {
    content:
      "Compra adicional confirmada: **{{addonName}}** — {{buyerName}} ({{amountFormatted}})",
    embeds: [
      {
        title: "Compra adicional confirmada — {{addonName}}",
        color: 16738560,
        fields: [
          { name: "Comprador", value: "{{buyerName}}", inline: true },
          { name: "E-mail", value: "{{buyerEmail}}", inline: true },
          { name: "Time", value: "{{teamName}}", inline: true },
          { name: "Ciclo", value: "{{billingCycle}}", inline: true },
          { name: "Valor", value: "{{amountFormatted}}", inline: true },
          { name: "Pagamento", value: "{{paymentMethod}} ({{provider}})", inline: true },
        ],
        timestamp: "{{confirmedAt}}",
      },
    ],
  },
  null,
  2
)

const SLACK_ADDON_PURCHASED_TEMPLATE = JSON.stringify(
  {
    text: "Compra adicional confirmada ({{addonName}}): {{buyerName}} ({{amountFormatted}})",
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: "Compra adicional confirmada — {{addonName}}" },
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: "*Comprador:*\n{{buyerName}}" },
          { type: "mrkdwn", text: "*E-mail:*\n{{buyerEmail}}" },
          { type: "mrkdwn", text: "*Time:*\n{{teamName}}" },
          { type: "mrkdwn", text: "*Ciclo / Valor:*\n{{billingCycle}} · {{amountFormatted}}" },
        ],
      },
    ],
  },
  null,
  2
)

function formatCurrencyBrl(amountCents: number | null): string {
  if (amountCents === null || !Number.isFinite(amountCents)) {
    return "R$ 0,00"
  }
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(amountCents / 100)
}

function escapeJsonStringContent(value: string | null | undefined): string {
  const serialized = JSON.stringify(value ?? "")
  return serialized.slice(1, -1)
}

type EventDefinition<K extends BackofficeEventKey> = {
  catalog: BackofficeEventCatalogItem
  sampleInput: () => BackofficeEventPayloadByKey[K]
  buildVariables: (input: BackofficeEventPayloadByKey[K]) => Record<string, string>
}

const EVENT_DEFINITIONS: { [K in BackofficeEventKey]: EventDefinition<K> } = {
  [PURCHASE_CONFIRMED_EVENT_KEY]: {
    catalog: {
      eventKey: PURCHASE_CONFIRMED_EVENT_KEY,
      label: "Compras confirmadas",
      description: "Disparado para vendas do Corretor Studio (novas vendas, renovações e adesões).",
      variables: [
        { key: "event", label: "Nome do evento", example: "purchase.confirmed" },
        { key: "saleOrigin", label: "Código da origem da compra", example: "self_checkout" },
        { key: "saleOriginLabel", label: "Origem legível da compra", example: "Self-checkout" },
        { key: "saleId", label: "ID da venda/assinatura", example: "sale_123456" },
        { key: "paymentId", label: "ID do pagamento", example: "pay_123456" },
        { key: "buyerName", label: "Nome do comprador", example: "Maria Silva" },
        { key: "buyerEmail", label: "E-mail do comprador", example: "maria@corretora.com.br" },
        { key: "buyerPhone", label: "Telefone do comprador", example: "(11) 99999-0000" },
        { key: "planName", label: "Plano ou produto", example: "Corretor Studio Pro" },
        { key: "amountCents", label: "Valor em centavos", example: "29700" },
        { key: "amountFormatted", label: "Valor formatado (BRL)", example: "R$ 297,00" },
        { key: "paymentMethod", label: "Forma de pagamento", example: "PIX" },
        { key: "provider", label: "Provedor", example: "ASAAS" },
        { key: "confirmedAt", label: "Data da confirmação (ISO)", example: "2026-11-27T18:00:00.000Z" },
      ],
      defaultBodyTemplate: DEFAULT_PURCHASE_CONFIRMED_TEMPLATE,
      discordBodyTemplate: DISCORD_PURCHASE_CONFIRMED_TEMPLATE,
      slackBodyTemplate: SLACK_PURCHASE_CONFIRMED_TEMPLATE,
    },
    sampleInput: () => ({
      saleOrigin: "self_checkout",
      saleId: "sale_exemplo_001",
      paymentId: "pay_exemplo_001",
      buyerName: "Maria Silva",
      buyerEmail: "maria@corretora.com.br",
      buyerPhone: "(11) 99999-0000",
      planName: "Corretor Studio Pro",
      amountCents: 29700,
      paymentMethod: "PIX",
      provider: "ASAAS",
      confirmedAt: new Date("2026-11-27T18:00:00.000Z"),
    }),
    buildVariables: (input: PurchaseConfirmedEventInput) => ({
      event: "purchase.confirmed",
      saleOrigin: input.saleOrigin,
      saleOriginLabel: SALE_ORIGIN_LABELS[input.saleOrigin] ?? input.saleOrigin,
      saleId: input.saleId,
      paymentId: input.paymentId,
      buyerName: input.buyerName,
      buyerEmail: input.buyerEmail,
      buyerPhone: input.buyerPhone ?? "",
      planName: input.planName,
      amountCents: input.amountCents !== null ? String(input.amountCents) : "0",
      amountFormatted: formatCurrencyBrl(input.amountCents),
      paymentMethod: input.paymentMethod,
      provider: input.provider,
      confirmedAt: (input.confirmedAt ?? new Date()).toISOString(),
    }),
  },
  [NEW_OPPORTUNITY_EVENT_KEY]: {
    catalog: {
      eventKey: NEW_OPPORTUNITY_EVENT_KEY,
      label: "Nova oportunidade",
      description: "Disparado quando um novo lead entra no Backoffice como Nova oportunidade.",
      variables: [
        { key: "event", label: "Nome do evento", example: "lead.new_opportunity" },
        { key: "leadId", label: "ID do lead", example: "lead_123456" },
        { key: "leadName", label: "Nome do lead", example: "Carlos Souza" },
        { key: "leadEmail", label: "E-mail do lead", example: "carlos@corretora.com.br" },
        { key: "leadPhone", label: "Telefone do lead", example: "(11) 98888-0000" },
        { key: "origin", label: "Código da origem", example: "landing_page" },
        { key: "originLabel", label: "Origem legível", example: "Landing page" },
        { key: "status", label: "Código do status", example: "new_opportunity" },
        { key: "statusLabel", label: "Status legível", example: "Nova oportunidade" },
        { key: "organization", label: "Empresa / corretora", example: "Corretora Horizonte" },
        { key: "avgUsers", label: "Média de usuários", example: "10" },
        { key: "profileFit", label: "Fit de perfil", example: "Alto" },
        { key: "notes", label: "Observações", example: "Solicitou demonstração" },
        { key: "createdAt", label: "Data de criação (ISO)", example: "2026-11-27T18:00:00.000Z" },
      ],
      defaultBodyTemplate: DEFAULT_NEW_OPPORTUNITY_TEMPLATE,
      discordBodyTemplate: DISCORD_NEW_OPPORTUNITY_TEMPLATE,
      slackBodyTemplate: SLACK_NEW_OPPORTUNITY_TEMPLATE,
    },
    sampleInput: () => ({
      leadId: "lead_exemplo_001",
      leadName: "Carlos Souza",
      leadEmail: "carlos@corretora.com.br",
      leadPhone: "(11) 98888-0000",
      origin: "landing_page",
      status: "new_opportunity",
      organization: "Corretora Horizonte",
      avgUsers: "10",
      profileFit: "Alto",
      notes: "Lead vindo do formulário principal",
      createdAt: new Date("2026-11-27T18:00:00.000Z"),
    }),
    buildVariables: (input: NewOpportunityEventInput) => ({
      event: "lead.new_opportunity",
      leadId: input.leadId,
      leadName: input.leadName,
      leadEmail: input.leadEmail,
      leadPhone: input.leadPhone ?? "Não informado",
      origin: input.origin,
      originLabel: LEAD_ORIGIN_LABELS[input.origin] ?? input.origin,
      status: input.status,
      statusLabel: LEAD_STATUS_LABELS[input.status] ?? input.status,
      organization: input.organization ?? "Não informado",
      avgUsers: input.avgUsers ?? "Não informado",
      profileFit: input.profileFit ?? "Não informado",
      notes: input.notes ?? "",
      createdAt: (input.createdAt ?? new Date()).toISOString(),
    }),
  },
  [STUDIO_SIGNUP_EVENT_KEY]: {
    catalog: {
      eventKey: STUDIO_SIGNUP_EVENT_KEY,
      label: "Novos cadastros no Studio",
      description: "Disparado quando um novo usuário ou conta é cadastrado no Corretor Studio.",
      variables: [
        { key: "event", label: "Nome do evento", example: "studio.signup" },
        { key: "profileId", label: "ID do perfil", example: "prof_123456" },
        { key: "userName", label: "Nome do usuário", example: "Fernanda Lima" },
        { key: "userEmail", label: "E-mail do usuário", example: "fernanda@corretora.com.br" },
        { key: "userPhone", label: "Telefone", example: "(21) 97777-0000" },
        { key: "role", label: "Papel / perfil", example: "manager" },
        { key: "planName", label: "Plano inicial", example: "Trial / Pro" },
        { key: "subscriptionStatus", label: "Status da assinatura", example: "trial" },
        { key: "createdAt", label: "Data do cadastro (ISO)", example: "2026-11-27T18:00:00.000Z" },
      ],
      defaultBodyTemplate: DEFAULT_STUDIO_SIGNUP_TEMPLATE,
      discordBodyTemplate: DISCORD_STUDIO_SIGNUP_TEMPLATE,
      slackBodyTemplate: SLACK_STUDIO_SIGNUP_TEMPLATE,
    },
    sampleInput: () => ({
      profileId: "prof_exemplo_001",
      userName: "Fernanda Lima",
      userEmail: "fernanda@corretora.com.br",
      userPhone: "(21) 97777-0000",
      role: "manager",
      planName: "Corretor Studio Pro",
      subscriptionStatus: "trial",
      createdAt: new Date("2026-11-27T18:00:00.000Z"),
    }),
    buildVariables: (input: StudioSignupEventInput) => ({
      event: "studio.signup",
      profileId: input.profileId,
      userName: input.userName,
      userEmail: input.userEmail,
      userPhone: input.userPhone ?? "Não informado",
      role: input.role,
      planName: input.planName ?? "Não informado",
      subscriptionStatus: input.subscriptionStatus ?? "pending",
      createdAt: (input.createdAt ?? new Date()).toISOString(),
    }),
  },
  [CRITICAL_ERROR_EVENT_KEY]: {
    catalog: {
      eventKey: CRITICAL_ERROR_EVENT_KEY,
      label: "Erros críticos e falhas",
      description: "Disparado em falhas de pagamento, inadimplência ou erros críticos de rotinas.",
      variables: [
        { key: "event", label: "Nome do evento", example: "system.critical_error" },
        { key: "category", label: "Categoria", example: "payment_failed" },
        { key: "categoryLabel", label: "Categoria legível", example: "Falha de pagamento" },
        { key: "source", label: "Origem técnica", example: "asaas_webhook" },
        { key: "title", label: "Título do alerta", example: "Falha ao processar cobrança" },
        { key: "errorMessage", label: "Descrição do erro", example: "Cartão recusado pelo emissor" },
        { key: "referenceId", label: "ID de referência", example: "pay_err_001" },
        { key: "customerEmail", label: "E-mail do cliente", example: "cliente@corretora.com.br" },
        { key: "occurredAt", label: "Data da ocorrência (ISO)", example: "2026-11-27T18:00:00.000Z" },
      ],
      defaultBodyTemplate: DEFAULT_CRITICAL_ERROR_TEMPLATE,
      discordBodyTemplate: DISCORD_CRITICAL_ERROR_TEMPLATE,
      slackBodyTemplate: SLACK_CRITICAL_ERROR_TEMPLATE,
    },
    sampleInput: () => ({
      category: "payment_failed",
      source: "asaas_webhook",
      title: "Falha ao processar pagamento",
      errorMessage: "Cobrança vencida ou recusada pelo provedor",
      referenceId: "pay_err_001",
      customerEmail: "cliente@corretora.com.br",
      occurredAt: new Date("2026-11-27T18:00:00.000Z"),
    }),
    buildVariables: (input: CriticalErrorEventInput) => ({
      event: "system.critical_error",
      category: input.category,
      categoryLabel: ERROR_CATEGORY_LABELS[input.category] ?? input.category,
      source: input.source,
      title: input.title,
      errorMessage: input.errorMessage,
      referenceId: input.referenceId,
      customerEmail: input.customerEmail ?? "Não informado",
      occurredAt: (input.occurredAt ?? new Date()).toISOString(),
    }),
  },
  [WAITLIST_JOINED_EVENT_KEY]: {
    catalog: {
      eventKey: WAITLIST_JOINED_EVENT_KEY,
      label: "Lista de espera",
      description:
        "Disparado quando um Master ou Manager entra na lista de espera de uma funcionalidade Em breve.",
      variables: [
        { key: "event", label: "Nome do evento", example: "feature.waitlist_joined" },
        { key: "waitlistEntryId", label: "ID da inscrição", example: "wl_123456" },
        { key: "featureSlug", label: "Slug da funcionalidade", example: "discador" },
        { key: "featureName", label: "Nome da funcionalidade", example: "Discador" },
        { key: "profileId", label: "ID do perfil", example: "prof_123456" },
        { key: "userName", label: "Nome do solicitante", example: "Marcos Oliveira" },
        { key: "userEmail", label: "E-mail do solicitante", example: "marcos@corretora.com.br" },
        { key: "userPhone", label: "WhatsApp / Telefone", example: "(11) 98888-0000" },
        { key: "userRole", label: "Código do papel", example: "master" },
        { key: "userRoleLabel", label: "Papel legível", example: "Master" },
        { key: "accountName", label: "Nome da conta", example: "Corretora Horizonte" },
        { key: "teamName", label: "Time ativo", example: "Comercial SP" },
        { key: "notes", label: "Observação informada", example: "Equipe com 8 SDRs ligando diariamente" },
        { key: "createdAt", label: "Data da inscrição (ISO)", example: "2026-12-13T18:00:00.000Z" },
      ],
      defaultBodyTemplate: DEFAULT_WAITLIST_JOINED_TEMPLATE,
      discordBodyTemplate: DISCORD_WAITLIST_JOINED_TEMPLATE,
      slackBodyTemplate: SLACK_WAITLIST_JOINED_TEMPLATE,
    },
    sampleInput: () => ({
      waitlistEntryId: "wl_exemplo_001",
      featureSlug: "discador",
      featureName: "Discador",
      profileId: "prof_exemplo_001",
      userName: "Marcos Oliveira",
      userEmail: "marcos@corretora.com.br",
      userPhone: "(11) 98888-0000",
      userRole: "master",
      accountName: "Corretora Horizonte",
      teamName: "Comercial SP",
      notes: "Equipe com 8 SDRs ligando diariamente",
      createdAt: new Date("2026-12-13T18:00:00.000Z"),
    }),
    buildVariables: (input: WaitlistJoinedEventInput) => ({
      event: "feature.waitlist_joined",
      waitlistEntryId: input.waitlistEntryId,
      featureSlug: input.featureSlug,
      featureName: input.featureName,
      profileId: input.profileId,
      userName: input.userName,
      userEmail: input.userEmail,
      userPhone: input.userPhone?.trim() ? input.userPhone : "Não informado",
      userRole: input.userRole,
      userRoleLabel: input.userRole === "master" ? "Master" : "Manager",
      accountName: input.accountName?.trim() ? input.accountName : "Não informado",
      teamName: input.teamName?.trim() ? input.teamName : "Não informado",
      notes: input.notes?.trim() ? input.notes : "Sem observações",
      createdAt: (input.createdAt ?? new Date()).toISOString(),
    }),
  },
  [ADDON_PURCHASED_EVENT_KEY]: {
    catalog: {
      eventKey: ADDON_PURCHASED_EVENT_KEY,
      label: "Compras adicionais",
      description:
        "Disparado somente após a confirmação do pagamento de um adicional (WhatsApp Studio, créditos, usuários ou times).",
      variables: [
        { key: "event", label: "Nome do evento", example: "addon.purchased" },
        { key: "saleOrigin", label: "Código da origem da compra", example: "platform_purchase" },
        { key: "saleOriginLabel", label: "Origem legível da compra", example: "Add-on / Compra na plataforma" },
        { key: "saleId", label: "ID da compra", example: "purchase_123456" },
        { key: "paymentId", label: "ID do pagamento", example: "pay_123456" },
        { key: "buyerName", label: "Nome do comprador", example: "Maria Silva" },
        { key: "buyerEmail", label: "E-mail do comprador", example: "maria@corretora.com.br" },
        { key: "buyerPhone", label: "Telefone do comprador", example: "(11) 99999-0000" },
        { key: "addonName", label: "Nome do adicional", example: "WhatsApp Studio" },
        { key: "productSlug", label: "Slug do produto", example: "whatsapp" },
        { key: "teamName", label: "Time vinculado", example: "Comercial SP" },
        { key: "billingCycle", label: "Ciclo contratado", example: "Mensal" },
        { key: "amountCents", label: "Valor em centavos", example: "5990" },
        { key: "amountFormatted", label: "Valor formatado (BRL)", example: "R$ 59,90" },
        { key: "paymentMethod", label: "Forma de pagamento", example: "PIX" },
        { key: "provider", label: "Provedor", example: "ABACATE_PAY" },
        { key: "confirmedAt", label: "Data da confirmação (ISO)", example: "2026-12-30T18:00:00.000Z" },
      ],
      defaultBodyTemplate: DEFAULT_ADDON_PURCHASED_TEMPLATE,
      discordBodyTemplate: DISCORD_ADDON_PURCHASED_TEMPLATE,
      slackBodyTemplate: SLACK_ADDON_PURCHASED_TEMPLATE,
    },
    sampleInput: () => ({
      saleOrigin: "platform_purchase",
      saleId: "purchase_exemplo_001",
      paymentId: "pay_exemplo_001",
      buyerName: "Maria Silva",
      buyerEmail: "maria@corretora.com.br",
      buyerPhone: "(11) 99999-0000",
      addonName: "WhatsApp Studio",
      productSlug: "whatsapp",
      teamName: "Comercial SP",
      billingCycle: "Mensal",
      amountCents: 5990,
      paymentMethod: "PIX",
      provider: "ABACATE_PAY",
      confirmedAt: new Date("2026-12-30T18:00:00.000Z"),
    }),
    buildVariables: (input: AddonPurchasedEventInput) => {
      const amountCents = input.amountCents ?? 0
      const amountFormatted = new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(amountCents / 100)
      return {
        event: "addon.purchased",
        saleOrigin: input.saleOrigin,
        saleOriginLabel: SALE_ORIGIN_LABELS[input.saleOrigin] ?? input.saleOrigin,
        saleId: input.saleId,
        paymentId: input.paymentId,
        buyerName: input.buyerName,
        buyerEmail: input.buyerEmail,
        buyerPhone: input.buyerPhone ?? "",
        addonName: input.addonName,
        productSlug: input.productSlug,
        teamName: input.teamName?.trim() ? input.teamName : "Não informado",
        billingCycle: input.billingCycle?.trim() ? input.billingCycle : "Mensal",
        amountCents: String(amountCents),
        amountFormatted,
        paymentMethod: input.paymentMethod ?? "PIX",
        provider: input.provider ?? "EXTERNAL",
        confirmedAt: (input.confirmedAt ?? new Date()).toISOString(),
      }
    },
  },
}

export class BackofficeEventNotifierService implements IBackofficeEventNotifierService {
  constructor(private readonly deliveryService?: EventNotifierWebhookDeliverer) {}

  isSupportedEventKey(value: string): value is BackofficeEventKey {
    return (BACKOFFICE_EVENT_KEYS as readonly string[]).includes(value)
  }

  getEventCatalog(): BackofficeEventCatalogItem[] {
    return BACKOFFICE_EVENT_KEYS.map((key) => EVENT_DEFINITIONS[key].catalog)
  }

  getEventCatalogItem(eventKey: BackofficeEventKey): BackofficeEventCatalogItem {
    return EVENT_DEFINITIONS[eventKey].catalog
  }

  getDefaultBodyTemplate(eventKey: BackofficeEventKey = PURCHASE_CONFIRMED_EVENT_KEY): string {
    return EVENT_DEFINITIONS[eventKey].catalog.defaultBodyTemplate
  }

  getDiscordBodyTemplate(eventKey: BackofficeEventKey = PURCHASE_CONFIRMED_EVENT_KEY): string {
    return EVENT_DEFINITIONS[eventKey].catalog.discordBodyTemplate
  }

  getSlackBodyTemplate(eventKey: BackofficeEventKey = PURCHASE_CONFIRMED_EVENT_KEY): string {
    return EVENT_DEFINITIONS[eventKey].catalog.slackBodyTemplate
  }

  getAvailableVariables(
    eventKey: BackofficeEventKey = PURCHASE_CONFIRMED_EVENT_KEY
  ): EventNotifierVariableDescriptor[] {
    return EVENT_DEFINITIONS[eventKey].catalog.variables
  }

  getSamplePayloadInput<K extends BackofficeEventKey = typeof PURCHASE_CONFIRMED_EVENT_KEY>(
    eventKey: K = PURCHASE_CONFIRMED_EVENT_KEY as K
  ): BackofficeEventPayloadByKey[K] {
    return EVENT_DEFINITIONS[eventKey].sampleInput()
  }

  renderBodyTemplate(
    template: string,
    input: PurchaseConfirmedEventInput
  ): { ok: true; payload: unknown } | { ok: false; error: string } {
    return this.renderEventBodyTemplate(PURCHASE_CONFIRMED_EVENT_KEY, template, input)
  }

  renderEventBodyTemplate<K extends BackofficeEventKey>(
    eventKey: K,
    template: string,
    input: BackofficeEventPayloadByKey[K]
  ): { ok: true; payload: unknown } | { ok: false; error: string } {
    const trimmed = template.trim()
    if (!trimmed) {
      return { ok: false, error: "O corpo da mensagem não pode ficar vazio" }
    }

    const variables = EVENT_DEFINITIONS[eventKey].buildVariables(input)
    const interpolated = trimmed.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
      if (!(key in variables)) {
        return match
      }
      return escapeJsonStringContent(variables[key])
    })

    try {
      const parsed: unknown = JSON.parse(interpolated)
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { ok: false, error: "O corpo da mensagem deve ser um objeto JSON válido" }
      }
      return { ok: true, payload: parsed }
    } catch {
      return { ok: false, error: "O corpo da mensagem precisa gerar um JSON válido" }
    }
  }

  async deliverWebhook(args: {
    targetUrl: string
    payload: unknown
    signingSecret?: string | null
  }): Promise<EventNotifierHttpDeliveryResult> {
    if (!this.deliveryService) {
      throw new Error("Delivery service não configurado")
    }
    return this.deliveryService.deliver({
      targetUrl: args.targetUrl,
      preset: "generic",
      body: args.payload,
      signingSecret: args.signingSecret ?? null,
    })
  }
}
