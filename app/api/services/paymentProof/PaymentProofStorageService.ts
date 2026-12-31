import { STORAGE_BUCKETS, SupabaseStorageService } from "@/lib/supabase/storage"
import type { IPaymentProofStorageService, PaymentProofUpload } from "./IPaymentProofStorageService"

const DOWNLOAD_URL_TTL_SECONDS = 60

/** A extensão vem do tipo já validado, nunca do nome enviado pelo navegador. */
const FILE_NAME_BY_TYPE: Record<string, string> = {
  "application/pdf": "comprovante.pdf",
  "image/jpeg": "comprovante.jpg",
  "image/png": "comprovante.png",
  "image/webp": "comprovante.webp",
}

export class PaymentProofStorageService implements IPaymentProofStorageService {
  async upload(masterProfileId: string, file: File): Promise<PaymentProofUpload> {
    const originalName = FILE_NAME_BY_TYPE[file.type]
    if (!originalName) return { success: false, error: "Tipo de comprovante não permitido" }
    const result = await SupabaseStorageService.uploadFile(
      file,
      STORAGE_BUCKETS.PAYMENT_PROOFS,
      masterProfileId,
      originalName,
      "comprovante"
    )
    if (!result.success || !result.fileId) {
      return { success: false, error: result.error ?? "Erro ao enviar o comprovante" }
    }
    return { success: true, fileName: result.fileId.slice(masterProfileId.length + 1) }
  }

  async delete(masterProfileId: string, fileName: string): Promise<void> {
    await SupabaseStorageService.deleteFile(`${masterProfileId}/${fileName}`, STORAGE_BUCKETS.PAYMENT_PROOFS)
  }

  async createDownloadUrl(masterProfileId: string, fileName: string): Promise<string | null> {
    const result = await SupabaseStorageService.createSignedUrl(
      `${masterProfileId}/${fileName}`,
      STORAGE_BUCKETS.PAYMENT_PROOFS,
      DOWNLOAD_URL_TTL_SECONDS
    )
    return result.success ? (result.signedUrl ?? null) : null
  }
}

export const paymentProofStorageService = new PaymentProofStorageService()
