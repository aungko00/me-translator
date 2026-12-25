'use client'

import {
  EndSensitivity,
  GoogleGenAI,
  InteractionStatus,
  LiveServerMessage,
  Modality,
  StartSensitivity,
  ThinkingLevel,
} from '@google/genai'
import { getAppLanguageOption } from '@/lib/languages'
import { resolveVoiceGender, type VoiceGender } from '@/lib/gemini-live/voice-training'
import {
  resolveTurnPatienceSilenceMs,
  type PronunciationMemoryItem,
} from '@/lib/gemini-live/pronunciation-memory'
import {
  CURATED_STUDIO_VOICES,
  mergeLiveVoicesWithCatalog,
  type LiveVoiceCatalogItem,
} from '@/lib/gemini-live/voices-catalog'
import {
  RECORD_PRONUNCIATION_TOOL,
  buildLiveSystemInstruction,
  resolveThinkingLevel,
  type LiveMemoryTurnPayload,
  type LiveTrainedVoicePayload,
} from '@/lib/gemini-live/live-prompts'

function base64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i)
  }
  return out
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

function wrapPcm24kUint8ChunksAsWavBase64(chunks: Uint8Array[]): string {
  let totalLen = 0
  for (const c of chunks) totalLen += c.length
  const sampleRate = 24000
  const numChannels = 1
  const bitsPerSample = 16
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8
  const blockAlign = (numChannels * bitsPerSample) / 8

  const out = new Uint8Array(44 + totalLen)
  const view = new DataView(out.buffer)
  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i))
  }

  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + totalLen, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, bitsPerSample, true)
  writeStr(36, 'data')
  view.setUint32(40, totalLen, true)

  let offset = 44
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.length
  }
  return uint8ToBase64(out)
}

function isTransientSdkError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase()
  return (
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('rate limit') ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('high demand') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded')
  )
}

function createDirectBetaClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    apiVersion: 'v1beta',
  })
}

export async function listLiveVoicesDirect(
  apiKey: string
): Promise<LiveVoiceCatalogItem[]> {
  const key = apiKey.trim()
  if (!key) {
    return CURATED_STUDIO_VOICES
  }
  try {
    const liveAi = createDirectBetaClient(key)
    const result = await liveAi.voices.list({
      type: ['prebuilt'],
      page_size: 80,
    })
    const apiVoices: LiveVoiceCatalogItem[] = (result.voices ?? [])
      .filter((v) => v.id)
      .map((v) => ({
        id: String(v.id),
        display_name: String(v.display_name || v.id),
        gender: String(v.gender || 'neutral').toLowerCase(),
        accent: v.accent ? String(v.accent) : undefined,
        description: v.description ? String(v.description) : undefined,
      }))
    if (apiVoices.length === 0) return CURATED_STUDIO_VOICES
    return mergeLiveVoicesWithCatalog(apiVoices)
  } catch {
    return CURATED_STUDIO_VOICES
  }
}

async function fallbackDirectLiveVoicePreview(
  client: GoogleGenAI,
  voiceName: string,
  sampleText: string,
  voiceGender: VoiceGender
): Promise<string | null> {
  const genderRule =
    voiceGender === 'male'
      ? 'You have a natural adult MALE voice.'
      : voiceGender === 'female'
        ? 'You have a natural adult FEMALE voice.'
        : ''

  return new Promise((resolve) => {
    const chunks: Uint8Array[] = []
    let finished = false
    let sessionRef: any = null

    const done = (result: string | null) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      try {
        sessionRef?.close?.()
      } catch {
        // ignore
      }
      resolve(result)
    }

    const timer = setTimeout(() => {
      done(chunks.length > 0 ? wrapPcm24kUint8ChunksAsWavBase64(chunks) : null)
    }, 9500)

    client.live
      .connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          systemInstruction:
            `${genderRule} Repeat ONLY the exact phrase provided by the user aloud verbatim once. Do not add extra words.`.trim(),
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            for (const part of message.serverContent?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                chunks.push(base64ToUint8(part.inlineData.data))
              }
            }
            if (message.serverContent?.turnComplete) {
              done(chunks.length > 0 ? wrapPcm24kUint8ChunksAsWavBase64(chunks) : null)
            }
          },
          onerror: () => done(null),
          onclose: () =>
            done(chunks.length > 0 ? wrapPcm24kUint8ChunksAsWavBase64(chunks) : null),
        },
      })
      .then((session) => {
        sessionRef = session
        if (finished) {
          session.close?.()
          return
        }
        session.sendRealtimeInput({ text: sampleText })
      })
      .catch(() => done(null))
  })
}

