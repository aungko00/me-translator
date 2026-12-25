export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'

export const GEMINI_FREE_TIER_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-helium',
] as const

export const PAID_ONLY_GEMINI_MODELS = new Set<string>([
  'gemini-4-argon',
  'gemini-4-carbon',
])

const LEGACY_GEMINI_MODEL_MAP: Record<string, string> = {
  'gemini-3.1-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-3.8-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-2.5-pro': 'gemini-4-hydrogen',
  'gemini-2.0-flash': 'gemini-3.5-flash-lite',
  'gemini-2.0-pro': 'gemini-4-hydrogen',
  'gemini-1.5-flash': 'gemini-3.5-flash-lite',
  'gemini-1.5-pro': 'gemini-4-hydrogen',
  'gemini-pro': 'gemini-3.5-flash-lite',
}

export function normalizeGeminiModelId(model?: string | null): string {
  const clean = typeof model === 'string' ? model.trim() : ''
  if (!clean) return DEFAULT_GEMINI_MODEL
  return LEGACY_GEMINI_MODEL_MAP[clean.toLowerCase()] || clean
}

export function isLegacyGeminiModelId(model?: string | null): boolean {
  const clean = typeof model === 'string' ? model.trim().toLowerCase() : ''
  if (!clean) return true
  return Object.prototype.hasOwnProperty.call(LEGACY_GEMINI_MODEL_MAP, clean)
}

export function buildGeminiTranslationCandidates(requestedModel?: string | null): string[] {
  const primary = normalizeGeminiModelId(requestedModel)
  const candidates: string[] = [primary]
  for (const fb of GEMINI_FREE_TIER_FALLBACK_MODELS) {
    if (!candidates.includes(fb)) {
      candidates.push(fb)
    }
  }
  return candidates
}

export function resolveGeminiThinkingLevel(model: string): 'minimal' | 'low' | 'medium' | undefined {
  if (model === 'gemini-3.5-flash-lite' || model === 'gemini-helium') return 'minimal'
  if (model === 'gemini-4-hydrogen' || model === 'gemini-4-argon' || model === 'gemini-4-carbon') {
    return 'low'
  }
  return undefined
}

export function resolveRestGeminiThinkingConfig(
  model: string
): { thinkingLevel: 'MINIMAL' | 'LOW' | 'MEDIUM' } | undefined {
  const level = resolveGeminiThinkingLevel(model)
  if (!level) return undefined
  if (level === 'minimal') return { thinkingLevel: 'MINIMAL' }
  if (level === 'low') return { thinkingLevel: 'LOW' }
  return { thinkingLevel: 'MEDIUM' }
}

export function isThinkingConfigRejectedError(status: number, rawMessage: string): boolean {
  if (status !== 400) return false
  const msg = String(rawMessage || '').toLowerCase()
  return (
    msg.includes('thinking') ||
    msg.includes('thinking_level') ||
    msg.includes('thinkinglevel') ||
    msg.includes('thinkingconfig')
  )
}

export function isRetryableGeminiModelError(status: number, rawMessage: string): boolean {
  const msg = String(rawMessage || '').toLowerCase()
  if (
    status === 401 ||
    status === 403 ||
    msg.includes('api_key_invalid') ||
    msg.includes('invalid api key') ||
    msg.includes('permission_denied') ||
    msg.includes('unauthorized')
  ) {
    return false
  }
  return (
    status === 429 ||
    status === 404 ||
    status === 503 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('exceeded') ||
    msg.includes('rate_limit') ||
    msg.includes('rate limit') ||
    msg.includes('not found') ||
    msg.includes('not_found') ||
    msg.includes('decommissioned') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('unsupported') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('aborted')
  )
}
