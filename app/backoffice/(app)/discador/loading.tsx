import { Skeleton } from "@/components/reui/skeleton"

export default function BackofficeDialerLoading() {
  return (
    <div className="flex w-full flex-col gap-6 px-4 py-6 md:px-8">
      <Skeleton className="h-8 w-72" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}