export async function previewLiveVoiceDirect({
  voiceName,
  voiceGender,
  appLang,
  trainedVoice,
  apiKey,
}: {
  voiceName: string
  voiceGender?: string
  appLang: string
  trainedVoice?: LiveTrainedVoicePayload | null
  apiKey: string
}): Promise<{ audioBase64: string; mimeType: string }> {
  const key = apiKey.trim()
  if (!key) {
    throw new Error(
      appLang === 'my'
        ? 'အသံနမူနာ ဖွင့်ရန် Settings > API တွင် Gemini API Key ထည့်ပေးပါ။'
        : 'Gemini API Key is required (configure it in Settings > API).'
    )
  }

  const cleanVoice =
    trainedVoice?.replicatedVoiceId &&
    typeof trainedVoice.replicatedVoiceId === 'string'
      ? trainedVoice.replicatedVoiceId
      : trainedVoice?.baseVoiceId &&
          typeof trainedVoice.baseVoiceId === 'string'
        ? trainedVoice.baseVoiceId
        : voiceName.trim() || 'Zephyr'

  const resolvedGender = resolveVoiceGender(
    trainedVoice?.baseVoiceId || cleanVoice,
    trainedVoice?.gender || voiceGender
  )

  const trainedStyle =
    trainedVoice && (trainedVoice.accentProfile || trainedVoice.vocalCharacteristics)
      ? `${trainedVoice.accentProfile || ''}. ${trainedVoice.vocalCharacteristics || ''}`.trim()
      : ''
  const genderHint =
    resolvedGender === 'male'
      ? 'Natural adult male speaker tone'
      : resolvedGender === 'female'
        ? 'Natural adult female speaker tone'
        : ''
  const styleNote = [genderHint, trainedStyle].filter(Boolean).join('. ')

  const appLangOpt = getAppLanguageOption(appLang || 'en')
  const sampleText = appLangOpt.voiceSample
  const langCode = appLangOpt.speechLang

  const audioAi = createDirectBetaClient(key)

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: sampleText,
          ...(styleNote
            ? {
                annotations: [
                  {
                    type: 'speech_metadata',
                    style: styleNote,
                  },
                ],
              }
            : {}),
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: langCode,
            voice: cleanVoice,
          },
        ],
      },
      store: false,
    })

    if (interaction.output_audio?.data) {
      return {
        audioBase64: interaction.output_audio.data,
        mimeType: interaction.output_audio.mime_type || 'audio/wav',
      }
    }
  } catch {
    // Fall back to Gemini 4 Live audio preview
  }

  const wavBase64 = await fallbackDirectLiveVoicePreview(
    audioAi,
    cleanVoice,
    sampleText,
    resolvedGender
  )
  if (wavBase64) {
    return {
      audioBase64: wavBase64,
      mimeType: 'audio/wav',
    }
  }

  throw new Error(
    appLang === 'my'
      ? 'အသံနမူနာ ဖွင့်မရပါ။ API Key နှင့် အင်တာနက်ချိတ်ဆက်မှုကို စစ်ဆေးပါ။'
      : 'Could not generate voice preview. Please check your Gemini API Key and connection.'
  )
}

