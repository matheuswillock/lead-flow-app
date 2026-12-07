import { cacheLife, cacheTag } from "next/cache";
import { cacheTags } from "@/lib/cache/cacheTags";
import { Output } from "@/lib/output";
import {
  backofficeOperationalAccessService,
} from "@/app/api/services/backofficeOperationalAccess/BackofficeOperationalAccessService";
import type { IBackofficeOperationalAccessService } from "@/app/api/services/backofficeOperationalAccess/IBackofficeOperationalAccessService";

async function resolveCachedOperationalAccess(profileId: string, teamId: string | null) {
  "use cache";
  cacheTag(cacheTags.operationalAccess(profileId, teamId));
  cacheLife({ revalidate: 60 });

  return backofficeOperationalAccessService.resolveOperationalAccess(profileId, teamId);
}

export class MeOperationalAccessUseCase {
  constructor(
    private readonly service: IBackofficeOperationalAccessService = backofficeOperationalAccessService
  ) {}

  async resolve(profileId: string, teamId: string | null): Promise<Output> {
    try {
      const result =
        this.service === backofficeOperationalAccessService
          ? await resolveCachedOperationalAccess(profileId, teamId)
          : await this.service.resolveOperationalAccess(profileId, teamId);
      return new Output(true, [], [], result);
    } catch (error) {
      console.error("[MeOperationalAccessUseCase][resolve]", error);
      return new Output(false, [], ["Erro ao resolver acessos operacionais"], null);
    }
  }
}

export const meOperationalAccessUseCase = new MeOperationalAccessUseCase();
