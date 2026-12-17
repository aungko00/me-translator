'use client'

const INPUT_TARGET_SAMPLE_RATE = 16000
const OUTPUT_SAMPLE_RATE = 24000

export function computeRmsLevel(frame: Float32Array): number {
  if (!frame.length) return 0
  let sumSq = 0
  for (let i = 0; i < frame.length; i++) {
    sumSq += frame[i] * frame[i]
  }
  const rms = Math.sqrt(sumSq / frame.length)
  return Math.min(1, rms * 8)
}

function uint8ToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000
  const parts: string[] = []
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length))
    parts.push(String.fromCharCode(...slice))
  }
  return btoa(parts.join(''))
}

/**
 * Resample Float32 audio frames into 16kHz 16-bit little-endian PCM base64
 * for Gemini Live API (`audio/pcm;rate=16000`).
 */
export function encodePcm16kBase64(
  chunks: Float32Array[],
  inputSampleRate: number
): string | null {
  if (!chunks.length || !inputSampleRate) return null

  let totalLen = 0
  for (let i = 0; i < chunks.length; i++) {
    totalLen += chunks[i].length
  }
  if (totalLen === 0) return null

  const merged = new Float32Array(totalLen)
  let offset = 0
  for (let i = 0; i < chunks.length; i++) {
    merged.set(chunks[i], offset)
    offset += chunks[i].length
  }

  let samples = merged
  if (inputSampleRate !== INPUT_TARGET_SAMPLE_RATE) {
    const ratio = inputSampleRate / INPUT_TARGET_SAMPLE_RATE
    const newLen = Math.max(1, Math.floor(merged.length / ratio))
    const resampled = new Float32Array(newLen)
    for (let i = 0; i < newLen; i++) {
      const pos = i * ratio
      const idx = Math.floor(pos)
      const frac = pos - idx
      const s0 = merged[idx] ?? 0
      const s1 = merged[Math.min(idx + 1, merged.length - 1)] ?? s0
      resampled[i] = s0 + (s1 - s0) * frac
    }
    samples = resampled
  }

  const buffer = new ArrayBuffer(samples.length * 2)
  const view = new DataView(buffer)
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(
      i * 2,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true
    )
  }

  return uint8ToBase64(new Uint8Array(buffer))
}

/**
 * Resample Float32 audio frames into a 24kHz 16-bit mono RIFF/WAVE base64 payload
 * for Gemini multimodal voice evaluation & voice replication.
 */
export function encodeWav24kBase64(
  chunks: Float32Array[],
  inputSampleRate: number
): { wavBase64: string; durationSec: number } | null {
  if (!chunks.length || !inputSampleRate) return null

  let totalLen = 0
  for (let i = 0; i < chunks.length; i++) {
    totalLen += chunks[i].length
  }
  if (totalLen === 0) return null

  const merged = new Float32Array(totalLen)
  let offset = 0
  for (let i = 0; i < chunks.length; i++) {
    merged.set(chunks[i], offset)
    offset += chunks[i].length
  }

  let samples = merged
  if (inputSampleRate !== OUTPUT_SAMPLE_RATE) {
    const ratio = inputSampleRate / OUTPUT_SAMPLE_RATE
    const newLen = Math.max(1, Math.floor(merged.length / ratio))
    const resampled = new Float32Array(newLen)
    for (let i = 0; i < newLen; i++) {
      const pos = i * ratio
      const idx = Math.floor(pos)
      const frac = pos - idx
      const s0 = merged[idx] ?? 0
      const s1 = merged[Math.min(idx + 1, merged.length - 1)] ?? s0
      resampled[i] = s0 + (s1 - s0) * frac
    }
    samples = resampled
  }

  const pcmBytes = samples.length * 2
  const buffer = new ArrayBuffer(44 + pcmBytes)
  const view = new DataView(buffer)

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos + i, str.charCodeAt(i))
    }
  }

  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + pcmBytes, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, OUTPUT_SAMPLE_RATE, true)
  view.setUint32(28, OUTPUT_SAMPLE_RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeStr(36, 'data')
  view.setUint32(40, pcmBytes, true)

  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(
      44 + i * 2,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true
    )
  }

  return {
    wavBase64: uint8ToBase64(new Uint8Array(buffer)),
    durationSec: Number((samples.length / OUTPUT_SAMPLE_RATE).toFixed(2)),
  }
}

/**
 * Decode 24kHz 16-bit little-endian PCM base64 into Float32 samples
 * (never uses AudioContext.decodeAudioData on raw PCM streams).
 */
