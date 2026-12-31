import { Skeleton } from "@/components/reui/skeleton";

export default function Loading() {
  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" aria-busy="true" aria-label="Carregando leads excluídos">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-9 min-w-64 flex-1" />
        <Skeleton className="hidden h-9 w-40 md:block" />
        <Skeleton className="hidden h-9 w-40 md:block" />
        <Skeleton className="h-11 w-28 md:hidden" />
      </div>
      <div className="hidden flex-col gap-2 md:flex">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
      <div className="flex flex-col gap-2 md:hidden">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-28 w-full" />
        ))}
      </div>
    </div>
  );
}
