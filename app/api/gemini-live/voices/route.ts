import '@/lib/ws-env-patch';
import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface LiveVoiceOption {
  id: string;
  display_name: string;
  gender: string;
  accent?: string;
  description?: string;
}

const FALLBACK_VOICES: LiveVoiceOption[] = [
  { id: 'Zephyr', display_name: 'Zephyr', gender: 'female', accent: 'Neutral', description: 'Bright, articulate conversational voice' },
  { id: 'Puck', display_name: 'Puck', gender: 'male', accent: 'Neutral', description: 'Upbeat, natural adult male voice' },
  { id: 'Kore', display_name: 'Kore', gender: 'female', accent: 'Neutral', description: 'Warm, balanced adult female voice' },
  { id: 'Charon', display_name: 'Charon', gender: 'male', accent: 'Neutral', description: 'Deep, steady broadcast male voice' },
  { id: 'Fenrir', display_name: 'Fenrir', gender: 'male', accent: 'Neutral', description: 'Expressive, resonant male voice' },
  { id: 'Aoede', display_name: 'Aoede', gender: 'female', accent: 'Neutral', description: 'Calm, smooth narrative female voice' },
  { id: 'Orus', display_name: 'Orus', gender: 'male', accent: 'Neutral', description: 'Crisp, clear studio male voice' },
  { id: 'Leda', display_name: 'Leda', gender: 'female', accent: 'Neutral', description: 'Gentle, youthful female voice' },
];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const userKey = body?.apiKey;
    const apiKey =
      userKey && typeof userKey === 'string' && userKey.trim().length > 0
        ? userKey.trim()
        : process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json({ voices: FALLBACK_VOICES, source: 'fallback' });
    }

    const liveAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const result = await liveAi.voices.list({
      type: ['prebuilt'],
      page_size: 80,
    });

    const apiVoices: LiveVoiceOption[] = (result.voices ?? [])
      .filter((v) => v.id)
      .map((v) => ({
        id: String(v.id),
        display_name: String(v.display_name || v.id),
        gender: String(v.gender || 'neutral').toLowerCase(),
        accent: v.accent ? String(v.accent) : undefined,
        description: v.description ? String(v.description) : undefined,
      }));

    if (apiVoices.length === 0) {
      return NextResponse.json({ voices: FALLBACK_VOICES, source: 'fallback' });
    }

    // Ensure classic preset voices are always selectable even when page 1 is alphabetical
    const classicById = new Map<string, LiveVoiceOption>();
    for (const c of FALLBACK_VOICES) {
      classicById.set(c.id.toLowerCase(), c);
    }

    const byId = new Map<string, LiveVoiceOption>();
    for (const v of apiVoices) {
      byId.set(v.id.toLowerCase(), v);
    }

    const priorityOrder = ['zephyr', 'puck', 'kore', 'charon', 'fenrir', 'aoede', 'orus', 'leda'];
    const merged: LiveVoiceOption[] = [];
    const seen = new Set<string>();

    for (const key of priorityOrder) {
      const item = byId.get(key) || classicById.get(key);
      if (item) {
        merged.push(item);
        seen.add(item.id.toLowerCase());
      }
    }

    for (const v of apiVoices) {
      if (!seen.has(v.id.toLowerCase())) {
        merged.push(v);
        seen.add(v.id.toLowerCase());
      }
    }

    return NextResponse.json({ voices: merged, source: 'liveAi' });
  } catch {
    return NextResponse.json({ voices: FALLBACK_VOICES, source: 'fallback' });
  }
}
