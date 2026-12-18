"use client"

import { useEffect, useMemo, useState } from "react"
import { Bot, Calculator, CalendarDays, Search } from "lucide-react"
import { useTeamContext } from "@/app/context/TeamContext"
import { Badge } from "@/components/reui/badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/reui/dialog"

export const WHATS_NEW_VERSION = "v2"

type TeamRole = "manager" | "backoffice" | "operator"

interface WhatsNewModalProps {
  supabaseId: string
  enabled?: boolean
}

interface WhatsNewItem {
  id: string
  title: string
  description: string
  roles: TeamRole[]
  icon: React.ComponentType<{ className?: string }>
}

const WHATS_NEW_ITEMS: WhatsNewItem[] = [
  {
    id: "studio-mcp",
    title: "Corretor Studio MCP (Beta)",
    description:
      "Conecte Gemini (Antigravity), Claude, ChatGPT e Cursor ao seu time via OAuth 2.1 para consultar leads, agenda e simular planos por IA.",
    roles: ["manager", "backoffice", "operator"],
    icon: Bot,
  },
  {
    id: "plan-simulator-lead-quotes",
    title: "Simulador com Cotação no Lead",
    description:
      "Envie simulações de planos diretamente para o lead e acompanhe o histórico na nova aba Cotações e no feed de atividades.",
    roles: ["manager", "backoffice", "operator"],
    icon: Calculator,
  },
  {
    id: "calendar-redesign",
    title: "Novo Calendário de Agendamentos",
    description:
      "Visualize e gerencie seus agendamentos e horários em uma agenda remodelada, mais limpa e rápida no dia a dia.",
    roles: ["manager", "backoffice", "operator"],
    icon: CalendarDays,
  },
  {
    id: "smart-lead-search",
    title: "Busca Inteligente de Leads",
    description:
      "Encontre leads rapidamente por nome, telefone, e-mail, código ou CNPJ/dígitos em todas as buscas do CRM.",
    roles: ["manager", "backoffice", "operator"],
    icon: Search,
  },
]

function getSeenStorageKey(supabaseId: string) {
  return `whats-new:seen:${WHATS_NEW_VERSION}:${supabaseId}`
}

export function WhatsNewModal({ supabaseId, enabled = true }: WhatsNewModalProps) {
  const { activeRole } = useTeamContext()
  const [open, setOpen] = useState(false)

  const visibleItems = useMemo(() => {
    if (!activeRole) return []
    return WHATS_NEW_ITEMS.filter((item) => item.roles.includes(activeRole))
  }, [activeRole])

  useEffect(() => {
    if (!enabled) return
    if (!activeRole) return
    if (visibleItems.length === 0) return
    if (typeof window === "undefined") return

    const key = getSeenStorageKey(supabaseId)
    const hasSeen = window.localStorage.getItem(key) === "true"
    if (!hasSeen) {
      setOpen(true)
    }
  }, [enabled, activeRole, supabaseId, visibleItems.length])

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && typeof window !== "undefined") {
      window.localStorage.setItem(getSeenStorageKey(supabaseId), "true")
    }
    setOpen(nextOpen)
  }

  if (!enabled || !activeRole || visibleItems.length === 0) {
    return null
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-h-[90vh] flex flex-col sm:max-w-2xl"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader className="pr-6">
          <DialogTitle>🚀 Novidades no Corretor Studio</DialogTitle>
          <DialogDescription>
            Tem recurso novo no ar para acelerar sua rotina. Dê uma olhada no que já está disponível para você.
          </DialogDescription>
        </DialogHeader>
        <div className="dialog-scrollbar flex flex-1 flex-col gap-3 overflow-y-auto pr-1">
          {visibleItems.map((item) => (
            <article key={item.id} className="rounded-lg border border-border bg-card p-4 text-card-foreground">
              <div className="flex items-start gap-3">
                <div className="rounded-md border border-border bg-muted/40 p-2">
                  <item.icon className="size-4 text-primary" />
                </div>
                <div className="flex flex-1 flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold">{item.title}</h3>
                    {item.roles.includes("operator") ? (
                      <Badge variant="secondary">Para todos</Badge>
                    ) : (
                      <Badge variant="secondary">Managers e backoffices</Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{item.description}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
