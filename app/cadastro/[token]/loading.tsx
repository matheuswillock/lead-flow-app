import { TeamRegistrationShell } from "./features/container/TeamRegistrationShell"
import { TeamRegistrationSkeleton } from "./features/container/TeamRegistrationSkeleton"

export default function TeamRegistrationLoading() {
  return (
    <TeamRegistrationShell>
      <TeamRegistrationSkeleton />
    </TeamRegistrationShell>
  )
}
