"use client"

import { useMemo } from "react"
import { BackofficeEventNotifierContainer } from "./features/container/BackofficeEventNotifierContainer"
import { BackofficeEventNotifierProvider } from "./features/context/BackofficeEventNotifierContext"
import { BackofficeEventNotifierService } from "./features/services/BackofficeEventNotifierService"

export default function BackofficeNotificacoesVendasPage() {
  const service = useMemo(() => new BackofficeEventNotifierService(), [])

  return (
    <BackofficeEventNotifierProvider service={service}>
      <BackofficeEventNotifierContainer />
    </BackofficeEventNotifierProvider>
  )
}
