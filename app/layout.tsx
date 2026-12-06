import type { Metadata } from "next"
import { Suspense } from "react"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"
import { AuthProvider } from "./context/AuthContext"
import { TimezoneProvider } from "./context/TimezoneContext"
import { Toaster } from "sonner";
import { ClientErrorReporter } from "@/components/client-error-reporter";
import {
  getAbsoluteUrl,
  getMetadataBase,
  SHARE_IMAGE_ALT,
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_PATH,
  SHARE_IMAGE_WIDTH,
  SHARE_SITE_NAME,
} from "@/lib/metadata/share"

const appTitle = "Corretor Studio"
const appDescription = "Uma plataforma de gestão de leads para corretores de saúde"

export const metadata: Metadata = {
  metadataBase: getMetadataBase(),
  title: appTitle,
  description: appDescription,
  alternates: {
    canonical: getAbsoluteUrl("/"),
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: appTitle,
    description: appDescription,
    url: getAbsoluteUrl("/"),
    siteName: SHARE_SITE_NAME,
    locale: "pt_BR",
    type: "website",
    images: [
      {
        url: getAbsoluteUrl(SHARE_IMAGE_PATH),
        width: SHARE_IMAGE_WIDTH,
        height: SHARE_IMAGE_HEIGHT,
        alt: SHARE_IMAGE_ALT,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: appTitle,
    description: appDescription,
    images: [getAbsoluteUrl(SHARE_IMAGE_PATH)],
  },
  icons: {
    icon: [
      { url: "/corretor-studio-icon.png", type: "image/png", sizes: "512x512" },
      { url: "/corretor-studio-icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/corretor-studio-apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  other: {
    "llms-txt": getAbsoluteUrl("/llms.txt"),
    "mcp-server": getAbsoluteUrl("/api/mcp"),
    "mcp-oauth-metadata": getAbsoluteUrl("/.well-known/oauth-protected-resource"),
    "mcp-documentation": getAbsoluteUrl("/llm"),
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const mcpStructuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SHARE_SITE_NAME,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description: `${appDescription}. Suporte nativo ao Model Context Protocol (MCP) via OAuth 2.1 para conexão com Gemini, Claude, ChatGPT e outros assistentes de IA.`,
    url: getAbsoluteUrl("/"),
    featureList: [
      "Gestão de leads (CRM) para corretores de saúde",
      "Calendário e agendamento de reuniões",
      "Simulador de planos de saúde PME",
      "Servidor MCP (Model Context Protocol) com OAuth 2.1",
    ],
    potentialAction: {
      "@type": "CommunicateAction",
      name: "Conectar via Corretor Studio MCP",
      target: getAbsoluteUrl("/llm"),
    },
  }

  return (
    <html lang="pt-BR" suppressHydrationWarning data-scroll-behavior="smooth">
      <body className="min-h-screen bg-background text-foreground" suppressHydrationWarning>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(mcpStructuredData) }}
        />
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <Suspense fallback={null}>
            <AuthProvider>
              <TimezoneProvider>
                {children}
                <ClientErrorReporter />
                <Toaster
                  position="top-center"
                  richColors
                  closeButton
                  expand={true}
                  toastOptions={{
                    style: {
                      zIndex: 9999,
                    },
                    classNames: {
                      actionButton: "btn-primary-accessible",
                    },
                  }}
                />
              </TimezoneProvider>
            </AuthProvider>
          </Suspense>
        </ThemeProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
