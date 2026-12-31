import { describe, expect, it } from "bun:test"
import {
  initialVoiceRecorderState,
  voiceRecorderReducer,
} from "./voiceRecorderState"

describe("voiceRecorderReducer", () => {
  it("transita de idle -> requesting -> recording -> processing -> preview -> sending -> idle", () => {
    let state = voiceRecorderReducer(initialVoiceRecorderState, { type: "request" })
    expect(state.status).toBe("requesting")

    state = voiceRecorderReducer(state, { type: "started", at: 1000 })
    expect(state.status).toBe("recording")

    state = voiceRecorderReducer(state, { type: "stopping", intent: "preview" })
    expect(state.status).toBe("processing")
    expect(state.stopIntent).toBe("preview")

    state = voiceRecorderReducer(state, { type: "preview_ready" })
    expect(state.status).toBe("preview")

    state = voiceRecorderReducer(state, { type: "sending_preview" })
    expect(state.status).toBe("sending")

    state = voiceRecorderReducer(state, { type: "finished" })
    expect(state).toEqual(initialVoiceRecorderState)
  })

  it("mantém o áudio em preview quando o envio falha", () => {
    const preview = { status: "preview" as const, startedAt: null, stopIntent: null }
    const sending = voiceRecorderReducer(preview, { type: "sending_preview" })
    const back = voiceRecorderReducer(sending, { type: "send_failed" })
    expect(back.status).toBe("preview")
  })

  it("permite regravar diretamente a partir de preview", () => {
    const preview = { status: "preview" as const, startedAt: null, stopIntent: null }
    const requesting = voiceRecorderReducer(preview, { type: "request" })
    expect(requesting.status).toBe("requesting")
  })
})
