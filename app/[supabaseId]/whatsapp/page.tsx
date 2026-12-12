"use client"

import { WhatsAppStudioProvider } from "./features/context/WhatsAppStudioContext"
import { WhatsAppStudioContainer } from "./features/container/WhatsAppStudioContainer"

export default function WhatsAppStudioPage() {
  return (
    <WhatsAppStudioProvider>
      <WhatsAppStudioContainer />
    </WhatsAppStudioProvider>
  )
}
