import { BackofficeWhatsAppStudioProvider } from "./features/context/BackofficeWhatsAppStudioContext"
import { BackofficeWhatsAppStudioContainer } from "./features/container/BackofficeWhatsAppStudioContainer"

export default function BackofficeWhatsAppStudioPage() {
  return (
    <BackofficeWhatsAppStudioProvider>
      <BackofficeWhatsAppStudioContainer />
    </BackofficeWhatsAppStudioProvider>
  )
}
