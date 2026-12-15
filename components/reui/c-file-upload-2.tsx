"use client"

// Base: @reui/c-file-upload-2 (avatar upload). Adapted: controlled preview and
// validation stay in the caller (type/size checks and crop flow live in the page).

import { UserIcon, Loader2 } from "lucide-react"
import { useFileUpload } from "@/hooks/use-file-upload"
import { cn } from "@/lib/utils"

interface ProfileIconUploadProps {
  previewUrl?: string | null
  isUploading: boolean
  onFileSelect: (file: File) => void
  className?: string
}

export function ProfileIconUpload({
  previewUrl,
  isUploading,
  onFileSelect,
  className,
}: ProfileIconUploadProps) {
  const [
    { isDragging },
    {
      handleDragEnter,
      handleDragLeave,
      handleDragOver,
      handleDrop,
      openFileDialog,
      getInputProps,
    },
  ] = useFileUpload({
    multiple: false,
    onFilesAdded: (addedFiles) => {
      const file = addedFiles[0]?.file
      if (file instanceof File) onFileSelect(file)
    },
  })

  return (
    <div className={cn("flex flex-col items-center gap-4", className)}>
      <div
        role="button"
        tabIndex={isUploading ? -1 : 0}
        aria-disabled={isUploading}
        aria-label="Enviar ícone de perfil"
        onClick={isUploading ? undefined : openFileDialog}
        onKeyDown={(e) => {
          if (!isUploading && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault()
            openFileDialog()
          }
        }}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={cn(
          "group/avatar relative size-24 cursor-pointer overflow-hidden rounded-full border border-dashed transition-colors",
          isDragging
            ? "border-primary bg-primary/5"
            : "border-muted-foreground/25 hover:border-muted-foreground/40",
          previewUrl && "border-solid",
          isUploading && "pointer-events-none opacity-50"
        )}
      >
        <input {...getInputProps()} className="sr-only" />

        {previewUrl ? (
          <img src={previewUrl} alt="Ícone de perfil" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <UserIcon className="size-6 text-muted-foreground" aria-hidden />
          </div>
        )}

        {isUploading && (
          <div className="absolute inset-0 grid place-items-center bg-background/60">
            <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />
          </div>
        )}
      </div>

      <div className="space-y-0.5 text-center">
        <p className="text-sm font-medium">{previewUrl ? "Ícone enviado" : "Enviar ícone"}</p>
        <p className="text-xs text-muted-foreground">PNG, JPG, WebP, GIF até 5MB</p>
      </div>
    </div>
  )
}
