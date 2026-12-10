import ContentSkeleton from "@/components/smoothui/content-skeleton"

export default function WhatsAppStudioLoading() {
  return (
    <div className="space-y-4 p-4 md:p-6">
      <ContentSkeleton loading className="h-14 w-full rounded-xl" />
      <div className="grid gap-4 md:grid-cols-[340px_1fr]">
        <ContentSkeleton loading className="h-[65vh] w-full rounded-xl" />
        <ContentSkeleton loading className="h-[65vh] w-full rounded-xl" />
      </div>
    </div>
  )
}
