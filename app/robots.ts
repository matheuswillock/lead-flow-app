import type { MetadataRoute } from "next"
import { getAbsoluteUrl } from "@/lib/metadata/share"

const disallowedPaths = [
  "/api/",
  "/auth/",
  "/backoffice/",
  "/sign-in",
  "/forgot-password",
  "/set-password",
  "/operator-confirmed",
  "/pix-confirmed",
  "/lead-form/",
  "/proposta/",
  "/cadastro/",
  "/backoffice-lead-form",
  "/dashboard",
  "/account",
  "/crm",
  "/board",
  "/pipeline",
  "/manager-users",
  "/notifications",
  "/integrations",
  "/*/forms",
  "/*/dashboard",
  "/*/account",
  "/*/crm",
  "/*/board",
  "/*/pipeline",
  "/*/manager-users",
  "/*/notifications",
  "/*/integrations",
]

export default function robots(): MetadataRoute.Robots {
  const sitemap = getAbsoluteUrl("/sitemap.xml")
  const host = new URL(getAbsoluteUrl("/")).host

  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/llm",
          "/llms.txt",
          "/.well-known/oauth-protected-resource",
          "/.well-known/oauth-authorization-server",
        ],
        disallow: disallowedPaths,
      },
      {
        userAgent: [
          "GPTBot",
          "ChatGPT-User",
          "OAI-SearchBot",
          "CCBot",
          "ClaudeBot",
          "Claude-Web",
          "PerplexityBot",
          "Google-Extended",
          "Applebot-Extended",
        ],
        allow: [
          "/",
          "/llm",
          "/llms.txt",
          "/.well-known/oauth-protected-resource",
          "/.well-known/oauth-authorization-server",
        ],
        disallow: disallowedPaths,
        crawlDelay: 2,
      },
    ],
    sitemap,
    host,
  }
}
