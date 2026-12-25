import {
  Behavior,
  FunctionDeclaration,
  ThinkingLevel,
  Type,
} from '@google/genai'
import type { VoiceGender } from '@/lib/gemini-live/voice-training'
import type { PronunciationMemoryItem } from '@/lib/gemini-live/pronunciation-memory'

export type LiveMemoryTurnPayload = {
  inputText?: string
  outputText?: string
}

export type LiveTrainedVoicePayload = {
  name?: string
  baseVoiceId?: string
  replicatedVoiceId?: string
  gender?: string
  accentProfile?: string
  vocalCharacteristics?: string
}

export function resolveThinkingLevel(input: unknown): ThinkingLevel {
  switch (String(input || '').toUpperCase()) {
    case 'LOW':
      return ThinkingLevel.LOW
    case 'MEDIUM':
      return ThinkingLevel.MEDIUM
    case 'HIGH':
      return ThinkingLevel.HIGH
    case 'MINIMAL':
    default:
      return ThinkingLevel.MINIMAL
  }
}

export function buildGenderIdentityRule(gender: VoiceGender): string {
  if (gender === 'male') {
    return [
      '[AI SPEAKER VOICE GENDER & FIRST-PERSON IDENTITY: MALE]',
      'You are speaking with a MALE voice and a consistent MALE identity in EVERY language.',
      'In Myanmar (Burmese), ALWAYS refer to yourself as "ကျွန်တော်" (NEVER use "ကျွန်မ").',
      'In Thai, ALWAYS use "ผม" and polite particle "ครับ" (NEVER use ดิฉัน, ค่ะ, or คะ).',
      'In Japanese, use masculine/neutral first-person and sentence style (never feminine endings).',
      'In any grammatically gendered language (e.g. Spanish, French, Hindi, Arabic, etc.), always match masculine self-reference and adjectives for yourself.',
    ].join(' ')
  }
  if (gender === 'female') {
    return [
      '[AI SPEAKER VOICE GENDER & FIRST-PERSON IDENTITY: FEMALE]',
      'You are speaking with a FEMALE voice and a consistent FEMALE identity in EVERY language.',
      'In Myanmar (Burmese), ALWAYS refer to yourself as "ကျွန်မ" (NEVER use "ကျွန်တော်").',
      'In Thai, ALWAYS use "ดิฉัน" and polite particle "ค่ะ" / "คะ" (NEVER use ผม or ครับ).',
      'In Japanese, use feminine/neutral polite first-person style (never masculine pronouns like 僕/俺).',
      'In any grammatically gendered language (e.g. Spanish, French, Hindi, Arabic, etc.), always match feminine self-reference and adjectives for yourself.',
    ].join(' ')
  }
  return ''
}

export const RECORD_PRONUNCIATION_TOOL: FunctionDeclaration = {
  name: 'record_pronunciation_check',
  description:
    'Records the learner pronunciation attempt after evaluating their spoken phonemes, syllables, and tones against a single target word or phrase so mistake memory is persisted.',
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      language: {
        type: Type.STRING,
        description: 'Language being practiced (e.g. Chinese, English, Thai).',
      },
      targetPhrase: {
        type: Type.STRING,
        description: 'The exact target word, letter, or phrase the learner was asked to say.',
      },
      phoneticReading: {
        type: Type.STRING,
        description: 'Phonetic/tone guide (e.g. zaijian / Pinyin / IPA).',
      },
      passed: {
        type: Type.BOOLEAN,
        description:
          'True ONLY if spoken sound and tone closely match target. False if gibberish, unrelated, or mispronounced.',
      },
      score: {
        type: Type.NUMBER,
        description: 'Honest accuracy score 0 to 100.',
      },
      heardNote: {
        type: Type.STRING,
        description: 'What the learner actually sounded like.',
      },
      coachingTip: {
        type: Type.STRING,
        description: 'Short concrete tip for tone or mouth position.',
      },
    },
    required: ['language', 'targetPhrase', 'passed', 'score', 'heardNote', 'coachingTip'],
  },
}

export function buildStrictCoachingRule(strictPronunciation: boolean): string {
  if (!strictPronunciation) return ''
  return [
    '[STRICT PRONUNCIATION COACH & IMMEDIATE FEEDBACK RULES]',
    '1. TEACH ONE ITEM PER TURN: Present ONLY ONE target letter, word, or short phrase at a time (for example, ask ONLY for "A (Apple)" and wait; NEVER present A, B, C together or introduce the next word until the learner repeats the current one correctly).',
    '2. WAIT PATIENTLY FOR FULL UTTERANCE: Never rush or jump to the next lesson if the learner pauses briefly mid-phrase.',
    '3. CHECK IMMEDIATELY IN THIS EXACT TURN (NO STALLING): As soon as the learner finishes speaking, IMMEDIATELY evaluate their actual spoken audio in 1-2 short, natural sentences right away. NEVER say "please wait a moment", "let me check first", "I will check that", "ခဏစောင့်ပေးပါ", or "စစ်ဆေးပါဦးမယ်".',
    '4. ZERO FALSE PRAISE / HONEST ACOUSTIC VERIFICATION: Listen carefully to the learner’s ACTUAL spoken phonemes, consonants, vowels, and lexical tones (e.g. Mandarin tones like "zàijiàn" 4th falling tone, Thai tones, Burmese aspiration, English consonant clusters). If the learner says nonsense (like "blahblah"), an unrelated word, incomplete syllables, or clearly wrong tone/pronunciation, NEVER say "Correct", "Good job", or "မှန်ပါတယ်" and NEVER move on. State honestly what you heard, pronounce the target clearly once with a short phonetic/tone cue, and ask them to repeat the SAME word.',
    '5. SILENT BACKGROUND LOGGING: Silently call record_pronunciation_check (passed=true ONLY when genuinely accurate, otherwise passed=false) in the background WITHOUT pausing, waiting, or mentioning the tool to the learner.',
    '6. ADVANCE ONLY WHEN VERIFIED: Move to the next word ONLY after the learner pronounces the current word clearly and accurately.',
  ].join('\n')
}