export function decodePcm24kBase64(base64: string): Float32Array | null {
  if (!base64) return null
  try {
    const binary = atob(base64)
    const sampleCount = Math.floor(binary.length / 2)
    if (sampleCount <= 0) return null

    const out = new Float32Array(sampleCount)
    for (let i = 0; i < sampleCount; i++) {
      const lo = binary.charCodeAt(i * 2)
      const hi = binary.charCodeAt(i * 2 + 1)
      let int16 = (hi << 8) | lo
      if (int16 >= 0x8000) int16 -= 0x10000
      out[i] = int16 / 0x8000
    }
    return out
  } catch {
    return null
  }
}

/**
 * Capture a downscaled JPEG frame (base64 without data-URL prefix) from a HTMLVideoElement.
 * Respects <= 1 FPS streaming guidance for Gemini 4 Live.
 */
export function captureVideoFrameJpegBase64(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  maxWidth = 640
): string | null {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    return null
  }
  const scale = Math.min(1, maxWidth / video.videoWidth)
  const w = Math.max(1, Math.round(video.videoWidth * scale))
  const h = Math.max(1, Math.round(video.videoHeight * scale))
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h

  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(video, 0, 0, w, h)
  const dataUrl = canvas.toDataURL('image/jpeg', 0.72)
  const commaIdx = dataUrl.indexOf(',')
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : null
}

/**
 * Gapless 24kHz PCM player for Gemini Live API output chunks.
 * Uses `nextStartTime` scheduling (`AudioBufferSourceNode.start(nextStartTime)`),
 * supports instant interruption queue clearing, and volume gain control.
 */
export class GeminiLivePcmPlayer {
  private ctx: AudioContext | null = null
  private gainNode: GainNode | null = null
  private activeSources = new Set<AudioBufferSourceNode>()
  private nextStartTime = 0
  private volume = 1.0
  private muted = false
  private onSpeakingChange?: (speaking: boolean) => void

  constructor(onSpeakingChange?: (speaking: boolean) => void) {
    this.onSpeakingChange = onSpeakingChange
  }

  ensureReady(): AudioContext | null {
    if (typeof window === 'undefined') return null
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null

    if (!this.ctx || this.ctx.state === 'closed') {
      try {
        this.ctx = new AudioCtx({ sampleRate: OUTPUT_SAMPLE_RATE })
      } catch {
        this.ctx = new AudioCtx()
      }
      this.gainNode = this.ctx.createGain()
      this.gainNode.gain.value = this.muted ? 0 : this.volume
      this.gainNode.connect(this.ctx.destination)
      this.nextStartTime = 0
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  setVolume(volume: number) {
    this.volume = Math.max(0, Math.min(1.5, Number.isFinite(volume) ? volume : 1.0))
    this.applyGain()
  }

  setMuted(muted: boolean) {
    this.muted = muted
    this.applyGain()
    if (muted) {
      this.clearQueue()
    }
  }

  private applyGain() {
    if (!this.gainNode || !this.ctx) return
    const target = this.muted ? 0 : this.volume
    try {
      this.gainNode.gain.setValueAtTime(target, this.ctx.currentTime)
    } catch {
      this.gainNode.gain.value = target
    }
  }

  enqueueBase64(base64Pcm24k: string) {
    if (this.muted) return
    const floatSamples = decodePcm24kBase64(base64Pcm24k)
    if (!floatSamples || floatSamples.length === 0) return

    const ctx = this.ensureReady()
    if (!ctx || !this.gainNode) return

    const buffer = ctx.createBuffer(1, floatSamples.length, OUTPUT_SAMPLE_RATE)
    buffer.getChannelData(0).set(floatSamples)

    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(this.gainNode)

    const now = ctx.currentTime
    if (this.nextStartTime < now + 0.02) {
      this.nextStartTime = now + 0.03
    }

    const startAt = this.nextStartTime
    this.nextStartTime = startAt + buffer.duration

    const wasEmpty = this.activeSources.size === 0
    this.activeSources.add(source)
    if (wasEmpty) {
      this.onSpeakingChange?.(true)
    }

    source.onended = () => {
      this.activeSources.delete(source)
      if (this.activeSources.size === 0) {
        this.onSpeakingChange?.(false)
      }
    }

    try {
      source.start(startAt)
    } catch {
      this.activeSources.delete(source)
      if (this.activeSources.size === 0) {
        this.onSpeakingChange?.(false)
      }
    }
  }

  clearQueue() {
    for (const src of Array.from(this.activeSources)) {
      try {
        src.onended = null
        src.stop()
        src.disconnect()
      } catch {
        // ignore
      }
    }
    this.activeSources.clear()
    this.nextStartTime = 0
    this.onSpeakingChange?.(false)
  }

  dispose() {
    this.clearQueue()
    if (this.gainNode) {
      try {
        this.gainNode.disconnect()
      } catch {
        // ignore
      }
      this.gainNode = null
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {})
      this.ctx = null
    }
  }
}
