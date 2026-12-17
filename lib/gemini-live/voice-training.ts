export type VoiceGender = 'female' | 'male' | 'neutral'

export interface TrainedVoiceProfile {
  id: string
  name: string
  status: 'training' | 'complete'
  progress: number
  feedback: string
  baseVoiceId: string
  replicatedVoiceId?: string
  gender: VoiceGender
  accentProfile: string
  vocalCharacteristics: string
  sampleDurationSec: number
  accumulatedSpeechSec: number
  capturedTurns: number
  capturedWordsCount: number
  checkpointCount: number
  recentUtterances: string[]
  updatedAt: string
}

export interface CustomLivePreset {
  id: string
  label: string
  instruction: string
  createdAt: string
}

export const TRAINED_VOICES_STORAGE_KEY = 'me_translator_trained_voices_v1'
export const CUSTOM_LIVE_PRESETS_STORAGE_KEY = 'me_translator_custom_live_presets_v1'
export const VOICE_TRAIN_ENABLED_STORAGE_KEY = 'me_translator_voice_train_enabled_v1'

const PREBUILT_VOICE_GENDER_MAP: Record<string, VoiceGender> = {
  zephyr: 'female',
  kore: 'female',
  aoede: 'female',
  leda: 'female',
  callirrhoe: 'female',
  autonoe: 'female',
  despina: 'female',
  erinome: 'female',
  gacrux: 'female',
  laomedeia: 'female',
  pulcherrima: 'female',
  sulafat: 'female',
  vindemiatrix: 'female',
  achernar: 'female',
  puck: 'male',
  charon: 'male',
  fenrir: 'male',
  orus: 'male',
  algenib: 'male',
  algieba: 'male',
  achird: 'male',
  alnilam: 'male',
  enceladus: 'male',
  iapetus: 'male',
  rasalgethi: 'male',
  sadachbia: 'male',
  sadaltager: 'male',
  schedar: 'male',
  umbriel: 'male',
  zubenelgenubi: 'male',
}

export function resolveVoiceGender(
  voiceId: string,
  hintGender?: string | null
): VoiceGender {
  const hint = String(hintGender || '').trim().toLowerCase()
  if (hint === 'male' || hint === 'female') return hint
  const key = String(voiceId || '').trim().toLowerCase()
  if (PREBUILT_VOICE_GENDER_MAP[key]) {
    return PREBUILT_VOICE_GENDER_MAP[key]
  }
  return 'neutral'
}

export function isTrainedVoiceId(voiceId: string): boolean {
  return voiceId.startsWith('trained:')
}

export function toTrainedVoiceOptionId(profileId: string): string {
  return `trained:${profileId}`
}

export function fromTrainedVoiceOptionId(voiceId: string): string {
  return voiceId.startsWith('trained:') ? voiceId.slice('trained:'.length) : voiceId
}

export function loadTrainedVoiceProfiles(): TrainedVoiceProfile[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(TRAINED_VOICES_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
      .map((p) => ({
        id: String(p.id),
        name: String(p.name),
        status: p.status === 'complete' ? 'complete' : 'training',
        progress: Number.isFinite(Number(p.progress))
          ? Math.max(0, Math.min(100, Number(p.progress)))
          : 0,
        feedback: String(p.feedback || ''),
        baseVoiceId: String(p.baseVoiceId || 'Zephyr'),
        replicatedVoiceId:
          typeof p.replicatedVoiceId === 'string' && p.replicatedVoiceId
            ? p.replicatedVoiceId
            : undefined,
        gender:
          p.gender === 'female' || p.gender === 'male' ? p.gender : 'neutral',
        accentProfile: String(p.accentProfile || ''),
        vocalCharacteristics: String(p.vocalCharacteristics || ''),
        sampleDurationSec: Number.isFinite(Number(p.sampleDurationSec))
          ? Number(p.sampleDurationSec)
          : 0,
        accumulatedSpeechSec: Number.isFinite(Number(p.accumulatedSpeechSec))
          ? Number(p.accumulatedSpeechSec)
          : Number.isFinite(Number(p.sampleDurationSec))
            ? Number(p.sampleDurationSec)
            : 0,
        capturedTurns: Number.isFinite(Number(p.capturedTurns))
          ? Number(p.capturedTurns)
          : 0,
        capturedWordsCount: Number.isFinite(Number(p.capturedWordsCount))
          ? Number(p.capturedWordsCount)
          : 0,
        checkpointCount: Number.isFinite(Number(p.checkpointCount))
          ? Number(p.checkpointCount)
          : 0,
        recentUtterances: Array.isArray(p.recentUtterances)
          ? p.recentUtterances.map((s: unknown) => String(s)).slice(-12)
          : [],
        updatedAt: String(p.updatedAt || new Date().toISOString()),
      }))
  } catch {
    return []
  }
}

export function saveTrainedVoiceProfiles(profiles: TrainedVoiceProfile[]): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(TRAINED_VOICES_STORAGE_KEY, JSON.stringify(profiles))
  } catch {
    // ignore storage quota
  }
}

export function loadVoiceTrainEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return localStorage.getItem(VOICE_TRAIN_ENABLED_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function saveVoiceTrainEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(VOICE_TRAIN_ENABLED_STORAGE_KEY, enabled ? 'true' : 'false')
  } catch {
    // ignore storage quota
  }
}

export function loadCustomLivePresets(): CustomLivePreset[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(CUSTOM_LIVE_PRESETS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.label === 'string' &&
          typeof item.instruction === 'string'
      )
      .map((item) => ({
        id: String(item.id),
        label: String(item.label),
        instruction: String(item.instruction),
        createdAt: String(item.createdAt || new Date().toISOString()),
      }))
  } catch {
    return []
  }
}

export function saveCustomLivePresets(presets: CustomLivePreset[]): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(CUSTOM_LIVE_PRESETS_STORAGE_KEY, JSON.stringify(presets))
  } catch {
    // ignore storage quota
  }
}
