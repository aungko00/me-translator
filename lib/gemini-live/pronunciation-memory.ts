export type TurnPatienceMode = 'fast' | 'coach' | 'extended'
export type PronunciationStatus = 'trouble' | 'mastered'

export interface PronunciationMemoryItem {
  id: string
  language: string
  targetPhrase: string
  phoneticReading: string
  status: PronunciationStatus
  attempts: number
  mistakes: number
  lastScore: number
  lastHeardNote: string
  coachingTip: string
  updatedAt: string
}

export interface LiveCoachingSettings {
  strictPronunciationMode: boolean
  turnPatience: TurnPatienceMode
}

export const PRONUNCIATION_MEMORY_STORAGE_KEY = 'me_translator_pronunciation_memory_v1'
export const LIVE_COACHING_SETTINGS_STORAGE_KEY = 'me_translator_live_coaching_settings_v1'

export function resolveTurnPatienceSilenceMs(mode: unknown): number {
  switch (mode) {
    case 'fast':
      return 900
    case 'extended':
      return 2400
    case 'coach':
    default:
      return 1650
  }
}

export function loadPronunciationMemory(): PronunciationMemoryItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(PRONUNCIATION_MEMORY_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item) => item && typeof item.targetPhrase === 'string' && item.targetPhrase.trim())
      .map((item) => ({
        id: String(item.id || `pm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
        language: String(item.language || 'General').trim(),
        targetPhrase: String(item.targetPhrase).trim(),
        phoneticReading: String(item.phoneticReading || '').trim(),
        status: (item.status === 'mastered' ? 'mastered' : 'trouble') as PronunciationStatus,
        attempts: Number.isFinite(Number(item.attempts)) ? Math.max(1, Number(item.attempts)) : 1,
        mistakes: Number.isFinite(Number(item.mistakes)) ? Math.max(0, Number(item.mistakes)) : 0,
        lastScore: Number.isFinite(Number(item.lastScore))
          ? Math.max(0, Math.min(100, Number(item.lastScore)))
          : 0,
        lastHeardNote: String(item.lastHeardNote || '').trim(),
        coachingTip: String(item.coachingTip || '').trim(),
        updatedAt: String(item.updatedAt || new Date().toISOString()),
      }))
      .slice(0, 120)
  } catch {
    return []
  }
}

export function savePronunciationMemory(items: PronunciationMemoryItem[]): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(
      PRONUNCIATION_MEMORY_STORAGE_KEY,
      JSON.stringify(items.slice(0, 120))
    )
  } catch {
    // ignore storage quota
  }
}

export function loadLiveCoachingSettings(): LiveCoachingSettings {
  if (typeof window === 'undefined') {
    return { strictPronunciationMode: true, turnPatience: 'coach' }
  }
  try {
    const raw = localStorage.getItem(LIVE_COACHING_SETTINGS_STORAGE_KEY)
    if (!raw) return { strictPronunciationMode: true, turnPatience: 'coach' }
    const parsed = JSON.parse(raw) as Partial<LiveCoachingSettings>
    const turnPatience: TurnPatienceMode =
      parsed.turnPatience === 'fast' || parsed.turnPatience === 'extended'
        ? parsed.turnPatience
        : 'coach'
    return {
      strictPronunciationMode:
        typeof parsed.strictPronunciationMode === 'boolean'
          ? parsed.strictPronunciationMode
          : true,
      turnPatience,
    }
  } catch {
    return { strictPronunciationMode: true, turnPatience: 'coach' }
  }
}

export function saveLiveCoachingSettings(settings: LiveCoachingSettings): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(LIVE_COACHING_SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // ignore storage quota
  }
}

export function upsertPronunciationCheck(
  existing: PronunciationMemoryItem[],
  input: {
    language: string
    targetPhrase: string
    phoneticReading?: string
    passed: boolean
    score?: number
    heardNote?: string
    coachingTip?: string
  }
): { items: PronunciationMemoryItem[]; updatedItem: PronunciationMemoryItem } {
  const cleanPhrase = String(input.targetPhrase || '').trim()
  const cleanLang = String(input.language || 'General').trim() || 'General'
  const normKey = `${cleanLang.toLowerCase()}::${cleanPhrase.toLowerCase()}`
  const nowIso = new Date().toISOString()

  const clampedScore = Number.isFinite(Number(input.score))
    ? Math.max(0, Math.min(100, Math.round(Number(input.score))))
    : input.passed
      ? 90
      : 35

  const isPassed = Boolean(input.passed) && clampedScore >= 75

  const prevIdx = existing.findIndex(
    (item) =>
      `${item.language.toLowerCase()}::${item.targetPhrase.toLowerCase()}` === normKey
  )

  if (prevIdx >= 0) {
    const prev = existing[prevIdx]
    const updatedItem: PronunciationMemoryItem = {
      ...prev,
      language: cleanLang,
      targetPhrase: cleanPhrase,
      phoneticReading:
        String(input.phoneticReading || '').trim() || prev.phoneticReading,
      status: isPassed ? 'mastered' : 'trouble',
      attempts: prev.attempts + 1,
      mistakes: isPassed ? prev.mistakes : prev.mistakes + 1,
      lastScore: clampedScore,
      lastHeardNote: String(input.heardNote || '').trim() || prev.lastHeardNote,
      coachingTip: String(input.coachingTip || '').trim() || prev.coachingTip,
      updatedAt: nowIso,
    }
    const nextList = [
      updatedItem,
      ...existing.filter((_, i) => i !== prevIdx),
    ].slice(0, 120)
    return { items: nextList, updatedItem }
  }

  const created: PronunciationMemoryItem = {
    id: `pm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    language: cleanLang,
    targetPhrase: cleanPhrase,
    phoneticReading: String(input.phoneticReading || '').trim(),
    status: isPassed ? 'mastered' : 'trouble',
    attempts: 1,
    mistakes: isPassed ? 0 : 1,
    lastScore: clampedScore,
    lastHeardNote: String(input.heardNote || '').trim(),
    coachingTip: String(input.coachingTip || '').trim(),
    updatedAt: nowIso,
  }
  return {
    items: [created, ...existing].slice(0, 120),
    updatedItem: created,
  }
}
