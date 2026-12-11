import type { Metadata } from "next"
import { createPublicPageMetadata } from "@/lib/metadata/policies"

export const metadata: Metadata = createPublicPageMetadata({
  title: "Política de Cookies | Corretor Studio",
  description:
    "Saiba como o Corretor Studio utiliza cookies para melhorar a experiência, análise de uso e funcionamento da plataforma.",
  canonicalPath: "/cookies",
  keywords: ["política de cookies", "cookies corretor studio", "preferências de cookies"],
})

export default function CookiesLayout({ children }: { children: React.ReactNode }) {
  return children
}
