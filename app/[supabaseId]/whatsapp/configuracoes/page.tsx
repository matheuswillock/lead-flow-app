"use client"

import { WhatsAppStudioProvider } from "../features/context/WhatsAppStudioContext"
import { WhatsAppSettingsContainer } from "./features/container/WhatsAppSettingsContainer"

export default function WhatsAppSettingsPage() {
  return (
    <WhatsAppStudioProvider>
      <WhatsAppSettingsContainer />
    </WhatsAppStudioProvider>
  )
}
