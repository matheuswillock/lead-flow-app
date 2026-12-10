import ContentSkeleton from "@/components/smoothui/content-skeleton"

export default function WhatsAppSettingsLoading() {
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 md:p-6">
      <ContentSkeleton loading className="h-12 w-64 rounded-xl" />
      <ContentSkeleton loading className="h-72 w-full rounded-2xl" />
    </div>
  )
}
