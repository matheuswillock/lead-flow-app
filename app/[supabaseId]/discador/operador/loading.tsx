import { Skeleton } from "@/components/reui/skeleton"

export default function DialerOperatorLoading() {
  return (
    <div className="flex w-full flex-col gap-6 px-4 py-6 md:px-8">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-full max-w-lg" />
      </div>
      <Skeleton className="h-16 w-full rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-12">
        <Skeleton className="h-72 w-full rounded-xl lg:col-span-5" />
        <Skeleton className="h-72 w-full rounded-xl lg:col-span-7" />
      </div>
    </div>
  )
}
