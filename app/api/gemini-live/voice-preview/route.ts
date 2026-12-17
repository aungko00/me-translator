import '@/lib/ws-env-patch';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { getAppLanguageOption } from '@/lib/languages';
import { resolveVoiceGender, type VoiceGender } from '@/lib/gemini-live/voice-training';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

declare global {
  var __meAudioPreviewClients: Map<string, GoogleGenAI> | undefined;
}

function getBetaClient(apiKey: string): GoogleGenAI {
  if (!globalThis.__meAudioPreviewClients) {
    globalThis.__meAudioPreviewClients = new Map<string, GoogleGenAI>();
  }
  const existing = globalThis.__meAudioPreviewClients.get(apiKey);
  if (existing) return existing;

  // gemini-3.8-flash-lite-tts and gemini-4-live require v1beta
  const client = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  globalThis.__meAudioPreviewClients.set(apiKey, client);
  return client;
}

function wrapPcm24kAsWavBase64(pcmChunks: Buffer[]): string {
  const pcmData = Buffer.concat(pcmChunks);
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmData.length, 40);

  return Buffer.concat([header, pcmData]).toString('base64');
}

async function fallbackLiveVoicePreview(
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
        : '';

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let finished = false;
    let sessionRef: any = null;

    const done = (result: string | null) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        sessionRef?.close?.();
      } catch {
        // ignore
      }
      resolve(result);
    };

    const timer = setTimeout(() => {
      done(chunks.length > 0 ? wrapPcm24kAsWavBase64(chunks) : null);
    }, 9000);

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
                chunks.push(Buffer.from(part.inlineData.data, 'base64'));
              }
            }
            if (message.serverContent?.turnComplete) {
              done(chunks.length > 0 ? wrapPcm24kAsWavBase64(chunks) : null);
            }
          },
          onerror: () => done(null),
          onclose: () => done(chunks.length > 0 ? wrapPcm24kAsWavBase64(chunks) : null),
        },
      })
      .then((session) => {
        sessionRef = session;
        if (finished) {
          session.close?.();
          return;
        }
        session.sendRealtimeInput({ text: sampleText });
      })
      .catch(() => done(null));
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      voiceName = 'Zephyr',
      voiceGender,
      appLang = 'en',
      trainedVoice = null,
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

    const cleanVoice =
      trainedVoice?.replicatedVoiceId &&
      typeof trainedVoice.replicatedVoiceId === 'string'
        ? trainedVoice.replicatedVoiceId
        : trainedVoice?.baseVoiceId &&
            typeof trainedVoice.baseVoiceId === 'string'
          ? trainedVoice.baseVoiceId
          : typeof voiceName === 'string' && voiceName.trim().length > 0
            ? voiceName.trim()
            : 'Zephyr';

    const resolvedGender = resolveVoiceGender(
      trainedVoice?.baseVoiceId || cleanVoice,
      trainedVoice?.gender || voiceGender
    );

    const trainedStyle =
      trainedVoice && (trainedVoice.accentProfile || trainedVoice.vocalCharacteristics)
        ? `${trainedVoice.accentProfile || ''}. ${trainedVoice.vocalCharacteristics || ''}`.trim()
        : '';
    const genderHint =
      resolvedGender === 'male'
        ? 'Natural adult male speaker tone'
        : resolvedGender === 'female'
          ? 'Natural adult female speaker tone'
          : '';
    const styleNote = [genderHint, trainedStyle].filter(Boolean).join('. ');

    const appLangOpt = getAppLanguageOption(typeof appLang === 'string' ? appLang : 'en');
    const sampleText = appLangOpt.voiceSample;
    const langCode = appLangOpt.speechLang;

    const audioAi = getBetaClient(apiKey);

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
      });

      if (interaction.output_audio?.data) {
        return NextResponse.json({
          audioBase64: interaction.output_audio.data,
          mimeType: interaction.output_audio.mime_type || 'audio/wav',
          voiceName: cleanVoice,
          voiceGender: resolvedGender,
          source: 'tts',
        });
      }
    } catch {
      // Fall through to Gemini 4 Live audio fallback
    }

    const liveFallbackWav = await fallbackLiveVoicePreview(
      audioAi,
      cleanVoice,
      sampleText,
      resolvedGender
    );
    if (liveFallbackWav) {
      return NextResponse.json({
        audioBase64: liveFallbackWav,
        mimeType: 'audio/wav',
        voiceName: cleanVoice,
        voiceGender: resolvedGender,
        source: 'live',
      });
    }

    return NextResponse.json(
      {
        error: 'PREVIEW_FAILED',
        message: 'Could not generate a preview for this voice.',
      },
      { status: 502 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: String(error?.message || 'Voice preview failed') },
      { status: 500 }
    );
  }
}
