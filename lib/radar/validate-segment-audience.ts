import { prisma } from "@/app/api/infra/data/prisma"
import { teamRadarSegmentRepository } from "@/app/api/infra/data/repositories/radar/TeamRadarSegmentRepository"
import { isRadarSegmentSlug } from "@/lib/radar/segment-config"
import {
  CUSTOM_RADAR_SEGMENT_PREFIX,
  parseCampaignRadarSegmentSlug,
} from "@/lib/radar/segment-audience"

/**
 * Um `radarSegmentSlug` de campanha é válido quando é um slug fixo de sistema,
 * um `TeamRadarSegment` ativo do time (C4), ou um slug `campaign:{id}` cuja
 * campanha pertence ao time.
 */
export async function isValidRadarSegmentAudience(teamId: string, value: string): Promise<boolean> {
  if (isRadarSegmentSlug(value)) return true

  if (value.startsWith(CUSTOM_RADAR_SEGMENT_PREFIX)) {
    const segmentId = value.slice(CUSTOM_RADAR_SEGMENT_PREFIX.length)
    const segment = await teamRadarSegmentRepository.findById(teamId, segmentId)
    return Boolean(segment?.isActive)
  }

  const campaignId = parseCampaignRadarSegmentSlug(value)
  if (campaignId) {
    const campaign = await prisma.emailCampaign.findFirst({
      where: { id: campaignId, teamId },
      select: { id: true },
    })
    return campaign !== null
  }

  return false
}
