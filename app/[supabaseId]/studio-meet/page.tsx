import { StudioMeetWorkspaceProvider } from "./features/context/StudioMeetWorkspaceContext"
import { StudioMeetWorkspaceContainer } from "./features/container/StudioMeetWorkspaceContainer"

export default function StudioMeetWorkspacePage() {
  return (
    <StudioMeetWorkspaceProvider>
      <StudioMeetWorkspaceContainer />
    </StudioMeetWorkspaceProvider>
  )
}
