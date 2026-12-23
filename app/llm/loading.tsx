import { Skeleton } from "@/components/reui/skeleton"

export default function LlmDiscoveryLoading() {
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-12">
      <Skeleton className="h-10 w-80" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-48 w-full" />
    </main>
  )
}
