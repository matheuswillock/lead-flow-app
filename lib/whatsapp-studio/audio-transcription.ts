export interface AudioTranscriptionConfig {
  audioTranscriptionEnabled: boolean
  audioTranscriptionTeamIds: string[]
  audioTranscriptionUserIds: string[]
}

export function isAudioTranscriptionEnabledForTeam(
  config: Pick<AudioTranscriptionConfig, "audioTranscriptionEnabled" | "audioTranscriptionTeamIds">,
  teamId: string,
): boolean {
  return config.audioTranscriptionEnabled || config.audioTranscriptionTeamIds.includes(teamId)
}

export function canUserRequestAudioTranscription(
  config: AudioTranscriptionConfig,
  params: { teamId: string; profileId: string },
): boolean {
  if (!isAudioTranscriptionEnabledForTeam(config, params.teamId)) {
    return false
  }
  return config.audioTranscriptionUserIds.includes(params.profileId)
}
