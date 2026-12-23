"use client"

import ButtonCopy from "@/components/smoothui/button-copy"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/reui/collapsible"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs"
import { ChevronDown } from "lucide-react"

type McpInstallPanelProps = {
  mcpEndpoint: string
  geminiSnippet: string
  cursorSnippet: string
  wellKnownUrl: string
  authServerUrl: string
  onCopy: (value: string) => Promise<void>
}

const TOOL_GROUPS = [
  {
    area: "Leads",
    actions: ["Consultar, listar, criar e atualizar leads", "Mover leads para a lixeira por 30 dias, somente com confirmação explícita"],
  },
  {
    area: "Agenda",
    actions: ["Ver horários disponíveis dos closers", "Listar, agendar, reagendar e cancelar reuniões"],
  },
  {
    area: "Simulador",
    actions: [
      "Simular planos por UF e faixa etária",
      "Buscar hospitais e laboratórios credenciados",
      "Consultar regras e rede de uma tabela",
    ],
  },
  {
    area: "Time",
    actions: ["Consultar o time autorizado na conexão"],
  },
]

const TECHNICAL_TOOL_NAMES = [
  "studio_list_my_teams",
  "studio_create_lead",
  "studio_get_lead",
  "studio_update_lead",
  "studio_delete_lead",
  "studio_list_leads",
  "studio_list_available_slots",
  "studio_list_meetings",
  "studio_schedule_meeting",
  "studio_update_meeting",
  "studio_cancel_meeting",
  "studio_simulate_plans",
  "studio_search_plan_providers",
  "studio_get_plan_table_detail",
]

const ASSISTANT_STEPS = {
  claude: [
    "Abra o Claude e vá em **Conectores**. Clique em **+ Add** e depois em **Add custom connector**.",
    "Cole o endereço copiado no passo 1 e clique em **Continue**. Mantenha **OAuth** e clique em **Add**.",
    "Clique em **Connect**, entre com sua conta do Corretor Studio e escolha o time.",
  ],
  gpt: [
    "Abra o ChatGPT e vá em **Plugins**. Clique no botão **+** e depois em **Add custom MCP server**.",
    "Dê um nome, cole o endereço copiado no passo 1 em **Connection** e escolha **OAuth**.",
    "Marque **I understand and want to continue**, clique em **Create as a plugin** e escolha o time.",
  ],
  gemini: [
    "Abra o Antigravity, clique em **...** no painel do agente e depois em **MCP Servers** e **Manage MCP Servers**.",
    "Clique em **View raw config** e cole o bloco abaixo dentro de **mcpServers**.",
    "Entre com sua conta do Corretor Studio e escolha o time.",
  ],
  others: [
    "Abra o arquivo de configuração de servidores MCP do seu cliente (mcp.json).",
    "Cole o bloco abaixo.",
    "Entre com sua conta do Corretor Studio e escolha o time.",
  ],
} as const

const ASSISTANT_NOTES = {
  claude:
    "No plano Team ou Enterprise, um proprietário adiciona o conector para a organização. Depois, cada pessoa clica em Connect com a própria conta.",
  gpt: "Disponível no ChatGPT Business e Enterprise/Edu. No Business, só administradores e proprietários podem criar o conector.",
} as const

