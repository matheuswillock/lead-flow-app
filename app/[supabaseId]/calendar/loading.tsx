import { Skeleton } from "@/components/reui/skeleton"

export default function Loading() {
  return (
    <div className="flex min-h-0 h-full w-full max-w-full flex-1 flex-col gap-4 overflow-x-hidden p-3 sm:p-4">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-center gap-3.5">
            <Skeleton className="size-11 rounded-lg" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3.5 w-36" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-9 w-24 rounded-lg" />
            <Skeleton className="h-9 w-36 rounded-lg" />
            <Skeleton className="h-9 w-36 rounded-lg" />
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-3 border-t border-border p-4">
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 7 }).map((_, idx) => (
              <Skeleton key={idx} className="h-6 w-full rounded-md" />
            ))}
          </div>
          <div className="grid flex-1 grid-cols-7 gap-2">
            {Array.from({ length: 35 }).map((_, idx) => (
              <Skeleton key={idx} className="h-24 w-full rounded-md" />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
