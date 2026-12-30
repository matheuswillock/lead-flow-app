import { BackofficeStudioMeetProvider } from "./features/context/BackofficeStudioMeetContext"
import { BackofficeStudioMeetContainer } from "./features/container/BackofficeStudioMeetContainer"

export default function BackofficeStudioMeetPage() {
  return (
    <BackofficeStudioMeetProvider>
      <BackofficeStudioMeetContainer />
    </BackofficeStudioMeetProvider>
  )
}
