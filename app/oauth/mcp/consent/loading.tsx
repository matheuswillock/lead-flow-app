import { Skeleton } from "@/components/ui/skeleton"

export default function OAuthConsentLoading() {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-lg space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-44 w-full" />
      </div>
    </main>
  )
}
