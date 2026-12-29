export type PaymentProofUpload =
  | { readonly success: true; readonly fileName: string }
  | { readonly success: false; readonly error: string }

/** Comprovantes de pagamento externo, guardados por cliente num bucket privado. */
export interface IPaymentProofStorageService {
  upload(masterProfileId: string, file: File): Promise<PaymentProofUpload>
  delete(masterProfileId: string, fileName: string): Promise<void>
  /** Link temporário para o arquivo; `null` quando ele não existe. */
  createDownloadUrl(masterProfileId: string, fileName: string): Promise<string | null>
}