export function McpInstallPanel({
  mcpEndpoint,
  geminiSnippet,
  cursorSnippet,
  wellKnownUrl,
  authServerUrl,
  onCopy,
}: McpInstallPanelProps) {
  return (
    <div className="grid gap-12 lg:grid-cols-12">
      <div className="space-y-12 lg:col-span-7">
        <section id="mcp-step-endpoint" aria-labelledby="mcp-step-endpoint-heading" className="space-y-4">
          <div className="space-y-1">
            <h2 id="mcp-step-endpoint-heading" className="text-base font-semibold">
              1. Copie o endereço do servidor
            </h2>
            <p className="text-sm text-muted-foreground">Você vai colar este endereço no seu assistente.</p>
          </div>
          <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
            <code className="min-w-0 break-all font-mono text-sm text-foreground">{mcpEndpoint}</code>
            <ButtonCopy label="Copiar endereço" onCopy={() => onCopy(mcpEndpoint)} />
          </div>
        </section>

        <section aria-labelledby="mcp-step-assistant-heading" className="space-y-4">
          <div className="space-y-1">
            <h2 id="mcp-step-assistant-heading" className="text-base font-semibold">
              2. Escolha seu assistente
            </h2>
            <p className="text-sm text-muted-foreground">Siga os passos do assistente que você usa.</p>
          </div>

          <Tabs defaultValue="claude" className="w-full">
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1.5 sm:grid-cols-4">
              <TabsTrigger value="claude">Claude</TabsTrigger>
              <TabsTrigger value="gpt">ChatGPT</TabsTrigger>
              <TabsTrigger value="gemini">Gemini (Antigravity)</TabsTrigger>
              <TabsTrigger value="others">Outro cliente</TabsTrigger>
            </TabsList>

            <TabsContent value="claude" className="mt-5 space-y-4">
              <AssistantSteps steps={ASSISTANT_STEPS.claude} />
              <p className="text-xs text-muted-foreground">{ASSISTANT_NOTES.claude}</p>
            </TabsContent>

            <TabsContent value="gpt" className="mt-5 space-y-4">
              <AssistantSteps steps={ASSISTANT_STEPS.gpt} />
              <p className="text-xs text-muted-foreground">{ASSISTANT_NOTES.gpt}</p>
            </TabsContent>

            <TabsContent value="gemini" className="mt-5 space-y-4">
              <AssistantSteps steps={ASSISTANT_STEPS.gemini} />
              <ConfigBlock label="Configuração do Gemini" snippet={geminiSnippet} onCopy={onCopy} />
            </TabsContent>

            <TabsContent value="others" className="mt-5 space-y-4">
              <AssistantSteps steps={ASSISTANT_STEPS.others} />
              <ConfigBlock label="Configuração do assistente" snippet={cursorSnippet} onCopy={onCopy} />
            </TabsContent>
          </Tabs>
        </section>

        <section aria-labelledby="mcp-step-auth-heading" className="space-y-2">
          <h2 id="mcp-step-auth-heading" className="text-base font-semibold">
            3. Autorize o time
          </h2>
          <p className="text-sm text-muted-foreground">
            Na primeira conexão, o assistente abre a tela do Corretor Studio. Faça login, escolha o time e confirme a
            permissão. Depois, quem administra o time pode revogar o acesso a qualquer momento.
          </p>
        </section>
      </div>

      <aside className="space-y-10 lg:col-span-5 lg:border-l lg:pl-10">
        <section aria-labelledby="mcp-tools-heading" className="space-y-4">
          <div className="space-y-1">
            <h2 id="mcp-tools-heading" className="text-base font-semibold">
              O que a IA pode fazer
            </h2>
            <p className="text-sm text-muted-foreground">
              As ações respeitam o seu nível de acesso (Master, Manager ou Operador) e o time autorizado.
            </p>
          </div>

          <div className="space-y-5">
            {TOOL_GROUPS.map((group) => (
              <div key={group.area} className="space-y-2">
                <h3 className="text-sm font-medium text-foreground">{group.area}</h3>
                <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
                  {group.actions.map((action) => (
                    <li key={action}>{action}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <Collapsible>
            <CollapsibleTrigger className="group flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground">
              <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
              Ver nomes técnicos das ferramentas
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-3">
              <ul className="divide-y border-y">
                {TECHNICAL_TOOL_NAMES.map((name) => (
                  <li key={name} className="py-2">
                    <code className="text-xs font-mono text-foreground">{name}</code>
                  </li>
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        </section>

        <section aria-labelledby="mcp-developers-heading" className="space-y-4">
          <Collapsible>
            <CollapsibleTrigger className="group flex items-center gap-2 text-base font-semibold">
              <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
              <span id="mcp-developers-heading">Para desenvolvedores</span>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-4 space-y-4">
              <DeveloperRow label="Metadados do recurso protegido" value={wellKnownUrl} onCopy={onCopy} />
              <DeveloperRow label="Metadados do servidor de autorização" value={authServerUrl} onCopy={onCopy} />
              <p className="text-xs text-muted-foreground">
                Transporte Streamable HTTP com OAuth 2.1 (PKCE e Dynamic Client Registration). O Gemini usa a chave{" "}
                <code className="text-foreground">serverUrl</code>; Cursor e a maioria dos clientes usam{" "}
                <code className="text-foreground">url</code>. Para testes locais:{" "}
                <code className="text-foreground">npx @modelcontextprotocol/inspector</code>
              </p>
            </CollapsibleContent>
          </Collapsible>
        </section>
      </aside>
    </div>
  )
}

type AssistantStepsProps = {
  steps: readonly string[]
}

function AssistantSteps({ steps }: AssistantStepsProps) {
  return (
    <ol className="list-inside list-decimal space-y-2 text-pretty text-sm text-muted-foreground">
      {steps.map((step) => (
        <li key={step}>
          {step.split("**").map((part, index) =>
            index % 2 === 1 ? (
              <strong key={index} className="font-medium text-foreground">
                {part}
              </strong>
            ) : (
              part
            )
          )}
        </li>
      ))}
    </ol>
  )
}

type ConfigBlockProps = {
  label: string
  snippet: string
  onCopy: (value: string) => Promise<void>
}

function ConfigBlock({ label, snippet, onCopy }: ConfigBlockProps) {
  return (
    <div className="rounded-lg border bg-muted/40 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <ButtonCopy size="compact" label={`Copiar ${label.toLowerCase()}`} onCopy={() => onCopy(snippet)} />
      </div>
      <pre className="overflow-x-auto text-xs font-mono text-foreground">{snippet}</pre>
    </div>
  )
}

type DeveloperRowProps = {
  label: string
  value: string
  onCopy: (value: string) => Promise<void>
}

function DeveloperRow({ label, value, onCopy }: DeveloperRowProps) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <code className="block break-all text-xs font-mono text-foreground">{value}</code>
      </div>
      <ButtonCopy size="compact" label={`Copiar ${label.toLowerCase()}`} onCopy={() => onCopy(value)} />
    </div>
  )
}
