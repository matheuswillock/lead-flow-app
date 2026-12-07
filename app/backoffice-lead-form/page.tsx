import { Suspense } from "react"
import { BackofficePublicLeadFormProvider } from "./features/context/BackofficePublicLeadFormContext"
import { BackofficePublicLeadFormContainer } from "./features/container/BackofficePublicLeadFormContainer"
import Loading from "./loading"

export default function BackofficeLeadFormPage() {
  return (
    <Suspense fallback={<Loading />}>
      <BackofficePublicLeadFormProvider>
        <BackofficePublicLeadFormContainer />
      </BackofficePublicLeadFormProvider>
    </Suspense>
  )
}
