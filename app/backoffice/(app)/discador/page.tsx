import { Suspense } from "react"
import { BackofficeDialerContainer } from "./features/container/BackofficeDialerContainer"
import { BackofficeDialerProvider } from "./features/context/BackofficeDialerContext"
import BackofficeDialerLoading from "./loading"

export default function BackofficeDialerPage() {
  return (
    <BackofficeDialerProvider>
      <Suspense fallback={<BackofficeDialerLoading />}>
        <BackofficeDialerContainer />
      </Suspense>
    </BackofficeDialerProvider>
  )
}
