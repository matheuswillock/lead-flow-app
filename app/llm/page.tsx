import type { Metadata } from "next"
import Link from "next/link"
import { Bot, Calendar, Calculator, FileCode2, ShieldCheck, Users } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/reui/card"
import { getAbsoluteUrl } from "@/lib/metadata/share"
import { MCP_SCOPES } from "@/lib/mcp/scopes"
import { LlmDiscoveryContainer } from "./features/container/LlmDiscoveryContainer"

const pageTitle = "Corretor Studio MCP & LLM Discovery | Conexão OAuth 2.1 para IA"
const pageDescription =
  "Conecte Gemini (Antigravity), Claude, ChatGPT e Cursor ao CRM, Agenda e Simulador de Planos do Corretor Studio via Model Context Protocol (MCP) com OAuth 2.1."

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: {
    canonical: getAbsoluteUrl("/llm"),
  },
  keywords: [
    "Corretor Studio MCP",
    "Model Context Protocol",
    "CRM com IA",
    "MCP OAuth 2.1",
    "Gemini MCP",
    "Claude MCP",
    "ChatGPT MCP",
    "Corretor de saúde IA",
  ],
  openGraph: {
    title: pageTitle,
    description: pageDescription,
    url: getAbsoluteUrl("/llm"),
    type: "website",
    locale: "pt_BR",
  },
}

export default function LlmMcpDiscoveryPage() {
  const baseUrl = getAbsoluteUrl("/").replace(/\/+$/, "")
  const mcpEndpoint = `${baseUrl}/api/mcp`
  const protectedResourceUrl = `${baseUrl}/.well-known/oauth-protected-resource`
  const authServerUrl = `${baseUrl}/.well-known/oauth-authorization-server`
  const llmsTxtUrl = `${baseUrl}/llms.txt`

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Corretor Studio",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description: pageDescription,
    url: baseUrl,
    featureList: [
      "Servidor MCP (Model Context Protocol) nativo com OAuth 2.1",
      "Integração com Gemini (Antigravity), Claude, ChatGPT e Cursor",
      "Gestão de Leads (CRM), Agendamentos e Simulador de Planos de Saúde via IA",
    ],
    potentialAction: {
      "@type": "CommunicateAction",
      name: "Conectar via Corretor Studio MCP",
      target: {
        "@type": "EntryPoint",
        urlTemplate: mcpEndpoint,
        encodingType: "application/json",
        contentType: "application/json",
        actionPlatform: [
          "https://schema.org/DesktopWebPlatform",
          "https://modelcontextprotocol.io",
        ],
      },
    },
  }

  return (
    <LlmDiscoveryContainer>
      <main className="min-h-screen bg-background px-4 py-12 text-foreground sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      <div className="mx-auto max-w-4xl space-y-8">
        <header className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Model Context Protocol (MCP)</Badge>
            <Badge variant="outline">OAuth 2.1 • PKCE + DCR</Badge>
            <Badge variant="outline">Streamable HTTP</Badge>
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Corretor Studio MCP para Assistentes de IA e LLMs
          </h1>
          <p className="text-base text-muted-foreground">
            O Corretor Studio oferece servidor MCP oficial para que assistentes como{" "}
            <strong>Gemini (Antigravity)</strong>, <strong>Claude</strong>, <strong>ChatGPT</strong> e{" "}
            <strong>Cursor</strong> consultem e operem seu CRM, agenda comercial e simulador de planos com isolamento por time.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild className="min-h-11">
              <Link href="/sign-in">Acessar Corretor Studio</Link>
            </Button>
            <Button variant="outline" asChild className="min-h-11">
              <Link href="/llms.txt">
                <FileCode2 className="mr-2 size-4" />
                Ver /llms.txt
              </Link>
            </Button>
          </div>
        </header>

        <section aria-labelledby="discovery-endpoints">
          <Card>
            <CardHeader>
              <CardTitle id="discovery-endpoints" className="flex items-center gap-2 text-lg">
                <Bot className="size-5 text-primary" />
                Endpoints de descoberta MCP & OAuth 2.1
              </CardTitle>
              <CardDescription>
                Qualquer cliente compatível com MCP Streamable HTTP descobre os metadados automaticamente.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="rounded-md border bg-muted/30 p-3">
                <p className="text-xs font-medium text-muted-foreground">Endpoint MCP (POST)</p>
                <code className="break-all font-mono text-foreground">{mcpEndpoint}</code>
              </div>
              <div className="rounded-md border bg-muted/20 p-3">
                <p className="text-xs font-medium text-muted-foreground">OAuth Protected Resource Metadata</p>
                <code className="break-all font-mono text-foreground">{protectedResourceUrl}</code>
              </div>
              <div className="rounded-md border bg-muted/20 p-3">
                <p className="text-xs font-medium text-muted-foreground">OAuth Authorization Server Metadata</p>
                <code className="break-all font-mono text-foreground">{authServerUrl}</code>
              </div>
              <div className="rounded-md border bg-muted/20 p-3">
                <p className="text-xs font-medium text-muted-foreground">Arquivo llms.txt</p>
                <code className="break-all font-mono text-foreground">{llmsTxtUrl}</code>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {MCP_SCOPES.map((scope) => (
                  <Badge key={scope} variant="outline">
                    {scope}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="size-4 text-primary" />
                CRM de Leads
              </CardTitle>
              <CardDescription>
                Crie leads, acompanhe status individuais e liste oportunidades do time.
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Calendar className="size-4 text-primary" />
                Calendário & Agendamentos
              </CardTitle>
              <CardDescription>
                Consulte horários disponíveis, agende reuniões, atualize ou cancele compromissos.
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Calculator className="size-4 text-primary" />
                Simulador de Planos
              </CardTitle>
              <CardDescription>
                Simule tabelas por UF e faixas etárias e busque hospitais e laboratórios credenciados.
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-primary" />
                Segurança por Time e Nível
              </CardTitle>
              <CardDescription>
                Consentimento OAuth 2.1 vinculado a um time único e permissões por papel (Master, Manager, Operador).
              </CardDescription>
            </CardHeader>
          </Card>
        </section>
      </div>
      </main>
    </LlmDiscoveryContainer>
  )
}
