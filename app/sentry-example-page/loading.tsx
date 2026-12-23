import { Skeleton } from "@/components/reui/skeleton"

export default function SentryExamplePageLoading() {
  return (
    <div className="flex flex-col gap-4 p-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-40 w-full max-w-xl" />
    </div>
  )
}