export interface DirectLiveCallbacks {
  onInputText: (text: string) => void
  onOutputText: (text: string) => void
  onAudioBase64: (base64Pcm: string) => void
  onInterrupted: () => void
  onStatus: (status: 'IDLE' | 'IN_PROGRESS') => void
  onPronunciationCheck: (check: Record<string, unknown>) => void
  onTurnComplete: () => void
  onError: (message: string) => void
  onClosed: (reason?: string) => void
}

export class CapacitorLiveSessionClient {
  private session: any = null
  private closed = false

  async connect(
    params: {
      apiKey: string
      voiceName: string
      voiceGender: VoiceGender
      trainedVoice?: LiveTrainedVoicePayload | null
      thinkingLevel: string
      systemInstruction: string
      strictPronunciation: boolean
      turnPatience: string
      pronunciationMemory?: Partial<PronunciationMemoryItem>[]
      memory?: LiveMemoryTurnPayload[]
    },
    callbacks: DirectLiveCallbacks
  ): Promise<{ modelUsed: string }> {
    const key = params.apiKey.trim()
    if (!key) {
      throw new Error(
        'Gemini API Key is required (configure it in Settings > API).'
      )
    }

    const cleanVoice = params.voiceName.trim() || 'Zephyr'
    const targetBaseVoice =
      params.trainedVoice?.baseVoiceId &&
      typeof params.trainedVoice.baseVoiceId === 'string'
        ? params.trainedVoice.baseVoiceId
        : cleanVoice

    const resolvedGender = resolveVoiceGender(
      targetBaseVoice,
      params.trainedVoice?.gender || params.voiceGender
    )

    const isStrict = Boolean(params.strictPronunciation)
    const compiledInstruction = buildLiveSystemInstruction({
      userInstruction: params.systemInstruction,
      voiceGender: resolvedGender,
      trainedVoice: params.trainedVoice,
      memory: params.memory,
      strictPronunciation: isStrict,
      pronunciationMemory: params.pronunciationMemory || [],
    })

    const speechVoiceConfig =
      params.trainedVoice?.replicatedVoiceId &&
      typeof params.trainedVoice.replicatedVoiceId === 'string'
        ? { voice: params.trainedVoice.replicatedVoiceId }
        : {
            prebuiltVoiceConfig: {
              voiceName: targetBaseVoice,
            },
          }

    const silenceMs = resolveTurnPatienceSilenceMs(params.turnPatience)
    const connectConfig: Record<string, unknown> = {
      responseModalities: [Modality.AUDIO],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      speechConfig: {
        voiceConfig: speechVoiceConfig,
      },
      realtimeInputConfig: {
        automaticActivityDetection: {
          disabled: false,
          startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
          endOfSpeechSensitivity:
            params.turnPatience === 'fast'
              ? EndSensitivity.END_SENSITIVITY_HIGH
              : EndSensitivity.END_SENSITIVITY_LOW,
          silenceDurationMs: silenceMs,
        },
      },
      systemInstruction: compiledInstruction,
    }

    const requestedLevel = resolveThinkingLevel(params.thinkingLevel)
    const effectiveLevel =
      isStrict && requestedLevel === ThinkingLevel.MINIMAL
        ? ThinkingLevel.LOW
        : requestedLevel

    if (effectiveLevel !== ThinkingLevel.MINIMAL) {
      connectConfig.thinkingConfig = { thinkingLevel: effectiveLevel }
      if (isStrict) {
        connectConfig.tools = [{ functionDeclarations: [RECORD_PRONUNCIATION_TOOL] }]
      }
    }

    const liveAi = createDirectBetaClient(key)
    const session = await liveAi.live.connect({
      model: 'gemini-4-live',
      config: connectConfig as any,
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          if (this.closed) return
          const content = message.serverContent

          if (content?.inputTranscription?.text) {
            callbacks.onInputText(content.inputTranscription.text)
          }
          if (content?.outputTranscription?.text) {
            callbacks.onOutputText(content.outputTranscription.text)
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              callbacks.onAudioBase64(part.inlineData.data)
            }
          }
          for (const call of message.toolCall?.functionCalls ?? []) {
            if (call.name === 'record_pronunciation_check' && call.args) {
              callbacks.onPronunciationCheck(call.args as Record<string, unknown>)
            }
            try {
              this.session?.sendToolResponse({
                functionResponses: [
                  {
                    id: call.id,
                    name: call.name,
                    response: { recorded: true },
                  },
                ],
              })
            } catch {
              // ignore
            }
          }
          if (content?.interactionStatus) {
            callbacks.onStatus(
              content.interactionStatus === InteractionStatus.IN_PROGRESS
                ? 'IN_PROGRESS'
                : 'IDLE'
            )
          }
          if (content?.interrupted) {
            callbacks.onInterrupted()
          }
          if (content?.turnComplete) {
            callbacks.onTurnComplete()
          }
        },
        onerror: (err: any) => {
          if (!this.closed) {
            callbacks.onError(String(err?.message || 'Gemini Live stream error'))
          }
        },
        onclose: (ev: any) => {
          if (!this.closed) {
            this.closed = true
            callbacks.onClosed(ev?.reason ? String(ev.reason) : undefined)
          }
        },
      },
    })

    this.session = session
    return { modelUsed: 'gemini-4-live' }
  }

  sendAudioPcm(base64: string) {
    if (this.closed || !this.session || !base64) return
    try {
      this.session.sendRealtimeInput({
        audio: { data: base64, mimeType: 'audio/pcm;rate=16000' },
      })
    } catch {
      // ignore
    }
  }

  sendVideoJpeg(base64: string) {
    if (this.closed || !this.session || !base64) return
    try {
      this.session.sendRealtimeInput({
        video: { data: base64, mimeType: 'image/jpeg' },
      })
    } catch {
      // ignore
    }
  }

  sendText(text: string) {
    if (this.closed || !this.session || !text.trim()) return
    this.session.sendRealtimeInput({ text: text.trim() })
  }

  updateContext(params: {
    voiceGender: VoiceGender
    systemInstruction: string
    trainedVoice?: LiveTrainedVoicePayload | null
    strictPronunciation: boolean
    pronunciationMemory?: Partial<PronunciationMemoryItem>[]
    memory?: LiveMemoryTurnPayload[]
  }) {
    if (this.closed || !this.session) return
    const updated = buildLiveSystemInstruction({
      userInstruction: params.systemInstruction,
      voiceGender: params.voiceGender,
      trainedVoice: params.trainedVoice,
      memory: params.memory,
      strictPronunciation: params.strictPronunciation,
      pronunciationMemory: params.pronunciationMemory || [],
    })
    this.session.sendClientContent({
      turns: [
        {
          role: 'user',
          parts: [
            {
              text: `[SYSTEM CONTEXT UPDATE]\n${updated}`,
            },
          ],
        },
      ],
      turnComplete: false,
    })
  }

  close() {
    if (this.closed) return
    this.closed = true
    const s = this.session
    this.session = null
    try {
      s?.close?.()
    } catch {
      // ignore
    }
  }
}

