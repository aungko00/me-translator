import '@/lib/ws-env-patch';
import {
  Behavior,
  EndSensitivity,
  FunctionDeclaration,
  GoogleGenAI,
  InteractionStatus,
  LiveServerMessage,
  Modality,
  StartSensitivity,
  ThinkingLevel,
  Type,
} from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { resolveVoiceGender, type VoiceGender } from '@/lib/gemini-live/voice-training';
import {
  resolveTurnPatienceSilenceMs,
  type PronunciationMemoryItem,
} from '@/lib/gemini-live/pronunciation-memory';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type MemoryTurnPayload = {
  inputText?: string;
  outputText?: string;
};

type LiveSessionEntry = {
  id: string;
  session: any;
  modelUsed: string;
  voiceName: string;
  voiceGender: VoiceGender;
  controller: ReadableStreamDefaultController<Uint8Array> | null;
  queue: string[];
  closed: boolean;
  closedAt: number;
  lastActivity: number;
  heartbeatTimer: ReturnType<typeof setInterval> | null;
};

declare global {
  var __meGemini4LiveSessions: Map<string, LiveSessionEntry> | undefined;
  var __meGemini4LiveClients: Map<string, GoogleGenAI> | undefined;
}

function getSessionMap(): Map<string, LiveSessionEntry> {
  if (!globalThis.__meGemini4LiveSessions) {
    globalThis.__meGemini4LiveSessions = new Map<string, LiveSessionEntry>();
  }
  return globalThis.__meGemini4LiveSessions;
}

function getLiveAiClient(apiKey: string): GoogleGenAI {
  if (!globalThis.__meGemini4LiveClients) {
    globalThis.__meGemini4LiveClients = new Map<string, GoogleGenAI>();
  }
  const existing = globalThis.__meGemini4LiveClients.get(apiKey);
  if (existing) return existing;

  // Live API (BidiGenerateContent) requires v1beta
  const client = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  globalThis.__meGemini4LiveClients.set(apiKey, client);
  return client;
}

const encoder = new TextEncoder();

function pushSseEvent(
  entry: LiveSessionEntry,
  payload: Record<string, unknown>,
  allowWhenClosing = false
) {
  if (entry.closed && !allowWhenClosing) return;
  const line = `data: ${JSON.stringify(payload)}\n\n`;
  if (entry.controller) {
    try {
      entry.controller.enqueue(encoder.encode(line));
    } catch {
      // Stream controller already closed
    }
  } else if (entry.queue.length < 300) {
    entry.queue.push(line);
  }
}

function closeSessionEntry(id: string, immediateDelete = false) {
  const map = getSessionMap();
  const entry = map.get(id);
  if (!entry) return;

  if (!entry.closed) {
    entry.closed = true;
    entry.closedAt = Date.now();
  }

  if (entry.heartbeatTimer) {
    clearInterval(entry.heartbeatTimer);
    entry.heartbeatTimer = null;
  }

  if (entry.session) {
    const s = entry.session;
    entry.session = null;
    try {
      s.close?.();
    } catch {
      // ignore
    }
  }

  if (entry.controller) {
    try {
      entry.controller.close();
    } catch {
      // ignore
    }
    entry.controller = null;
  }

  if (immediateDelete) {
    map.delete(id);
  }
}

function cleanupStaleSessions() {
  const map = getSessionMap();
  const now = Date.now();
  for (const [id, entry] of map.entries()) {
    if (entry.closed) {
      if (now - entry.closedAt > 15 * 1000) {
        map.delete(id);
      }
      continue;
    }
    if (now - entry.lastActivity > 1000 * 60 * 15) {
      closeSessionEntry(id, true);
    }
  }
}

function resolveThinkingLevel(input: unknown): ThinkingLevel {
  switch (String(input || '').toUpperCase()) {
    case 'LOW':
      return ThinkingLevel.LOW;
    case 'MEDIUM':
      return ThinkingLevel.MEDIUM;
    case 'HIGH':
      return ThinkingLevel.HIGH;
    case 'MINIMAL':
    default:
      return ThinkingLevel.MINIMAL;
  }
}

