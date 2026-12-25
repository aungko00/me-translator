import '@/lib/ws-env-patch';
import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { getAppLanguageOption } from '@/lib/languages';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PRONUNCIATION_JUDGE_SCHEMA = {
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
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      audioBase64,
      mimeType = 'audio/wav',
      targetPhrase = '',
      language = 'General',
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
              ? 'စစ်ဆေးရန် အသံမတွေ့သေးပါ။ ကျေးဇူးပြု၍ မိုက်ဖွင့်ပြီး အသံထွက်ပြောကြည့်ပါ။'
              : 'No spoken audio captured yet. Speak clearly and try again.',
        },
        { status: 400 }
      );
    }

    const cleanTarget = String(targetPhrase || '').trim();
    const cleanLanguage = String(language || 'General').trim() || 'General';
    if (!cleanTarget) {
      return NextResponse.json(
        {
          error: 'TARGET_MISSING',
          message:
            appLang === 'my'
              ? 'စစ်ဆေးလိုသော ပစ်မှတ်စကားလုံး မရှိသေးပါ။'
              : 'Target word or phrase is required.',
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

    const appLangOpt = getAppLanguageOption(typeof appLang === 'string' ? appLang : 'en');
    const feedbackLangNote =
      appLangOpt.code === 'my'
        ? 'Write "issueDetail" and "coachingTip" clearly in natural Myanmar (Burmese).'
        : `Write "issueDetail" and "coachingTip" clearly in ${appLangOpt.englishName} (${appLangOpt.nativeName}).`;

    const evalPrompt = [
      `You are a strict multilingual phonetic, tonal, and pronunciation examiner.`,
      `Target Language: ${cleanLanguage}`,
      `Expected Target Word / Phrase: "${cleanTarget}"`,
      ``,
      `Listen ONLY to the actual raw audio attached. Be completely honest and strict:`,
      `1. Write "heardText" as what the speaker ACTUALLY uttered acoustically (e.g., if they said nonsense like "blahblah", silence, noise, or an unrelated word, state that honestly).`,
      `2. Compare phonemes (initial consonants, vowels, final consonants, syllable count, stress) AND lexical tones (e.g., Chinese 4 tones like "zàijiàn", Thai tones, etc.) strictly against "${cleanTarget}".`,
      `3. Set "passed": true ONLY if the speaker clearly and intelligibly pronounced "${cleanTarget}" (score >= 78). If they spoke gibberish ("blahblah"), skipped syllables, pronounced the wrong word, or used a clearly wrong tone, set "passed": false and score <= 55.`,
      `4. Set "targetReading" to a clear phonetic guide (e.g. Pinyin with tone marks, IPA, or simple syllable guide).`,
      `5. ${feedbackLangNote} Explain briefly what sounded off in "issueDetail" and give 1 concrete mouth/tongue/tone fix in "coachingTip".`,
    ].join('\n');

    const candidateModels = [
      { name: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' as const },
      { name: 'gemini-4-hydrogen', thinkingLevel: 'low' as const },
      { name: 'gemini-helium', thinkingLevel: 'minimal' as const },
    ] as const;
    let interaction: any = null;
    let lastErr: any = null;

    for (const candidate of candidateModels) {
      try {
        interaction = await ai.interactions.create({
          model: candidate.name,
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
          generation_config: { thinking_level: candidate.thinkingLevel },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: PRONUNCIATION_JUDGE_SCHEMA,
          },
          store: false,
        });
        break;
      } catch (err: any) {
        lastErr = err;
        const msg = String(err?.message || '').toLowerCase();
        const isTransient =
          msg.includes('503') ||
          msg.includes('429') ||
          msg.includes('404') ||
          msg.includes('not found') ||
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
      throw lastErr || new Error('Pronunciation judge models unavailable');
    }

    const rawText = interaction.output_text || '';
    let parsed: Record<string, any> = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const m = rawText.match(/\{[\s\S]*\}/);
      if (m) parsed = JSON.parse(m[0]);
    }

    const score = Number.isFinite(Number(parsed.score))
      ? Math.max(0, Math.min(100, Math.round(Number(parsed.score))))
      : parsed.passed
        ? 85
        : 30;
    const passed = Boolean(parsed.passed) && score >= 75;

    return NextResponse.json({
      passed,
      score,
      targetPhrase: cleanTarget,
      language: cleanLanguage,
      heardText: String(parsed.heardText || '').trim(),
      targetReading: String(parsed.targetReading || cleanTarget).trim(),
      issueDetail: String(parsed.issueDetail || '').trim(),
      coachingTip: String(parsed.coachingTip || '').trim(),
    });
  } catch (error: any) {
    console.error('Pronunciation check route error:', error);
    return NextResponse.json(
      {
        error: 'PRONUNCIATION_CHECK_FAILED',
        message: String(error?.message || 'Pronunciation check failed.'),
      },
      { status: 500 }
    );
  }
}
