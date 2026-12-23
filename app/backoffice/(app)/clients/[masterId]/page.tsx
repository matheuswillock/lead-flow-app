"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import { useBackofficeUser } from "@/app/backoffice/context/BackofficeUserContext"
import { BackofficeClientDetailsProvider } from "./features/context/BackofficeClientDetailsContext"
import { BackofficeClientDetailsContainer } from "./features/container/BackofficeClientDetailsContainer"
import { BackofficeClientDetailsService } from "./features/services/BackofficeClientDetailsService"

const detailsService = new BackofficeClientDetailsService()

export default function BackofficeClientDetailsPage() {
  const params = useParams()
  const masterId = params.masterId as string
  const { user } = useBackofficeUser()
  // Mesma fonte do CRM: operador não gerencia; a API responde 403 para ele.
  const canManage = !user?.isOperator

  return (
    <BackofficeClientDetailsProvider masterId={masterId} service={detailsService}>
      {canManage ? (
        <div className="flex justify-end px-4 pt-4 md:px-6">
          <Button asChild variant="outline" className="max-lg:h-11">
            <Link href={`/backoffice/clients/${masterId}/leads-excluidos`}>
              <Trash2 data-icon="inline-start" aria-hidden="true" />
              Leads excluídos
            </Link>
          </Button>
        </div>
      ) : null}
      <BackofficeClientDetailsContainer />
    </BackofficeClientDetailsProvider>
  )
}