type TrainedVoicePayload = {
  name?: string;
  baseVoiceId?: string;
  replicatedVoiceId?: string;
  gender?: string;
  accentProfile?: string;
  vocalCharacteristics?: string;
};

function buildGenderIdentityRule(gender: VoiceGender): string {
  if (gender === 'male') {
    return [
      '[AI SPEAKER VOICE GENDER & FIRST-PERSON IDENTITY: MALE]',
      'You are speaking with a MALE voice and a consistent MALE identity in EVERY language.',
      'In Myanmar (Burmese), ALWAYS refer to yourself as "ကျွန်တော်" (NEVER use "ကျွန်မ").',
      'In Thai, ALWAYS use "ผม" and polite particle "ครับ" (NEVER use ดิฉัน, ค่ะ, or คะ).',
      'In Japanese, use masculine/neutral first-person and sentence style (never feminine endings).',
      'In any grammatically gendered language (e.g. Spanish, French, Hindi, Arabic, etc.), always match masculine self-reference and adjectives for yourself.',
    ].join(' ');
  }
  if (gender === 'female') {
    return [
      '[AI SPEAKER VOICE GENDER & FIRST-PERSON IDENTITY: FEMALE]',
      'You are speaking with a FEMALE voice and a consistent FEMALE identity in EVERY language.',
      'In Myanmar (Burmese), ALWAYS refer to yourself as "ကျွန်မ" (NEVER use "ကျွန်တော်").',
      'In Thai, ALWAYS use "ดิฉัน" and polite particle "ค่ะ" / "คะ" (NEVER use ผม or ครับ).',
      'In Japanese, use feminine/neutral polite first-person style (never masculine pronouns like 僕/俺).',
      'In any grammatically gendered language (e.g. Spanish, French, Hindi, Arabic, etc.), always match feminine self-reference and adjectives for yourself.',
    ].join(' ');
  }
  return '';
}

const RECORD_PRONUNCIATION_TOOL: FunctionDeclaration = {
  name: 'record_pronunciation_check',
  description:
    'Records the learner pronunciation attempt after evaluating their spoken phonemes, syllables, and tones against a single target word or phrase so mistake memory is persisted.',
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      language: { type: Type.STRING, description: 'Language being practiced (e.g. Chinese, English, Thai).' },
      targetPhrase: { type: Type.STRING, description: 'The exact target word, letter, or phrase the learner was asked to say.' },
      phoneticReading: { type: Type.STRING, description: 'Phonetic/tone guide (e.g. zaijian / Pinyin / IPA).' },
      passed: { type: Type.BOOLEAN, description: 'True ONLY if spoken sound and tone closely match target. False if gibberish, unrelated, or mispronounced.' },
      score: { type: Type.NUMBER, description: 'Honest accuracy score 0 to 100.' },
      heardNote: { type: Type.STRING, description: 'What the learner actually sounded like.' },
      coachingTip: { type: Type.STRING, description: 'Short concrete tip for tone or mouth position.' },
    },
    required: ['language', 'targetPhrase', 'passed', 'score', 'heardNote', 'coachingTip'],
  },
};

function buildStrictCoachingRule(strictPronunciation: boolean): string {
  if (!strictPronunciation) return '';
  return [
    '[STRICT PRONUNCIATION COACH & IMMEDIATE FEEDBACK RULES]',
    '1. TEACH ONE ITEM PER TURN: Present ONLY ONE target letter, word, or short phrase at a time (for example, ask ONLY for "A (Apple)" and wait; NEVER present A, B, C together or introduce the next word until the learner repeats the current one correctly).',
    '2. WAIT PATIENTLY FOR FULL UTTERANCE: Never rush or jump to the next lesson if the learner pauses briefly mid-phrase.',
    '3. CHECK IMMEDIATELY IN THIS EXACT TURN (NO STALLING): As soon as the learner finishes speaking, IMMEDIATELY evaluate their actual spoken audio in 1-2 short, natural sentences right away. NEVER say "please wait a moment", "let me check first", "I will check that", "ခဏစောင့်ပေးပါ", or "စစ်ဆေးပါဦးမယ်".',
    '4. ZERO FALSE PRAISE / HONEST ACOUSTIC VERIFICATION: Listen carefully to the learner’s ACTUAL spoken phonemes, consonants, vowels, and lexical tones (e.g. Mandarin tones like "zàijiàn" 4th falling tone, Thai tones, Burmese aspiration, English consonant clusters). If the learner says nonsense (like "blahblah"), an unrelated word, incomplete syllables, or clearly wrong tone/pronunciation, NEVER say "Correct", "Good job", or "မှန်ပါတယ်" and NEVER move on. State honestly what you heard, pronounce the target clearly once with a short phonetic/tone cue, and ask them to repeat the SAME word.',
    '5. SILENT BACKGROUND LOGGING: Silently call record_pronunciation_check (passed=true ONLY when genuinely accurate, otherwise passed=false) in the background WITHOUT pausing, waiting, or mentioning the tool to the learner.',
    '6. ADVANCE ONLY WHEN VERIFIED: Move to the next word ONLY after the learner pronounces the current word clearly and accurately.',
  ].join('\n');
}

