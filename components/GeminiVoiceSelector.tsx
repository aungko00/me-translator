'use client'

import React, { useState, useRef, useEffect, useMemo } from 'react'
import {
  Play,
  Square,
  Loader2,
  Check,
  ChevronDown,
  Search,
  Volume2,
  Lock,
  Sparkles,
  Mic,
} from 'lucide-react'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import {
  type TrainedVoiceProfile,
  isTrainedVoiceId,
  toTrainedVoiceOptionId,
  resolveVoiceGender,
} from '@/lib/gemini-live/voice-training'
import { isRunningInsideCapacitor } from '@/lib/app-update'
import { previewLiveVoiceDirect } from '@/lib/gemini-live/capacitor-direct'
import {
  localizeVoiceName,
  localizeVoiceAccent,
} from '@/lib/gemini-live/voices-catalog'

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export interface LiveVoiceItem {
  id: string
  display_name: string
  gender: string
  accent?: string
  description?: string
}

interface GeminiVoiceSelectorProps {
  voices: LiveVoiceItem[]
  trainedVoices?: TrainedVoiceProfile[]
  selectedVoiceId: string
  onSelectVoice: (voiceId: string) => void
  onOpenVoiceTrainer?: () => void
  disabled?: boolean
  appLang: string
  geminiApiKey: string
  isCyber: boolean
  isBrutal: boolean
  isGlass: boolean
  themeConfig: {
    bg: string
    text: string
    textMuted: string
    accent: string
    accentText: string
    border: string
    input: string
    icon: string
    isDark: boolean
  }
  themeHover: {
    primary: string
    surface: string
    icon: string
  }
  onPreviewError?: (message: string) => void
}

