import { Skeleton } from "@/components/reui/skeleton"

export default function BackofficeNotificacoesVendasLoading() {
  return (
    <div className="flex w-full flex-col gap-4 p-4">
      <Skeleton className="h-8 w-72" />
      <Skeleton className="h-44 w-full" />
      <Skeleton className="h-80 w-full" />
    </div>
  )
}
