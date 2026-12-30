import { Skeleton } from "@/components/reui/skeleton"

export function DirectorySkeleton() {
  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6" role="status" aria-label="Carregando usuários e times">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-5 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {["active", "requests", "seats"].map((stat) => (
          <Skeleton key={stat} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-11 w-80 max-w-full" />
      <Skeleton className="h-96 rounded-xl" />
    </div>
  )
}
