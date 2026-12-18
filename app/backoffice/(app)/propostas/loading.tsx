import { Skeleton } from "@/components/reui/skeleton"

export default function BackofficeProposalsLoading() {
  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-80 w-full" />
    </div>
  )
}
