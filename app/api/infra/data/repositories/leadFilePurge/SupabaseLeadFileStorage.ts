import { createSupabaseAdmin } from "@/lib/supabase/server"
import type { ILeadFileStorage } from "./ILeadFileStorage"

const REMOVE_CHUNK_SIZE = 100

class SupabaseLeadFileStorage implements ILeadFileStorage {
  async remove(bucket: string, paths: string[]): Promise<void> {
    if (paths.length === 0) return
    const client = createSupabaseAdmin()
    if (!client) throw new Error("Credenciais administrativas do Supabase não configuradas")
    for (let index = 0; index < paths.length; index += REMOVE_CHUNK_SIZE) {
      const { error } = await client.storage.from(bucket).remove(paths.slice(index, index + REMOVE_CHUNK_SIZE))
      if (error) throw new Error(`Falha ao apagar arquivos de ${bucket}: ${error.message}`)
    }
  }
}

export const leadFileStorage: ILeadFileStorage = new SupabaseLeadFileStorage()
