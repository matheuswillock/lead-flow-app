import { Suspense } from "react"
import { DialerFeatureGate } from "../features/components/DialerFeatureGate"
import { DialerDesempenhoContainer } from "./features/container/DialerDesempenhoContainer"
import { DialerDesempenhoProvider } from "./features/context/DialerDesempenhoContext"
import DialerDesempenhoLoading from "./loading"

export default function DialerDesempenhoPage() {
  return (
    <DialerFeatureGate>
      <DialerDesempenhoProvider>
        <Suspense fallback={<DialerDesempenhoLoading />}>
          <DialerDesempenhoContainer />
        </Suspense>
      </DialerDesempenhoProvider>
    </DialerFeatureGate>
  )
}
