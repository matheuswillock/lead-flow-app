import { Suspense } from "react"
import { DialerDesempenhoContainer } from "./features/container/DialerDesempenhoContainer"
import { DialerDesempenhoProvider } from "./features/context/DialerDesempenhoContext"
import DialerDesempenhoLoading from "./loading"

export default function DialerDesempenhoPage() {
  return (
    <DialerDesempenhoProvider>
      <Suspense fallback={<DialerDesempenhoLoading />}>
        <DialerDesempenhoContainer />
      </Suspense>
    </DialerDesempenhoProvider>
  )
}
