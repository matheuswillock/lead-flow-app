import { Skeleton } from "@/components/reui/skeleton"

export default function DialerDesempenhoLoading() {
  return (
    <div className="flex w-full flex-col gap-6 px-4 py-6 md:px-8">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-11 w-96" />
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  )
}
