"use client"

import { useMemo } from "react"
import Link from "next/link"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import { useBackofficeUser } from "@/app/backoffice/context/BackofficeUserContext"
import { BackofficeCrmProvider } from "./features/context/BackofficeCrmContext"
import { BackofficeCrmContainer } from "./features/container/BackofficeCrmContainer"
import { BackofficeCrmService } from "./features/services/BackofficeCrmService"

export default function BackofficeCrmPage() {
  const service = useMemo(() => new BackofficeCrmService(), [])
  const { user } = useBackofficeUser()
  // Mesma fonte do CRM (canManage no contexto): operador não gerencia.
  const canManage = !user?.isOperator

  return (
    <BackofficeCrmProvider service={service}>
      {canManage ? (
        <div className="flex justify-end px-4 pt-4 md:px-6">
          <Button asChild variant="outline" className="max-lg:h-11">
            <Link href="/backoffice/crm/leads-excluidos">
              <Trash2 data-icon="inline-start" aria-hidden="true" />
              Leads excluídos
            </Link>
          </Button>
        </div>
      ) : null}
      <BackofficeCrmContainer />
    </BackofficeCrmProvider>
  )
}
