import { PublicStudioMeetContainer } from "./features/container/PublicStudioMeetContainer"

export default async function PublicStudioMeetPage({
  params,
}: {
  params: Promise<{ code: string }>
}) {
  const { code } = await params
  return <PublicStudioMeetContainer code={code} />
}
