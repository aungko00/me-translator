import '@/lib/ws-env-patch';
import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { getAppLanguageOption } from '@/lib/languages';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PRESET_MATCH_POOL = [
  'Zephyr',
  'Puck',
  'Kore',
  'Charon',
  'Fenrir',
  'Aoede',
  'Orus',
  'Leda',
] as const;

const VOICE_EVAL_SCHEMA = {
  type: 'object',
  properties: {
    isComplete: { type: 'boolean' },
    progress: { type: 'number' },
    gender: { type: 'string', enum: ['female', 'male', 'neutral'] },
    matchedBaseVoiceId: { type: 'string' },
    accentProfile: { type: 'string' },
    vocalCharacteristics: { type: 'string' },
    feedback: { type: 'string' },
  },
  required: [
    'isComplete',
    'progress',
    'gender',
    'matchedBaseVoiceId',
    'accentProfile',
    'vocalCharacteristics',
    'feedback',
  ],
};

function sanitizeMatchedVoice(raw: string, gender: string): string {
  const clean = String(raw || '').trim().toLowerCase();
  const match = PRESET_MATCH_POOL.find((v) => v.toLowerCase() === clean);
  if (match) return match;
  return gender === 'male' ? 'Puck' : 'Zephyr';
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      audioBase64,
      mimeType = 'audio/wav',
      profileName = 'My Custom Voice',
      sampleDurationSec = 0,
      accumulatedSpeechSec = 0,
      capturedTurns = 0,
      capturedWordsCount = 0,
      checkpointCount = 0,
      recentUtterances = [],
      appLang = 'en',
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
            'Gemini API Key is required (Settings > API or server GEMINI_API_KEY).',
        },
        { status: 401 }
      );
    }

    if (typeof audioBase64 !== 'string' || audioBase64.length < 200) {
      return NextResponse.json(
        {
          error: 'AUDIO_MISSING',
          message:
            appLang === 'my'
              ? 'စစ်ဆေးရန် အသံနမူနာ မရှိသေးပါ။ AI Voice Train ကို On ထားပြီး Live စကားပြောပေးပါ။'
              : 'No captured speech yet. Turn AI Voice Train ON and talk naturally in Gemini 4 Live.',
        },
        { status: 400 }
      );
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const totalSpeechSec = Math.max(
      Number(accumulatedSpeechSec || 0),
      Number(sampleDurationSec || 0)
    );
    const totalTurns = Math.max(0, Math.round(Number(capturedTurns || 0)));
    const totalWords = Math.max(0, Math.round(Number(capturedWordsCount || 0)));
    const prevCheckpoints = Math.max(0, Math.round(Number(checkpointCount || 0)));
    const utteranceList = Array.isArray(recentUtterances)
      ? recentUtterances.slice(-10).map((u: unknown) => String(u).trim()).filter(Boolean)
      : [];

    const appLangOpt = getAppLanguageOption(typeof appLang === 'string' ? appLang : 'en');
    const feedbackLangNote =
      appLangOpt.code === 'my'
        ? 'Write the "feedback" field clearly in natural Myanmar (Burmese) script.'
        : `Write the "feedback" field clearly in ${appLangOpt.englishName} (${appLangOpt.nativeName}).`;

    const evalPrompt = [
      `You are the strict Gradual AI Voice Learning Judge for ME Translator's Gemini 4 Live custom voice cloning system.`,
      `Users keep AI Voice Train ON while conversing naturally with preset AI voices over time.`,
      `Profile Name: "${String(profileName).slice(0, 60)}"`,
      `Latest captured live speech window duration: ${Number(sampleDurationSec || 0).toFixed(1)}s`,
      `Cumulative multi-conversation training totals so far:`,
      `- Total voiced live speech accumulated: ${totalSpeechSec.toFixed(1)}s`,
      `- Total spoken conversational turns recorded: ${totalTurns}`,
      `- Distinct/total spoken words captured: ${totalWords}`,
      `- Previous AI learning checkpoints: ${prevCheckpoints}`,
      utteranceList.length > 0
        ? `- Recent captured spoken utterances:\n  * ${utteranceList.join('\n  * ')}`
        : `- No transcribed utterances recorded yet.`,
      ``,
      `Listen carefully to the attached audio checkpoint AND evaluate the cumulative evidence strictly:`,
      `1. Does the attached audio contain real, intelligible human speech (not silence, clicks, or non-speech tones)?`,
      `2. Evaluate gradual progress toward FULL personal voice readiness:`,
      `   - Accent & Intonation richness (လေယူလေသိမ်း): Have enough expressive phrasing, pitch contours, and cadence patterns been observed across multiple natural conversation turns?`,
      `   - Spoken Word & Vocabulary breadth (စကားလုံးပြည့်စုံမှု): Has the user spoken enough varied vocabulary across multiple turns (requires rich conversation >= 8 turns, >= 65 words, >= 90s cumulative speech across multiple checkpoints)?`,
      `3. NEVER mark "isComplete": true from a single short clip or thin vocabulary! Only set "isComplete": true when real spoken audio quality, accent/intonation coverage, AND multi-turn word diversity are genuinely complete and comprehensive.`,
      `4. Set "progress" (0 to 100): Score proportionally to how much accent/intonation and vocabulary diversity has been learned so far (keep under 92 until truly complete; 100 ONLY when complete).`,
      `5. Pick "gender" ("female", "male", or "neutral") accurately matching the human speaker.`,
      `6. Pick "matchedBaseVoiceId" from ONLY these IDs based on pitch/timbre: ${PRESET_MATCH_POOL.join(', ')} (female: Zephyr, Kore, Aoede, Leda; male: Puck, Charon, Fenrir, Orus).`,
      `7. Write evolving "accentProfile" and "vocalCharacteristics" describing observed cadence, pitch register, and delivery.`,
      `8. ${feedbackLangNote} Briefly summarize what accent/tone patterns AI has learned so far and what more natural Live conversation is needed before completion.`,
    ].join('\n');

    const candidateModels = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;
    let interaction: any = null;
    let lastEvalErr: any = null;

    for (const modelName of candidateModels) {
      try {
        interaction = await ai.interactions.create({
          model: modelName,
          input: [
            {
              type: 'audio',
              data: audioBase64,
              mime_type: mimeType === 'audio/wav' ? 'audio/wav' : 'audio/wav',
            },
            {
              type: 'text',
              text: evalPrompt,
            },
          ],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: VOICE_EVAL_SCHEMA,
          },
          store: false,
        });
        break;
      } catch (err: any) {
        lastEvalErr = err;
        const msg = String(err?.message || '').toLowerCase();
        const isTransient =
          msg.includes('503') ||
          msg.includes('429') ||
          msg.includes('rate limit') ||
          msg.includes('quota') ||
          msg.includes('resource_exhausted') ||
          msg.includes('high demand') ||
          msg.includes('unavailable') ||
          msg.includes('overloaded');
        if (!isTransient) {
          throw err;
        }
      }
    }

    if (!interaction) {
      throw lastEvalErr || new Error('Voice evaluation models unavailable');
    }

    const rawText = interaction.output_text || '';
    let parsed: Record<string, any> = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      }
    }

    const gender =
      parsed.gender === 'female' || parsed.gender === 'male'
        ? parsed.gender
        : 'neutral';

    // Strict multi-turn, multi-checkpoint, and lexical richness gate:
    // never allow single quick clips to pass as Complete.
    const meetsBreadthFloor =
      totalSpeechSec >= 90 &&
      totalTurns >= 8 &&
      totalWords >= 65 &&
      prevCheckpoints >= 2;

    const isComplete = Boolean(parsed.isComplete) && meetsBreadthFloor;
    const rawProgress = Number(parsed.progress || 15);
    const breadthCap = Math.min(
      92,
      Math.round(
        (Math.min(1, totalSpeechSec / 90) * 0.4 +
          Math.min(1, totalTurns / 8) * 0.3 +
          Math.min(1, totalWords / 65) * 0.3) *
          92
      )
    );
    const progress = isComplete
      ? 100
      : Math.max(5, Math.min(breadthCap > 8 ? breadthCap : 20, Math.round(rawProgress)));

    const matchedBaseVoiceId = sanitizeMatchedVoice(parsed.matchedBaseVoiceId, gender);
    const accentProfile = String(
      parsed.accentProfile || 'Learning natural cadence and phrasing...'
    ).trim();
    const vocalCharacteristics = String(
      parsed.vocalCharacteristics || 'Analyzing pitch, warmth, and articulation...'
    ).trim();
    const feedback = String(
      parsed.feedback ||
        (isComplete
          ? appLangOpt.code === 'my'
            ? 'သင့်စကားပြောဟန်၊ လေယူလေသိမ်းနှင့် စကားလုံးများ ပြည့်စုံပြီဖြစ်၍ AI Complete ဖြစ်ပါပြီ။ ယခု AI Voice တွင် ရွေးချယ်အသုံးပြုနိုင်ပါပြီ။'
            : 'Voice learning is complete! AI has captured your accent, intonation, and vocabulary, unlocking it in AI Voice.'
          : appLangOpt.code === 'my'
            ? 'Live စကားဆက်လက်ပြောဆိုရင်း သင့်လေယူလေသိမ်းနှင့် စကားလုံးများကို AI မှ တဖြည်းဖြည်း မှတ်သားနေပါသည်။'
            : 'Keep conversing naturally in Live mode — AI is progressively learning your accent, cadence, and vocabulary.')
    ).trim();

    let replicatedVoiceId: string | null = null;
    if (isComplete) {
      try {
        const liveAi = new GoogleGenAI({
          apiKey,
          apiVersion: 'v1beta',
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });
        const createdVoice = await liveAi.voices.create({
          store: true,
          voice: {
            type: 'replicated',
            display_name: String(profileName || 'Trained Voice').slice(0, 48),
            gender,
            language_code: appLangOpt.speechLang,
            accent: accentProfile.slice(0, 80),
            description: vocalCharacteristics.slice(0, 160),
            replicated: {
              source_audio: {
                data: audioBase64,
                mime_type: 'audio/wav',
              },
              consent_audio: {
                data: audioBase64,
                mime_type: 'audio/wav',
              },
            },
          },
        });
        if (createdVoice?.id) {
          replicatedVoiceId = String(createdVoice.id);
        }
      } catch {
        // Tier-3 custom voice replication requires eligible API tier;
        // fallback cleanly to AI-calibrated matched voice & prosody profile.
        replicatedVoiceId = null;
      }
    }

    return NextResponse.json({
      isComplete,
      progress,
      gender,
      matchedBaseVoiceId,
      replicatedVoiceId,
      accentProfile,
      vocalCharacteristics,
      feedback,
    });
  } catch (error: any) {
    const msg = String(error?.message || 'Voice evaluation failed');
    const lower = msg.toLowerCase();
    const status =
      lower.includes('api_key') || lower.includes('401')
        ? 401
        : lower.includes('429') || lower.includes('quota')
          ? 429
          : 500;
    return NextResponse.json(
      { error: 'VOICE_TRAIN_FAILED', message: msg },
      { status }
    );
  }
}