export async function checkPronunciationDirect({
  audioBase64,
  targetPhrase,
  language,
  appLang,
  apiKey,
}: {
  audioBase64: string
  targetPhrase: string
  language: string
  appLang: string
  apiKey: string
}) {
  const key = apiKey.trim()
  if (!key) {
    throw new Error(
      appLang === 'my'
        ? 'Settings > API တွင် Gemini API Key ထည့်ပေးပါ။'
        : 'Gemini API Key is required (Settings > API).'
    )
  }

  const ai = new GoogleGenAI({ apiKey: key })
  const appLangOpt = getAppLanguageOption(appLang || 'en')
  const feedbackLangNote =
    appLangOpt.code === 'my'
      ? 'Write "issueDetail" and "coachingTip" clearly in natural Myanmar (Burmese).'
      : `Write "issueDetail" and "coachingTip" clearly in ${appLangOpt.englishName} (${appLangOpt.nativeName}).`

  const evalPrompt = [
    `You are a strict multilingual phonetic, tonal, and pronunciation examiner.`,
    `Target Language: ${language}`,
    `Expected Target Word / Phrase: "${targetPhrase}"`,
    ``,
    `Listen ONLY to the actual raw audio attached. Be completely honest and strict:`,
    `1. Write "heardText" as what the speaker ACTUALLY uttered acoustically.`,
    `2. Compare phonemes AND lexical tones strictly against "${targetPhrase}".`,
    `3. Set "passed": true ONLY if clearly and intelligibly pronounced (score >= 78).`,
    `4. Set "targetReading" to a clear phonetic guide.`,
    `5. ${feedbackLangNote}`,
  ].join('\n')

  const schema = {
    type: 'object',
    properties: {
      passed: { type: 'boolean' },
      score: { type: 'number' },
      heardText: { type: 'string' },
      targetReading: { type: 'string' },
      issueDetail: { type: 'string' },
      coachingTip: { type: 'string' },
    },
    required: [
      'passed',
      'score',
      'heardText',
      'targetReading',
      'issueDetail',
      'coachingTip',
    ],
  }

  const candidateModels = [
    { name: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' as const },
    { name: 'gemini-4-hydrogen', thinkingLevel: 'low' as const },
    { name: 'gemini-helium', thinkingLevel: 'minimal' as const },
  ] as const
  let interaction: any = null
  let lastErr: unknown = null

  for (const candidate of candidateModels) {
    try {
      interaction = await ai.interactions.create({
        model: candidate.name,
        input: [
          { type: 'audio', data: audioBase64, mime_type: 'audio/wav' },
          { type: 'text', text: evalPrompt },
        ],
        generation_config: { thinking_level: candidate.thinkingLevel },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
        store: false,
      })
      break
    } catch (err) {
      lastErr = err
      const msg = String((err as any)?.message || err || '').toLowerCase()
      if (!isTransientSdkError(err) && !msg.includes('404') && !msg.includes('not found')) {
        throw err
      }
    }
  }

  if (!interaction) throw lastErr || new Error('Pronunciation check unavailable')

  const rawText = interaction.output_text || ''
  let parsed: Record<string, any> = {}
  try {
    parsed = JSON.parse(rawText)
  } catch {
    const m = rawText.match(/\{[\s\S]*\}/)
    if (m) parsed = JSON.parse(m[0])
  }

  const score = Number.isFinite(Number(parsed.score))
    ? Math.max(0, Math.min(100, Math.round(Number(parsed.score))))
    : parsed.passed
      ? 85
      : 30
  const passed = Boolean(parsed.passed) && score >= 75

  return {
    passed,
    score,
    targetPhrase,
    language,
    heardText: String(parsed.heardText || '').trim(),
    targetReading: String(parsed.targetReading || targetPhrase).trim(),
    issueDetail: String(parsed.issueDetail || '').trim(),
    coachingTip: String(parsed.coachingTip || '').trim(),
  }
}

export async function evaluateVoiceTrainDirect(payload: {
  audioBase64: string
  profileName: string
  sampleDurationSec: number
  accumulatedSpeechSec: number
  capturedTurns: number
  capturedWordsCount: number
  checkpointCount: number
  recentUtterances: string[]
  appLang: string
  apiKey: string
}) {
  const key = payload.apiKey.trim()
  if (!key) throw new Error('API_KEY_MISSING')

  const ai = new GoogleGenAI({ apiKey: key })
  const appLangOpt = getAppLanguageOption(payload.appLang || 'en')
  const feedbackLangNote =
    appLangOpt.code === 'my'
      ? 'Write the "feedback" field clearly in natural Myanmar (Burmese) script.'
      : `Write the "feedback" field clearly in ${appLangOpt.englishName} (${appLangOpt.nativeName}).`

  const totalSpeechSec = Math.max(
    Number(payload.accumulatedSpeechSec || 0),
    Number(payload.sampleDurationSec || 0)
  )
  const totalTurns = Math.max(0, Math.round(Number(payload.capturedTurns || 0)))
  const totalWords = Math.max(0, Math.round(Number(payload.capturedWordsCount || 0)))
  const prevCheckpoints = Math.max(0, Math.round(Number(payload.checkpointCount || 0)))

  const evalPrompt = [
    `You are the strict Gradual AI Voice Learning Judge for ME Translator's Gemini 4 Live custom voice cloning system.`,
    `Profile Name: "${payload.profileName.slice(0, 60)}"`,
    `Total voiced live speech accumulated: ${totalSpeechSec.toFixed(1)}s`,
    `Total spoken conversational turns recorded: ${totalTurns}`,
    `Distinct/total spoken words captured: ${totalWords}`,
    `Previous AI learning checkpoints: ${prevCheckpoints}`,
    payload.recentUtterances.length > 0
      ? `Recent utterances:\n* ${payload.recentUtterances.slice(-10).join('\n* ')}`
      : `No utterances yet.`,
    `Require rich conversation >= 8 turns, >= 65 words, >= 90s cumulative speech across multiple checkpoints before setting "isComplete": true.`,
    `Pick "matchedBaseVoiceId" from: Zephyr, Puck, Kore, Charon, Fenrir, Aoede, Orus, Leda.`,
    feedbackLangNote,
  ].join('\n')

  const schema = {
    type: 'object',
    properties: {
      hasValidSpeech: { type: 'boolean' },
      isComplete: { type: 'boolean' },
      progress: { type: 'number' },
      gender: { type: 'string', enum: ['female', 'male', 'neutral'] },
      matchedBaseVoiceId: { type: 'string' },
      accentProfile: { type: 'string' },
      vocalCharacteristics: { type: 'string' },
      feedback: { type: 'string' },
    },
    required: [
      'hasValidSpeech',
      'isComplete',
      'progress',
      'gender',
      'matchedBaseVoiceId',
      'accentProfile',
      'vocalCharacteristics',
      'feedback',
    ],
  }

  const candidateModels = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const
  let interaction: any = null
  for (const modelName of candidateModels) {
    try {
      interaction = await ai.interactions.create({
        model: modelName,
        input: [
          { type: 'audio', data: payload.audioBase64, mime_type: 'audio/wav' },
          { type: 'text', text: evalPrompt },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
        store: false,
      })
      break
    } catch (err) {
      if (!isTransientSdkError(err)) throw err
    }
  }

  if (!interaction) throw new Error('Voice evaluation models unavailable')

  const rawText = interaction.output_text || ''
  let parsed: Record<string, any> = {}
  try {
    parsed = JSON.parse(rawText)
  } catch {
    const m = rawText.match(/\{[\s\S]*\}/)
    if (m) parsed = JSON.parse(m[0])
  }

  const qualifies =
    Boolean(parsed.hasValidSpeech) &&
    totalSpeechSec >= 90 &&
    totalTurns >= 8 &&
    totalWords >= 65 &&
    prevCheckpoints >= 2 &&
    Boolean(parsed.isComplete)

  const progressCap = qualifies
    ? 100
    : Math.min(
        92,
        Math.max(
          Math.min(Math.round(totalSpeechSec * 0.5 + totalTurns * 3.5), 88),
          Number(parsed.progress || 0)
        )
      )

  return {
    isComplete: qualifies,
    progress: progressCap,
    gender: parsed.gender === 'female' || parsed.gender === 'male' ? parsed.gender : 'neutral',
    matchedBaseVoiceId: String(parsed.matchedBaseVoiceId || 'Zephyr'),
    accentProfile: String(parsed.accentProfile || ''),
    vocalCharacteristics: String(parsed.vocalCharacteristics || ''),
    feedback: String(parsed.feedback || ''),
  }
}
