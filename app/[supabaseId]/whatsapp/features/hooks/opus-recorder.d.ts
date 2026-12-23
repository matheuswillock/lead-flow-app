// Tipos mínimos do `opus-recorder` (UMD, sem tipos publicados): só o que o gravador usa.
declare module "opus-recorder" {
  interface OpusRecorderConfig {
    encoderPath: string
    encoderApplication?: 2048 | 2049 | 2051
    encoderSampleRate?: 8000 | 12000 | 16000 | 24000 | 48000
    numberOfChannels?: 1 | 2
    streamPages?: boolean
    mediaTrackConstraints?: boolean | MediaTrackConstraints
  }

  class Recorder {
    static isRecordingSupported(): boolean
    constructor(config: OpusRecorderConfig)
    ondataavailable: (data: Uint8Array) => void
    start(): Promise<void>
    stop(): Promise<void>
    close(): Promise<void>
  }

  export default Recorder
}
