/** Apaga arquivos de um bucket. Lança erro quando o armazenamento falha; arquivo inexistente não é erro. */
export interface ILeadFileStorage {
  remove(bucket: string, paths: string[]): Promise<void>
}
