export interface AudioRecordingConfig {
  audioRecordingEnabled: boolean
  audioRecordingTeamIds: string[]
}

export interface AudioRecordingOptions {
  hasWhatsAppBetaAccess?: boolean
}

export function isAudioRecordingEnabled(
  config: AudioRecordingConfig,
  teamId: string,
  options?: AudioRecordingOptions,
): boolean {
  return (
    config.audioRecordingEnabled ||
    config.audioRecordingTeamIds.includes(teamId) ||
    Boolean(options?.hasWhatsAppBetaAccess)
  )
}
