import { Skeleton } from "@/components/reui/skeleton"

export function TeamRegistrationSkeleton() {
  return (
    <div className="flex flex-col gap-8" role="status" aria-label="Abrindo o cadastro">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-4/5" />
        <Skeleton className="h-5 w-full" />
      </div>
      <div className="flex flex-col gap-6">
        {["name", "phone", "email"].map((field) => (
          <div key={field} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
        <Skeleton className="h-11 w-full" />
      </div>
    </div>
  )
}
