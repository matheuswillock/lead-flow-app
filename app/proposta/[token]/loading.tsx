import { Skeleton } from "@/components/reui/skeleton"

export default function Loading() {
  return (
    <main className="landing-page min-h-dvh bg-background" aria-busy="true" aria-label="Carregando proposta">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-20 sm:px-8 lg:px-10">
        <Skeleton className="h-5 w-64" />
        <Skeleton className="h-16 w-full max-w-3xl" />
        <Skeleton className="h-6 w-full max-w-xl" />
        <Skeleton className="h-12 w-72 rounded-2xl" />
      </div>
    </main>
  )
}
