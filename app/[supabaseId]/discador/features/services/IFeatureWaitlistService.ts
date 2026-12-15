import type {
  FeatureWaitlistJoinPayload,
  FeatureWaitlistJoinResult,
  FeatureWaitlistStatusData,
} from "../context/FeatureWaitlistTypes"

export interface IFeatureWaitlistService {
  getStatus(featureSlug: string, teamId: string): Promise<FeatureWaitlistStatusData>
  join(payload: FeatureWaitlistJoinPayload, teamId: string): Promise<FeatureWaitlistJoinResult>
}