export default function GeminiVoiceSelector({
  voices,
  trainedVoices = [],
  selectedVoiceId,
  onSelectVoice,
  onOpenVoiceTrainer,
  disabled = false,
  appLang,
  geminiApiKey,
  isCyber,
  isBrutal,
  isGlass,
  themeConfig,
  themeHover,
  onPreviewError,
}: GeminiVoiceSelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [genderFilter, setGenderFilter] = useState<'all' | 'female' | 'male'>('all')
  const [loadingVoiceId, setLoadingVoiceId] = useState<string | null>(null)
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const previewCacheRef = useRef<Map<string, string>>(new Map())
  const isMy = appLang === 'my'

  const selectedTrainedProfile = useMemo(() => {
    if (!isTrainedVoiceId(selectedVoiceId)) return null
    return (
      trainedVoices.find(
        (p) => toTrainedVoiceOptionId(p.id) === selectedVoiceId && p.status === 'complete'
      ) || null
    )
  }, [trainedVoices, selectedVoiceId])

  const selectedPresetVoice = useMemo(
    () =>
      voices.find((v) => v.id.toLowerCase() === selectedVoiceId.toLowerCase()) ||
      voices[0],
    [voices, selectedVoiceId]
  )

  const filteredTrainedVoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return trainedVoices.filter((p) => {
      if (genderFilter !== 'all' && p.gender.toLowerCase() !== genderFilter) {
        return false
      }
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.accentProfile.toLowerCase().includes(q) ||
        p.baseVoiceId.toLowerCase().includes(q) ||
        p.gender.toLowerCase().includes(q)
      )
    })
  }, [trainedVoices, searchQuery, genderFilter])

  const filteredVoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return voices.filter((v) => {
      if (genderFilter !== 'all' && v.gender.toLowerCase() !== genderFilter) {
        return false
      }
      if (!q) return true
      const localized = localizeVoiceName(v.id, appLang, v.display_name).toLowerCase()
      const localizedAccent = localizeVoiceAccent(v.accent, appLang).toLowerCase()
      return (
        localized.includes(q) ||
        v.display_name.toLowerCase().includes(q) ||
        v.id.toLowerCase().includes(q) ||
        localizedAccent.includes(q) ||
        (v.accent && v.accent.toLowerCase().includes(q)) ||
        v.gender.toLowerCase().includes(q)
      )
    })
  }, [voices, searchQuery, genderFilter, appLang])

  const stopPreviewAudio = () => {
    if (audioRef.current) {
      try {
        audioRef.current.pause()
        audioRef.current.currentTime = 0
      } catch {
        // ignore
      }
      audioRef.current = null
    }
    setPlayingVoiceId(null)
  }

  useEffect(() => {
    return () => {
      stopPreviewAudio()
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const handleOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setIsOpen(false)
        stopPreviewAudio()
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [isOpen])

  const playAudioPreview = async (
    previewKey: string,
    payload: {
      voiceName: string
      voiceGender?: string
      trainedVoice?: TrainedVoiceProfile | null
    }
  ) => {
    if (playingVoiceId === previewKey) {
      stopPreviewAudio()
      return
    }

    stopPreviewAudio()
    setLoadingVoiceId(previewKey)

    try {
      const cacheKey = payload.trainedVoice
        ? `${previewKey}:${payload.trainedVoice.updatedAt}:${appLang}`
        : `${previewKey}:${appLang}`
      let audioDataUrl = previewCacheRef.current.get(cacheKey)

      if (!audioDataUrl) {
        const resolvedGender = resolveVoiceGender(
          payload.voiceName,
          payload.voiceGender || payload.trainedVoice?.gender
        )
        if (isRunningInsideCapacitor()) {
          const direct = await previewLiveVoiceDirect({
            voiceName: payload.voiceName,
            voiceGender: resolvedGender,
            appLang,
            trainedVoice: payload.trainedVoice || null,
            apiKey: geminiApiKey,
          })
          const mime = direct.mimeType || 'audio/wav'
          audioDataUrl = `data:${mime};base64,${direct.audioBase64}`
        } else {
          const res = await fetch('/api/gemini-live/voice-preview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              voiceName: payload.voiceName,
              voiceGender: resolvedGender,
              appLang,
              trainedVoice: payload.trainedVoice || null,
              apiKey: geminiApiKey,
            }),
          })
          const data = await res.json().catch(() => ({}))
          if (!res.ok || !data?.audioBase64) {
            throw new Error(
              data?.message ||
                data?.error ||
                (isMy
                  ? 'အသံနမူနာ ဖွင့်မရပါ။'
                  : 'Could not generate voice preview.')
            )
          }
          const mime = data.mimeType || 'audio/wav'
          audioDataUrl = `data:${mime};base64,${data.audioBase64}`
        }
        previewCacheRef.current.set(cacheKey, audioDataUrl)
      }

      const audio = new Audio(audioDataUrl)
      audioRef.current = audio
      setPlayingVoiceId(previewKey)
      audio.onended = () => {
        if (audioRef.current === audio) {
          audioRef.current = null
        }
        setPlayingVoiceId((curr) => (curr === previewKey ? null : curr))
      }
      audio.onerror = () => {
        if (audioRef.current === audio) {
          audioRef.current = null
        }
        setPlayingVoiceId((curr) => (curr === previewKey ? null : curr))
      }
      await audio.play()
    } catch (err: any) {
      setPlayingVoiceId(null)
      onPreviewError?.(
        String(
          err?.message ||
            (isMy ? 'အသံနမူနာ ဖွင့်မရပါ။' : 'Voice preview failed.')
        )
      )
    } finally {
      setLoadingVoiceId((curr) => (curr === previewKey ? null : curr))
    }
  }

  const handleTogglePreview = async (
    e: React.MouseEvent,
    voice: LiveVoiceItem
  ) => {
    e.stopPropagation()
    await playAudioPreview(voice.id, {
      voiceName: voice.id,
      voiceGender: voice.gender,
    })
  }

  const handleToggleTrainedPreview = async (
    e: React.MouseEvent,
    profile: TrainedVoiceProfile
  ) => {
    e.stopPropagation()
    if (profile.status !== 'complete') return
    await playAudioPreview(toTrainedVoiceOptionId(profile.id), {
      voiceName: profile.baseVoiceId,
      voiceGender: profile.gender,
      trainedVoice: profile,
    })
  }

  const inputFieldClass = isCyber
    ? 'bg-black border-[#00f2ff]/40 text-[#00f2ff] placeholder-[#00f2ff]/40'
    : isBrutal
      ? 'bg-white border-2 border-black text-black rounded-none placeholder-black/45'
      : themeConfig.isDark
        ? 'bg-[#2a2a2e] border-white/15 text-white placeholder-gray-400'
        : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'

  const menuSurfaceClass = isCyber
    ? 'bg-black border-[#00f2ff] text-[#00f2ff] shadow-[0_12px_32px_rgba(0,242,255,0.28)]'
    : isBrutal
      ? 'bg-white border-4 border-black text-black rounded-none shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]'
      : isGlass
        ? 'bg-[#1b1d24]/95 backdrop-blur-xl border-white/25 text-white shadow-2xl'
        : themeConfig.isDark
          ? 'bg-[#202124] border-white/15 text-white shadow-2xl'
          : 'bg-white border-gray-200 text-gray-900 shadow-2xl'

  const genderLabel = (g: string) => {
    const lower = g.toLowerCase()
    if (isMy) {
      if (lower === 'male') return 'ကျား'
      if (lower === 'female') return 'မ'
      return 'ပုံမှန်'
    }
    return lower
  }

  const activeDisplayName = selectedTrainedProfile
    ? selectedTrainedProfile.name
    : selectedPresetVoice
      ? localizeVoiceName(selectedPresetVoice.id, appLang, selectedPresetVoice.display_name)
      : localizeVoiceName(selectedVoiceId, appLang)
  const activeGender = selectedTrainedProfile
    ? selectedTrainedProfile.gender
    : selectedPresetVoice?.gender

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((o) => !o)}
        className={cn(
          'w-full min-h-[44px] px-3 py-2 border flex items-center justify-between gap-2 text-left text-xs font-semibold transition-all disabled:opacity-60',
          !isBrutal && 'rounded-xl',
          inputFieldClass,
          themeHover.surface
        )}
        aria-expanded={isOpen}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selectedTrainedProfile ? (
            <Sparkles className={cn('w-4 h-4 shrink-0', themeConfig.icon)} />
          ) : (
            <Volume2 className={cn('w-4 h-4 shrink-0', themeConfig.icon)} />
          )}
          <span className="truncate font-bold leading-[1.65] py-0.5">{activeDisplayName}</span>
          {selectedTrainedProfile ? (
            <span
              className={cn(
                'text-[10px] font-bold px-1.5 py-0.5 shrink-0',
                !isBrutal && 'rounded-md',
                isCyber
                  ? 'bg-[#00f2ff]/20 text-[#00f2ff]'
                  : isBrutal
                    ? 'bg-emerald-300 text-black border border-black'
                    : 'bg-emerald-500/20 text-emerald-500'
              )}
            >
              {isMy ? 'Train ✓' : 'Trained ✓'}
            </span>
          ) : activeGender ? (
            <span className={cn('text-[11px] shrink-0 leading-[1.65] py-0.5', themeConfig.textMuted)}>
              · {genderLabel(activeGender)}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={cn(
            'w-4 h-4 shrink-0 opacity-70 transition-transform',
            isOpen && 'rotate-180'
          )}
        />
      </button>

      {isOpen && (
        <div
          className={cn(
            'absolute left-0 right-0 top-full mt-2 z-50 border overflow-hidden',
            !isBrutal && 'rounded-2xl',
            menuSurfaceClass
          )}
        >
          {/* Search + Gender Filter */}
          <div
            className={cn(
              'p-2.5 border-b space-y-2',
              isCyber
                ? 'border-[#00f2ff]/25'
                : isBrutal
                  ? 'border-b-2 border-black'
                  : themeConfig.isDark
                    ? 'border-white/10'
                    : 'border-gray-200'
            )}
          >
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isMy ? 'အသံရှာဖွေရန်...' : 'Search voices...'}
                className={cn(
                  'w-full min-h-[40px] pl-8 pr-3 border text-xs focus:outline-none',
                  !isBrutal && 'rounded-lg',
                  inputFieldClass
                )}
              />
            </div>

            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'all', label: isMy ? 'အားလုံး' : 'All' },
                  { id: 'female', label: isMy ? 'မ (Female)' : 'Female' },
                  { id: 'male', label: isMy ? 'ကျား (Male)' : 'Male' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGenderFilter(tab.id)}
                  className={cn(
                    'min-h-[36px] px-2 text-[11px] font-semibold border transition-all whitespace-nowrap',
                    !isBrutal && 'rounded-lg',
                    genderFilter === tab.id
                      ? cn(themeConfig.accent, themeConfig.accentText)
                      : inputFieldClass
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto p-1.5 space-y-1">
            {/* My Trained Voices Section with Strict AI Completion Gate */}
            {(trainedVoices.length > 0 || onOpenVoiceTrainer) && (
              <div
                className={cn(
                  'pb-2 mb-1.5 border-b space-y-1',
                  isCyber
                    ? 'border-[#00f2ff]/20'
                    : isBrutal
                      ? 'border-b-2 border-black'
                      : themeConfig.isDark
                        ? 'border-white/10'
                        : 'border-gray-200'
                )}
              >
                <div className="px-2 py-1 flex items-center justify-between gap-2">
                  <span className={cn('text-[11px] font-bold flex items-center gap-1', themeConfig.icon)}>
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>{isMy ? 'ကိုယ်ပိုင် Train အသံများ' : 'My Trained Voices'}</span>
                  </span>
                  {onOpenVoiceTrainer && (
                    <button
                      type="button"
                      onClick={() => {
                        stopPreviewAudio()
                        setIsOpen(false)
                        onOpenVoiceTrainer()
                      }}
                      className={cn(
                        'min-h-[32px] px-2 border text-[11px] font-bold flex items-center gap-1 transition-all',
                        !isBrutal && 'rounded-lg',
                        isCyber
                          ? 'border-[#00f2ff]/50 text-[#00f2ff] hover:bg-[#00f2ff]/15'
                          : isBrutal
                            ? 'border-black bg-yellow-200 text-black hover:bg-yellow-300'
                            : themeConfig.isDark
                              ? 'border-white/15 bg-white/5 hover:bg-white/15'
                              : 'border-gray-300 bg-gray-50 hover:bg-gray-100'
                      )}
                    >
                      <Mic className="w-3 h-3 shrink-0" />
                      <span>{isMy ? '+ Train / စီမံမည်' : '+ Train Voice'}</span>
                    </button>
                  )}
                </div>

                {filteredTrainedVoices.length === 0 ? (
                  <div className={cn('px-2.5 py-2 text-[11px]', themeConfig.textMuted)}>
                    {trainedVoices.length === 0
                      ? isMy
                        ? 'ကိုယ်ပိုင်အသံ မရှိသေးပါ။ "+ Train / စီမံမည်" မှတဆင့် သင့်အသံကို Train နိုင်ပါသည်။'
                        : 'No trained voices yet. Tap "+ Train Voice" to calibrate yours.'
                      : isMy
                        ? 'ရှာဖွေမှုနှင့် ကိုက်ညီသော Train အသံ မရှိပါ'
                        : 'No matching trained voices'}
                  </div>
                ) : (
                  filteredTrainedVoices.map((profile) => {
                    const optionId = toTrainedVoiceOptionId(profile.id)
                    const isComplete = profile.status === 'complete'
                    const isSelected = isComplete && selectedVoiceId === optionId
                    const isLoading = loadingVoiceId === optionId
                    const isPlaying = playingVoiceId === optionId

                    return (
                      <div
                        key={profile.id}
                        className={cn(
                          'flex items-center gap-1.5 p-1 border transition-colors',
                          !isBrutal && 'rounded-xl',
                          !isComplete
                            ? 'opacity-65 border-transparent'
                            : isSelected
                              ? isCyber
                                ? 'bg-[#00f2ff]/15 border-[#00f2ff]/60'
                                : isBrutal
                                  ? 'bg-yellow-200 border-black'
                                  : themeConfig.isDark
                                    ? 'bg-white/10 border-white/25'
                                    : 'bg-black/5 border-black/20'
                              : 'border-transparent hover:bg-black/5 dark:hover:bg-white/5'
                        )}
                      >
                        <button
                          type="button"
                          disabled={!isComplete}
                          aria-disabled={!isComplete}
                          onClick={() => {
                            if (!isComplete) return
                            stopPreviewAudio()
                            onSelectVoice(optionId)
                            setIsOpen(false)
                          }}
                          className={cn(
                            'flex-1 min-w-0 min-h-[44px] px-2.5 py-1.5 flex items-center justify-between gap-2 text-left',
                            !isComplete && 'cursor-not-allowed'
                          )}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate flex items-center gap-1.5">
                              {!isComplete && (
                                <Lock className="w-3.5 h-3.5 shrink-0 opacity-80" />
                              )}
                              <span className="truncate">{profile.name}</span>
                              {isComplete ? (
                                <span
                                  className={cn(
                                    'text-[10px] font-bold px-1.5 py-0.5 shrink-0',
                                    !isBrutal && 'rounded-md',
                                    isCyber
                                      ? 'bg-[#00f2ff]/20 text-[#00f2ff]'
                                      : isBrutal
                                        ? 'bg-emerald-300 text-black border border-black'
                                        : 'bg-emerald-500/20 text-emerald-500'
                                  )}
                                >
                                  {isMy ? 'Complete ✓' : 'Complete ✓'}
                                </span>
                              ) : (
                                <span
                                  className={cn(
                                    'text-[10px] font-semibold px-1.5 py-0.5 shrink-0',
                                    !isBrutal && 'rounded-md',
                                    themeConfig.isDark
                                      ? 'bg-amber-500/20 text-amber-300'
                                      : 'bg-amber-100 text-amber-800'
                                  )}
                                >
                                  {Math.round(profile.progress)}%
                                </span>
                              )}
                              {isSelected && (
                                <Check className={cn('w-3.5 h-3.5 shrink-0', themeConfig.icon)} />
                              )}
                            </div>
                            <div className={cn('text-[11px] truncate', themeConfig.textMuted)}>
                              {isComplete
                                ? `${genderLabel(profile.gender)}${profile.accentProfile ? ` · ${profile.accentProfile}` : ''}`
                                : isMy
                                  ? 'AI Train မပြီးပြည့်စုံသေးပါ — ရွေးချယ်သုံးမရသေးပါ'
                                  : 'Training incomplete — AI approval required to unlock'}
                            </div>
                          </div>
                        </button>

                        {isComplete ? (
                          <button
                            type="button"
                            onClick={(e) => handleToggleTrainedPreview(e, profile)}
                            title={
                              isPlaying
                                ? isMy
                                  ? 'နမူနာ ရပ်မည်'
                                  : 'Stop preview'
                                : isMy
                                  ? 'အသံနမူနာ ဖွင့်မည်'
                                  : 'Preview trained voice'
                            }
                            aria-label={
                              isPlaying
                                ? `Stop ${profile.name} preview`
                                : `Play ${profile.name} preview`
                            }
                            className={cn(
                              'min-h-[44px] min-w-[44px] flex items-center justify-center border shrink-0 transition-all',
                              !isBrutal && 'rounded-xl',
                              isPlaying
                                ? 'bg-red-600 border-red-600 text-white'
                                : cn(
                                    isCyber
                                      ? 'bg-black border-[#00f2ff]/40 text-[#00f2ff] hover:bg-[#00f2ff]/15'
                                      : isBrutal
                                        ? 'bg-white border-black text-black hover:bg-yellow-100'
                                        : themeConfig.isDark
                                          ? 'bg-white/5 border-white/15 text-white hover:bg-white/15'
                                          : 'bg-white border-gray-200 text-gray-800 hover:bg-gray-100'
                                  ),
                              themeHover.icon
                            )}
                          >
                            {isLoading ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : isPlaying ? (
                              <Square className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Play className="w-4 h-4 fill-current" />
                            )}
                          </button>
                        ) : (
                          <div
                            className={cn(
                              'min-h-[44px] min-w-[44px] flex items-center justify-center border shrink-0 opacity-50',
                              !isBrutal && 'rounded-xl',
                              themeConfig.isDark ? 'border-white/10' : 'border-gray-200'
                            )}
                            title={isMy ? 'AI မှ Complete ဖြစ်မှသာ သုံးနိုင်မည်' : 'Locked until AI marks Complete'}
                          >
                            <Lock className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            )}

            {/* Preset Gemini Voices */}
            {filteredVoices.length === 0 ? (
              <div className={cn('py-6 text-center text-xs', themeConfig.textMuted)}>
                {isMy ? 'အသံမတွေ့ပါ' : 'No voices match'}
              </div>
            ) : (
              filteredVoices.map((voice) => {
                const isSelected =
                  voice.id.toLowerCase() === selectedVoiceId.toLowerCase()
                const isLoading = loadingVoiceId === voice.id
                const isPlaying = playingVoiceId === voice.id
                const localizedName = localizeVoiceName(voice.id, appLang, voice.display_name)
                const localizedAccent = localizeVoiceAccent(voice.accent, appLang)

                return (
                  <div
                    key={voice.id}
                    className={cn(
                      'flex items-center gap-1.5 p-1 border transition-colors',
                      !isBrutal && 'rounded-xl',
                      isSelected
                        ? isCyber
                          ? 'bg-[#00f2ff]/15 border-[#00f2ff]/60'
                          : isBrutal
                            ? 'bg-yellow-200 border-black'
                            : themeConfig.isDark
                              ? 'bg-white/10 border-white/25'
                              : 'bg-black/5 border-black/20'
                        : 'border-transparent hover:bg-black/5 dark:hover:bg-white/5'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        stopPreviewAudio()
                        onSelectVoice(voice.id)
                        setIsOpen(false)
                      }}
                      className="flex-1 min-w-0 min-h-[44px] px-2.5 py-1.5 flex items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate leading-[1.65] py-0.5 flex items-center gap-1.5">
                          <span className="truncate">{localizedName}</span>
                          {isSelected && (
                            <Check className={cn('w-3.5 h-3.5 shrink-0', themeConfig.icon)} />
                          )}
                        </div>
                        <div className={cn('text-[11px] truncate leading-[1.65] py-0.5', themeConfig.textMuted)}>
                          <span>{genderLabel(voice.gender)}</span>
                          {localizedAccent ? (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{localizedAccent}</span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </button>

                    {/* Play / Stop Voice Preview Button */}
                    <button
                      type="button"
                      onClick={(e) => handleTogglePreview(e, voice)}
                      title={
                        isPlaying
                          ? isMy
                            ? 'နမူနာ ရပ်မည်'
                            : 'Stop preview'
                          : isMy
                            ? 'အသံနမူနာ ဖွင့်မည်'
                            : 'Preview voice'
                      }
                      aria-label={
                        isPlaying
                          ? `Stop ${localizedName} preview`
                          : `Play ${localizedName} preview`
                      }
                      className={cn(
                        'min-h-[44px] min-w-[44px] flex items-center justify-center border shrink-0 transition-all',
                        !isBrutal && 'rounded-xl',
                        isPlaying
                          ? 'bg-red-600 border-red-600 text-white'
                          : cn(
                              isCyber
                                ? 'bg-black border-[#00f2ff]/40 text-[#00f2ff] hover:bg-[#00f2ff]/15'
                                : isBrutal
                                  ? 'bg-white border-black text-black hover:bg-yellow-100'
                                  : themeConfig.isDark
                                    ? 'bg-white/5 border-white/15 text-white hover:bg-white/15'
                                    : 'bg-white border-gray-200 text-gray-800 hover:bg-gray-100'
                            ),
                        themeHover.icon
                      )}
                    >
                      {isLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isPlaying ? (
                        <Square className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current" />
                      )}
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
