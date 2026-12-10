import { Skeleton } from "@/components/ui/skeleton"

export default function BackofficeMonthlyPixOfferLoading() {
  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-10 w-full max-w-sm" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}