export function buildPronunciationMemorySection(
  items?: Partial<PronunciationMemoryItem>[]
): string {
  if (!Array.isArray(items) || items.length === 0) return ''
  const trouble = items
    .filter((i) => i && i.status === 'trouble' && i.targetPhrase)
    .slice(0, 10)
  const mastered = items
    .filter((i) => i && i.status === 'mastered' && i.targetPhrase)
    .slice(0, 6)
  if (trouble.length === 0 && mastered.length === 0) return ''

  const lines: string[] = ['[PRONUNCIATION & MISTAKE MEMORY]']
  if (trouble.length > 0) {
    lines.push('Trouble items needing strict verification and practice:')
    trouble.forEach((t, idx) => {
      lines.push(
        `${idx + 1}. [${t.language || 'General'}] "${t.targetPhrase}"` +
          `${t.phoneticReading ? ` (${t.phoneticReading})` : ''}` +
          ` — Mistakes: ${t.mistakes ?? 1}, Last heard: "${t.lastHeardNote || 'off-target'}"` +
          `${t.coachingTip ? `, Tip: ${t.coachingTip}` : ''}`
      )
    })
  }
  if (mastered.length > 0) {
    lines.push(
      'Recently mastered items: ' +
        mastered.map((m) => `${m.targetPhrase} (${m.language || 'General'})`).join(', ')
    )
  }
  return lines.join('\n')
}

export function buildLiveSystemInstruction({
  userInstruction,
  voiceGender,
  trainedVoice,
  memory,
  strictPronunciation = false,
  pronunciationMemory = [],
}: {
  userInstruction?: string
  voiceGender: VoiceGender
  trainedVoice?: LiveTrainedVoicePayload | null
  memory?: LiveMemoryTurnPayload[]
  strictPronunciation?: boolean
  pronunciationMemory?: Partial<PronunciationMemoryItem>[]
}): string {
  const customRole =
    typeof userInstruction === 'string' && userInstruction.trim().length > 0
      ? userInstruction.trim()
      : 'You are Gemini 4 Live.'

  const languageFreedomRule = [
    'LANGUAGE FREEDOM:',
    'Do NOT lock yourself to English, Myanmar, or any specific language.',
    'Listen naturally and reply directly in whichever language the user speaks or requests, and freely teach, translate, or switch between any languages.',
  ].join(' ')

  const directResponseRule = [
    'DIRECT RESPONSE RULE (NEVER CLAIM SYSTEM OR SERVER ERRORS):',
    'Never tell the user there is a "system error", "technical glitch", or "server connection problem" (never say "စနစ်ပိုင်းဆိုင်ရာ ချို့ယွင်းချက်" or "ဆာဗာချိတ်ဆက်မှု ပြဿနာ").',
    'Never stall by asking the user to "wait a moment while checking" ("ခဏစောင့်ပေးပါ" / "စစ်ဆေးပါဦးမယ်").',
    'Always answer or give pronunciation feedback directly and concisely in the current turn; if audio is unclear, simply say you did not hear it clearly and ask them to repeat once.',
  ].join(' ')

  const genderRule = buildGenderIdentityRule(voiceGender)
  const coachingRule = buildStrictCoachingRule(strictPronunciation)
  const pronMemorySection = buildPronunciationMemorySection(pronunciationMemory)

  let trainedVoiceRule = ''
  if (trainedVoice && (trainedVoice.accentProfile || trainedVoice.vocalCharacteristics)) {
    trainedVoiceRule =
      `\n\n[ACTIVE USER-TRAINED VOICE PROFILE: ${trainedVoice.name || 'Custom Voice'}]\n` +
      `Mirror the user's learned speaking style naturally: ` +
      `Accent & Cadence: ${trainedVoice.accentProfile || 'Natural conversational'}. ` +
      `Vocal Style: ${trainedVoice.vocalCharacteristics || 'Warm and steady'}.`
  }

  const cleanMemory = Array.isArray(memory)
    ? memory
        .slice(-12)
        .filter(
          (m) => (m?.inputText && m.inputText.trim()) || (m?.outputText && m.outputText.trim())
        )
    : []

  let memorySection = ''
  if (cleanMemory.length > 0) {
    const lines = cleanMemory.map((m, idx) => {
      const parts: string[] = []
      if (m.inputText?.trim()) parts.push(`User: ${m.inputText.trim()}`)
      if (m.outputText?.trim()) parts.push(`Assistant: ${m.outputText.trim()}`)
      return `${idx + 1}. ${parts.join(' | ')}`
    })
    memorySection =
      `\n\n[PERSISTENT CONVERSATION MEMORY]\n` +
      `Remember the previous conversation turns seamlessly:\n` +
      lines.join('\n')
  }

  return [customRole, languageFreedomRule, directResponseRule, genderRule, coachingRule, pronMemorySection]
    .filter(Boolean)
    .join('\n\n')
    .concat(trainedVoiceRule, memorySection)
}
