import { Skeleton } from "@/components/reui/skeleton"
import { Separator } from "@/components/reui/separator"

export default function DiscadorLoading() {
  return (
    <div className="flex w-full flex-col gap-6 px-4 py-6 md:px-8">
      <div className="space-y-2">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>

      <Separator />

      <div className="grid gap-10 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-10 w-52" />
        </div>

        <div className="space-y-4 lg:col-span-5 lg:border-l lg:border-border lg:pl-8">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  )
}
