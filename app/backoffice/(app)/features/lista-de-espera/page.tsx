"use client"

import { BackofficeFeatureWaitlistProvider } from "./features/context/BackofficeFeatureWaitlistContext"
import { BackofficeFeatureWaitlistContainer } from "./features/container/BackofficeFeatureWaitlistContainer"
import { backofficeFeatureWaitlistService } from "./features/services/BackofficeFeatureWaitlistService"

export default function BackofficeFeatureWaitlistPage() {
  return (
    <BackofficeFeatureWaitlistProvider waitlistService={backofficeFeatureWaitlistService}>
      <BackofficeFeatureWaitlistContainer />
    </BackofficeFeatureWaitlistProvider>
  )
}
