import { Suspense } from "react"
import { DialerOperacaoContainer } from "./features/container/DialerOperacaoContainer"
import { DialerOperacaoProvider } from "./features/context/DialerOperacaoContext"
import DialerOperacaoLoading from "./loading"

export default function DialerOperacaoPage() {
  return (
    <DialerOperacaoProvider>
      <Suspense fallback={<DialerOperacaoLoading />}>
        <DialerOperacaoContainer />
      </Suspense>
    </DialerOperacaoProvider>
  )
}
