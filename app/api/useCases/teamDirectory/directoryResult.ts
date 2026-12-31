import type { DirectoryActor } from "@/app/api/services/teamDirectory/TeamDirectoryScopeService"
import { Output } from "@/lib/output"

export type { DirectoryActor }

export type DirectoryResult<T = null> = {
  output: Output
  status: number
  /** Conteúdo tipado de `output.result`, nulo quando a operação falhou. */
  data: T | null
  /** Times cujos dados mudaram: a rota limpa o cache deles. */
  changedTeamIds: string[]
}

export function directorySuccess<T>(data: T, output: Output, changedTeamIds: string[] = []): DirectoryResult<T> {
  return { output, status: 200, data, changedTeamIds }
}

export function directoryFailure<T = null>(status: number, message: string): DirectoryResult<T> {
  return { output: new Output(false, [], [message], null), status, data: null, changedTeamIds: [] }
}
