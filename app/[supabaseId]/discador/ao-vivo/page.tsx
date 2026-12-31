import { Suspense } from "react"
import { DialerAoVivoContainer } from "./features/container/DialerAoVivoContainer"
import { DialerAoVivoProvider } from "./features/context/DialerAoVivoContext"
import DialerAoVivoLoading from "./loading"

export default function DialerAoVivoPage() {
  return (
    <DialerAoVivoProvider>
      <Suspense fallback={<DialerAoVivoLoading />}>
        <DialerAoVivoContainer />
      </Suspense>
    </DialerAoVivoProvider>
  )
}
