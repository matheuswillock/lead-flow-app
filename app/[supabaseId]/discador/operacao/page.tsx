import { Suspense } from "react"
import { DialerFeatureGate } from "../features/components/DialerFeatureGate"
import { DialerOperacaoContainer } from "./features/container/DialerOperacaoContainer"
import { DialerOperacaoProvider } from "./features/context/DialerOperacaoContext"
import DialerOperacaoLoading from "./loading"

export default function DialerOperacaoPage() {
  return (
    <DialerFeatureGate>
      <DialerOperacaoProvider>
        <Suspense fallback={<DialerOperacaoLoading />}>
          <DialerOperacaoContainer />
        </Suspense>
      </DialerOperacaoProvider>
    </DialerFeatureGate>
  )
}
