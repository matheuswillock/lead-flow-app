import { describe, expect, it } from "bun:test"
import {
  createRecordingStartGuard,
  loadOpusRecorderIfCurrent,
} from "./voiceRecorderState"

describe("createRecordingStartGuard", () => {
  it("invalidates a pending start when recording is cancelled", () => {
    const guard = createRecordingStartGuard()
    const pendingStart = guard.begin()

    guard.cancel()

    expect(guard.isCurrent(pendingStart)).toBe(false)
  })

  it("keeps a newer recording start current after cancelling an older one", () => {
    const guard = createRecordingStartGuard()
    const oldStart = guard.begin()
    guard.cancel()
    const newStart = guard.begin()

    expect(guard.isCurrent(oldStart)).toBe(false)
    expect(guard.isCurrent(newStart)).toBe(true)
  })

  it("does not return the recorder module when its import resolves after cancellation", async () => {
    const guard = createRecordingStartGuard()
    const pendingStart = guard.begin()
    let resolveImport!: (module: typeof import("opus-recorder")) => void
    const importPromise = new Promise<typeof import("opus-recorder")>((resolve) => {
      resolveImport = resolve
    })
    const result = loadOpusRecorderIfCurrent(
      () => importPromise,
      () => guard.isCurrent(pendingStart),
    )

    guard.cancel()
    resolveImport({ default: class {} } as unknown as typeof import("opus-recorder"))

    expect(await result).toBeNull()
  })
})
