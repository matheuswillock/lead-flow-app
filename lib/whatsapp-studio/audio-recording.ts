export interface AudioRecordingConfig {
  audioRecordingEnabled: boolean
  audioRecordingTeamIds: string[]
}

export function isAudioRecordingEnabled(config: AudioRecordingConfig, teamId: string): boolean {
  return config.audioRecordingEnabled || config.audioRecordingTeamIds.includes(teamId)
}