function buildPronunciationMemorySection(items?: Partial<PronunciationMemoryItem>[]): string {
  if (!Array.isArray(items) || items.length === 0) return '';
  const trouble = items.filter((i) => i && i.status === 'trouble' && i.targetPhrase).slice(0, 10);
  const mastered = items.filter((i) => i && i.status === 'mastered' && i.targetPhrase).slice(0, 6);
  if (trouble.length === 0 && mastered.length === 0) return '';

  const lines: string[] = ['[PRONUNCIATION & MISTAKE MEMORY]'];
  if (trouble.length > 0) {
    lines.push('Trouble items needing strict verification and practice:');
    trouble.forEach((t, idx) => {
      lines.push(
        `${idx + 1}. [${t.language || 'General'}] "${t.targetPhrase}"` +
          `${t.phoneticReading ? ` (${t.phoneticReading})` : ''}` +
          ` — Mistakes: ${t.mistakes ?? 1}, Last heard: "${t.lastHeardNote || 'off-target'}"` +
          `${t.coachingTip ? `, Tip: ${t.coachingTip}` : ''}`
      );
    });
  }
  if (mastered.length > 0) {
    lines.push(
      'Recently mastered items: ' +
        mastered.map((m) => `${m.targetPhrase} (${m.language || 'General'})`).join(', ')
    );
  }
  return lines.join('\n');
}

