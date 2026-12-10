"use client"

import { BackofficeMonthlyPixOfferContainer } from "./features/container/BackofficeMonthlyPixOfferContainer"
import { BackofficeMonthlyPixOfferProvider } from "./features/context/BackofficeMonthlyPixOfferContext"

export default function BackofficeMonthlyPixOfferPage() {
  return (
    <BackofficeMonthlyPixOfferProvider>
      <BackofficeMonthlyPixOfferContainer />
    </BackofficeMonthlyPixOfferProvider>
  )
}
