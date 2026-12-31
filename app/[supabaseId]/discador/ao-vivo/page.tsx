import { Suspense } from "react"
import { DialerFeatureGate } from "../features/components/DialerFeatureGate"
import { DialerAoVivoContainer } from "./features/container/DialerAoVivoContainer"
import { DialerAoVivoProvider } from "./features/context/DialerAoVivoContext"
import DialerAoVivoLoading from "./loading"

export default function DialerAoVivoPage() {
  return (
    <DialerFeatureGate>
      <DialerAoVivoProvider>
        <Suspense fallback={<DialerAoVivoLoading />}>
          <DialerAoVivoContainer />
        </Suspense>
      </DialerAoVivoProvider>
    </DialerFeatureGate>
  )
}