function buildLiveSystemInstruction({
  userInstruction,
  voiceGender,
  trainedVoice,
  memory,
  strictPronunciation = false,
  pronunciationMemory = [],
}: {
  userInstruction?: string;
  voiceGender: VoiceGender;
  trainedVoice?: TrainedVoicePayload | null;
  memory?: MemoryTurnPayload[];
  strictPronunciation?: boolean;
  pronunciationMemory?: Partial<PronunciationMemoryItem>[];
}): string {
  const customRole =
    typeof userInstruction === 'string' && userInstruction.trim().length > 0
      ? userInstruction.trim()
      : 'You are Gemini 4 Live.';

  const languageFreedomRule = [
    'LANGUAGE FREEDOM:',
    'Do NOT lock yourself to English, Myanmar, or any specific language.',
    'Listen naturally and reply directly in whichever language the user speaks or requests, and freely teach, translate, or switch between any languages.',
  ].join(' ');

  const directResponseRule = [
    'DIRECT RESPONSE RULE (NEVER CLAIM SYSTEM OR SERVER ERRORS):',
    'Never tell the user there is a "system error", "technical glitch", or "server connection problem" (never say "စနစ်ပိုင်းဆိုင်ရာ ချို့ယွင်းချက်" or "ဆာဗာချိတ်ဆက်မှု ပြဿနာ").',
    'Never stall by asking the user to "wait a moment while checking" ("ခဏစောင့်ပေးပါ" / "စစ်ဆေးပါဦးမယ်").',
    'Always answer or give pronunciation feedback directly and concisely in the current turn; if audio is unclear, simply say you did not hear it clearly and ask them to repeat once.',
  ].join(' ');

  const genderRule = buildGenderIdentityRule(voiceGender);
  const coachingRule = buildStrictCoachingRule(strictPronunciation);
  const pronMemorySection = buildPronunciationMemorySection(pronunciationMemory);

  let trainedVoiceRule = '';
  if (trainedVoice && (trainedVoice.accentProfile || trainedVoice.vocalCharacteristics)) {
    trainedVoiceRule =
      `\n\n[ACTIVE USER-TRAINED VOICE PROFILE: ${trainedVoice.name || 'Custom Voice'}]\n` +
      `Mirror the user's learned speaking style naturally: ` +
      `Accent & Cadence: ${trainedVoice.accentProfile || 'Natural conversational'}. ` +
      `Vocal Style: ${trainedVoice.vocalCharacteristics || 'Warm and steady'}.`;
  }

  const cleanMemory = Array.isArray(memory)
    ? memory
        .slice(-12)
        .filter((m) => (m?.inputText && m.inputText.trim()) || (m?.outputText && m.outputText.trim()))
    : [];

  let memorySection = '';
  if (cleanMemory.length > 0) {
    const lines = cleanMemory.map((m, idx) => {
      const parts: string[] = [];
      if (m.inputText?.trim()) parts.push(`User: ${m.inputText.trim()}`);
      if (m.outputText?.trim()) parts.push(`Assistant: ${m.outputText.trim()}`);
      return `${idx + 1}. ${parts.join(' | ')}`;
    });
    memorySection =
      `\n\n[PERSISTENT CONVERSATION MEMORY]\n` +
      `Remember the previous conversation turns seamlessly:\n` +
      lines.join('\n');
  }

  return [customRole, languageFreedomRule, directResponseRule, genderRule, coachingRule, pronMemorySection]
    .filter(Boolean)
    .join('\n\n')
    .concat(trainedVoiceRule, memorySection);
}

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId') || '';
  const map = getSessionMap();
  const entry = map.get(sessionId);

  if (!entry) {
    return NextResponse.json(
      { error: 'SESSION_NOT_FOUND', message: 'Live session expired or not found.' },
      { status: 404 }
    );
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      entry.controller = controller;
      entry.lastActivity = Date.now();

      while (entry.queue.length > 0) {
        const queued = entry.queue.shift();
        if (queued) {
          try {
            controller.enqueue(encoder.encode(queued));
          } catch {
            break;
          }
        }
      }

      if (entry.closed) {
        try {
          controller.close();
        } catch {
          // ignore
        }
        entry.controller = null;
        map.delete(sessionId);
        return;
      }

      pushSseEvent(entry, { type: 'ready', model: entry.modelUsed });

      entry.heartbeatTimer = setInterval(() => {
        if (entry.closed) return;
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          closeSessionEntry(sessionId, true);
        }
      }, 15000);
    },
    cancel() {
      closeSessionEntry(sessionId, true);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    cleanupStaleSessions();
    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    if (action === 'start') {
      const {
        voiceName = 'Zephyr',
        voiceGender: requestedGender,
        thinkingLevel: rawThinking = 'MINIMAL',
        systemInstruction = '',
        trainedVoice = null,
        memory = [],
        strictPronunciation = true,
        turnPatience = 'coach',
        pronunciationMemory = [],
        apiKey: userKey,
      } = body ?? {};

      const apiKey =
        userKey && typeof userKey === 'string' && userKey.trim().length > 0
          ? userKey.trim()
          : process.env.GEMINI_API_KEY;

      if (!apiKey) {
        return NextResponse.json(
          {
            error: 'API_KEY_MISSING',
            message:
              'Gemini API Key is required (configure it in Settings > API or server GEMINI_API_KEY).',
          },
          { status: 401 }
        );
      }

      const cleanVoice =
        typeof voiceName === 'string' && voiceName.trim().length > 0
          ? voiceName.trim()
          : 'Zephyr';

      const targetBaseVoice =
        trainedVoice?.baseVoiceId && typeof trainedVoice.baseVoiceId === 'string'
          ? trainedVoice.baseVoiceId
          : cleanVoice;

      const resolvedGender = resolveVoiceGender(
        targetBaseVoice,
        trainedVoice?.gender || requestedGender
      );

      const modelName = 'gemini-4-live';
      const liveAi = getLiveAiClient(apiKey);
      const sessionId = `g4l-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const entry: LiveSessionEntry = {
        id: sessionId,
        session: null,
        modelUsed: modelName,
        voiceName: targetBaseVoice,
        voiceGender: resolvedGender,
        controller: null,
        queue: [],
        closed: false,
        closedAt: 0,
        lastActivity: Date.now(),
        heartbeatTimer: null,
      };
      getSessionMap().set(sessionId, entry);

      const handleLiveMessage = (message: LiveServerMessage) => {
        if (entry.closed) return;
        entry.lastActivity = Date.now();
        const content = message.serverContent;

        if (content?.inputTranscription?.text) {
          pushSseEvent(entry, {
            type: 'input',
            text: content.inputTranscription.text,
          });
        }
        if (content?.outputTranscription?.text) {
          pushSseEvent(entry, {
            type: 'output',
            text: content.outputTranscription.text,
          });
        }
        for (const part of content?.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) {
            pushSseEvent(entry, {
              type: 'audio',
              data: part.inlineData.data,
            });
          }
        }
        for (const call of message.toolCall?.functionCalls ?? []) {
          if (call.name === 'record_pronunciation_check' && call.args) {
            pushSseEvent(entry, {
              type: 'pronunciationCheck',
              check: call.args,
            });
          }
          try {
            entry.session?.sendToolResponse({
              functionResponses: [
                {
                  id: call.id,
                  name: call.name,
                  response: { recorded: true },
                },
              ],
            });
          } catch {
            // ignore closed session tool response
          }
        }
        if (content?.interactionStatus) {
          pushSseEvent(entry, {
            type: 'status',
            interactionStatus:
              content.interactionStatus === InteractionStatus.IN_PROGRESS
                ? 'IN_PROGRESS'
                : 'IDLE',
          });
        }
        if (content?.interrupted) {
          pushSseEvent(entry, { type: 'interrupted' });
        }
        if (content?.turnComplete) {
          pushSseEvent(entry, { type: 'turnComplete' });
        }
      };

      try {
        const isStrict = Boolean(strictPronunciation);
        const compiledInstruction = buildLiveSystemInstruction({
          userInstruction: systemInstruction,
          voiceGender: resolvedGender,
          trainedVoice,
          memory,
          strictPronunciation: isStrict,
          pronunciationMemory: Array.isArray(pronunciationMemory)
            ? pronunciationMemory
            : [],
        });

        const speechVoiceConfig =
          trainedVoice?.replicatedVoiceId &&
          typeof trainedVoice.replicatedVoiceId === 'string'
            ? { voice: trainedVoice.replicatedVoiceId }
            : {
                prebuiltVoiceConfig: {
                  voiceName: targetBaseVoice,
                },
              };

        const silenceMs = resolveTurnPatienceSilenceMs(turnPatience);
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
                turnPatience === 'fast'
                  ? EndSensitivity.END_SENSITIVITY_HIGH
                  : EndSensitivity.END_SENSITIVITY_LOW,
              silenceDurationMs: silenceMs,
            },
          },
          systemInstruction: compiledInstruction,
        };

        // Elevate MINIMAL -> LOW automatically in strict coaching mode for fast pronunciation checks & non-blocking tool calls without stalling
        const requestedLevel = resolveThinkingLevel(rawThinking);
        const effectiveLevel =
          isStrict && requestedLevel === ThinkingLevel.MINIMAL
            ? ThinkingLevel.LOW
            : requestedLevel;

        if (effectiveLevel !== ThinkingLevel.MINIMAL) {
          connectConfig.thinkingConfig = { thinkingLevel: effectiveLevel };
          if (isStrict) {
            connectConfig.tools = [{ functionDeclarations: [RECORD_PRONUNCIATION_TOOL] }];
          }
        }

        const session = await liveAi.live.connect({
          model: modelName,
          config: connectConfig as any,
          callbacks: {
            onmessage: handleLiveMessage,
            onerror: (err: any) => {
              const errMsg = String(err?.message || 'Gemini Live stream error');
              pushSseEvent(entry, { type: 'error', message: errMsg }, true);
            },
            onclose: (ev: any) => {
              if (!entry.closed) {
                const reason = ev?.reason ? String(ev.reason) : '';
                pushSseEvent(entry, { type: 'closed', reason }, true);
                closeSessionEntry(sessionId, false);
              }
            },
          },
        });

        entry.session = session;
      } catch (err: any) {
        closeSessionEntry(sessionId, true);
        const msg = String(err?.message || 'Failed to connect to Gemini 4 Live API.');
        const lower = msg.toLowerCase();
        const status =
          lower.includes('api_key_invalid') ||
          lower.includes('api key not valid') ||
          lower.includes('401')
            ? 401
            : lower.includes('permission_denied') || lower.includes('403')
              ? 403
              : lower.includes('resource_exhausted') || lower.includes('429')
                ? 429
                : lower.includes('not_found') || lower.includes('404')
                  ? 404
                  : 502;
        return NextResponse.json(
          {
            error: 'LIVE_CONNECT_FAILED',
            message: msg,
          },
          { status }
        );
      }

      return NextResponse.json({
        sessionId,
        modelUsed: entry.modelUsed,
      });
    }

    if (action === 'audio') {
      const { sessionId, audio } = body ?? {};
      const entry = getSessionMap().get(String(sessionId || ''));
      if (!entry || entry.closed || !entry.session) {
        return NextResponse.json({ error: 'SESSION_NOT_FOUND' }, { status: 404 });
      }
      if (typeof audio === 'string' && audio.length > 0) {
        entry.lastActivity = Date.now();
        entry.session.sendRealtimeInput({
          audio: { data: audio, mimeType: 'audio/pcm;rate=16000' },
        });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'video') {
      const { sessionId, video } = body ?? {};
      const entry = getSessionMap().get(String(sessionId || ''));
      if (!entry || entry.closed || !entry.session) {
        return NextResponse.json({ error: 'SESSION_NOT_FOUND' }, { status: 404 });
      }
      if (typeof video === 'string' && video.length > 0) {
        entry.lastActivity = Date.now();
        entry.session.sendRealtimeInput({
          video: { data: video, mimeType: 'image/jpeg' },
        });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'text') {
      const { sessionId, text } = body ?? {};
      const entry = getSessionMap().get(String(sessionId || ''));
      if (!entry || entry.closed || !entry.session) {
        return NextResponse.json({ error: 'SESSION_NOT_FOUND' }, { status: 404 });
      }
      if (typeof text === 'string' && text.trim().length > 0) {
        entry.lastActivity = Date.now();
        entry.session.sendRealtimeInput({ text: text.trim() });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'context') {
      const {
        sessionId,
        systemInstruction,
        voiceGender,
        trainedVoice,
        memory,
        strictPronunciation = true,
        pronunciationMemory = [],
      } = body ?? {};
      const entry = getSessionMap().get(String(sessionId || ''));
      if (!entry || entry.closed || !entry.session) {
        return NextResponse.json({ error: 'SESSION_NOT_FOUND' }, { status: 404 });
      }
      const resolvedGender = resolveVoiceGender(
        trainedVoice?.baseVoiceId || entry.voiceName,
        trainedVoice?.gender || voiceGender || entry.voiceGender
      );
      entry.voiceGender = resolvedGender;
      const compiledInstruction = buildLiveSystemInstruction({
        userInstruction: systemInstruction,
        voiceGender: resolvedGender,
        trainedVoice,
        memory,
        strictPronunciation: Boolean(strictPronunciation),
        pronunciationMemory: Array.isArray(pronunciationMemory)
          ? pronunciationMemory
          : [],
      });
      entry.lastActivity = Date.now();
      entry.session.sendContextUpdate({
        systemInstruction: compiledInstruction,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'stop') {
      const { sessionId } = body ?? {};
      if (sessionId) {
        closeSessionEntry(String(sessionId), true);
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'INVALID_ACTION' }, { status: 400 });
  } catch (error: any) {
    console.error('Gemini Live route error:', error);
    return NextResponse.json(
      { error: String(error?.message || 'Gemini Live request failed') },
      { status: 500 }
    );
  }
}
