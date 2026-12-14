import type { Metadata } from "next"
import { createPublicPageMetadata } from "@/lib/metadata/policies"

export const metadata: Metadata = createPublicPageMetadata({
  title: "Política de Privacidade | Corretor Studio",
  description:
    "Conheça como o Corretor Studio coleta, utiliza e protege dados pessoais na plataforma de gestão de leads para corretores de saúde.",
  canonicalPath: "/privacy-policy",
  keywords: ["política de privacidade", "lgpd corretor studio", "dados pessoais corretor studio"],
})

export default function PrivacyPolicyLayout({ children }: { children: React.ReactNode }) {
  return children
}
