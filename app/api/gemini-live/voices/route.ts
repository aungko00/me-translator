import '@/lib/ws-env-patch';
import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import {
  CURATED_STUDIO_VOICES,
  mergeLiveVoicesWithCatalog,
  type LiveVoiceCatalogItem,
} from '@/lib/gemini-live/voices-catalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export type LiveVoiceOption = LiveVoiceCatalogItem;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const userKey = body?.apiKey;
    const apiKey =
      userKey && typeof userKey === 'string' && userKey.trim().length > 0
        ? userKey.trim()
        : process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json({ voices: CURATED_STUDIO_VOICES, source: 'fallback' });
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
      return NextResponse.json({ voices: CURATED_STUDIO_VOICES, source: 'fallback' });
    }

    return NextResponse.json({
      voices: mergeLiveVoicesWithCatalog(apiVoices),
      source: 'liveAi',
    });
  } catch {
    return NextResponse.json({ voices: CURATED_STUDIO_VOICES, source: 'fallback' });
  }
}
