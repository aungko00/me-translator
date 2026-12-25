'use client'

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import {
  AudioLines,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Video,
  VideoOff,
  Square,
  Play,
  Send,
  X,
  Minus,
  Maximize2,
  SlidersHorizontal,
  MessageSquarePlus,
  AlertTriangle,
  RefreshCw,
  ChevronDown,
  RotateCcw,
  Brain,
  Check,
  SwitchCamera,
  Plus,
  Pencil,
  Trash2,
  Lock,
  Sparkles,
  Loader2,
  ShieldCheck,
  Timer,
  AudioWaveform,
  CheckCircle2,
  AlertCircle,
  GripVertical,
} from 'lucide-react'
import { motion, AnimatePresence } from 'motion/react'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import {
  GeminiLivePcmPlayer,
  captureVideoFrameJpegBase64,
  computeRmsLevel,
  encodePcm16kBase64,
  encodeWav24kBase64,
} from '@/lib/gemini-live/audio'
import {
  type TrainedVoiceProfile,
  type CustomLivePreset,
  type VoiceGender,
  isTrainedVoiceId,
  toTrainedVoiceOptionId,
  fromTrainedVoiceOptionId,
  resolveVoiceGender,
  loadTrainedVoiceProfiles,
  saveTrainedVoiceProfiles,
  loadVoiceTrainEnabled,
  saveVoiceTrainEnabled,
  loadCustomLivePresets,
  saveCustomLivePresets,
} from '@/lib/gemini-live/voice-training'
import {
  type TurnPatienceMode,
  type PronunciationMemoryItem,
  loadPronunciationMemory,
  savePronunciationMemory,
  loadLiveCoachingSettings,
  saveLiveCoachingSettings,
  upsertPronunciationCheck,
} from '@/lib/gemini-live/pronunciation-memory'
import GeminiVoiceSelector, { type LiveVoiceItem } from '@/components/GeminiVoiceSelector'
import {
  CURATED_STUDIO_VOICES,
  localizeVoiceName,
} from '@/lib/gemini-live/voices-catalog'
import { isRunningInsideCapacitor } from '@/lib/app-update'
import {
  CapacitorLiveSessionClient,
  listLiveVoicesDirect,
  evaluateVoiceTrainDirect,
  checkPronunciationDirect,
} from '@/lib/gemini-live/capacitor-direct'
import {
  getAppLanguageOption,
  isPresetLiveInstruction,
  isCoachPresetInstruction,
} from '@/lib/languages'

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export type GeminiLiveWindowState = 'closed' | 'open' | 'minimized'
export type ThinkingDepth = 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH'
export type VisionSource = 'none' | 'camera'

export interface GeminiLiveEntry {
  id: string
  inputText: string
  outputText: string
  spokenLanguage?: string
  timestamp: Date
}

interface PersistedLiveMemory {
  entries: Array<{
    id: string
    inputText: string
    outputText: string
    spokenLanguage?: string
    timestamp: string
  }>
  selectedVoice: string
  systemInstruction: string
}

const LIVE_MEMORY_STORAGE_KEY = 'me_translator_gemini4_live_memory_v1'
const LIVE_MINIPOS_STORAGE_KEY = 'me_translator_gemini4_live_minipos_v1'
const MAX_PERSISTED_TURNS = 40
const MAX_TRAINING_VOICED_SEC = 24
const VOICE_RMS_THRESHOLD = 0.025
const CHECKPOINT_NEW_SPEECH_SEC = 15

function countSpokenWords(text: string): number {
  const clean = text.trim()
  if (!clean) return 0
  const spaceTokens = clean.split(/\s+/).filter(Boolean).length
  // Handle scripts without consistent spaces (e.g. Myanmar, Thai, Japanese, Chinese)
  const charEstimate = Math.ceil(clean.replace(/\s+/g, '').length / 6)
  return Math.max(spaceTokens, charEstimate, 1)
}

interface GeminiLiveStudioProps {
  windowState: GeminiLiveWindowState
  onChangeWindowState: (state: GeminiLiveWindowState) => void
  theme:
    | 'default'
    | 'cyberpunk'
    | 'soft-minimal'
    | 'light'
    | 'dark'
    | 'midnight'
    | 'glass-modern'
    | 'brutalist'
  themeConfig: {
    bg: string
    text: string
    textMuted: string
    accent: string
    accentText: string
    border: string
    input: string
    icon: string
    shadow: string
    isDark: boolean
  }
  themeHover: {
    primary: string
    surface: string
    icon: string
  }
  appLang: string
  fontClass: string
  myanmarFontClass: string
  geminiApiKey: string
  onSaveEntriesToChat: (entries: GeminiLiveEntry[]) => void
  onOpenApiSettings: () => void
}

const STUDIO_COPY = {
  en: {
    title: 'Gemini 4 Live',
    subtitle: 'Voice, camera & continuous memory',
    voiceLabel: 'AI Voice (Tap play to preview)',
    trainVoiceBtn: 'AI Voice Train',
    voiceTrainOn: 'Train: ON',
    voiceTrainOff: 'Train: OFF',
    thinkingLabel: 'Thinking Depth',
    thinkingMinimal: 'Fast (Minimal)',
    thinkingLow: 'Low',
    thinkingMedium: 'Medium',
    thinkingHigh: 'High',
    visionLabel: 'Visual Input',
    visionOff: 'Audio Only',
    visionCamera: 'Camera',
    instructionLabel: 'Live Instruction / Persona',
    instructionPlaceholder: 'Leave empty for pure Default Gemini 4 Live, or write custom guidance...',
    applyContext: 'Update Live',
    contextUpdated: 'Updated',
    startLive: 'Start Gemini 4 Live',
    resumeLive: 'Resume Session',
    connecting: 'Connecting...',
    stopSession: 'Pause / End',
    micOn: 'Mic Live',
    micMuted: 'Mic Muted',
    speakerOn: 'Speaker On',
    speakerMuted: 'Muted',
    saveToChat: 'Save to Chat',
    clearMemory: 'New Memory',
    sendPromptPlaceholder: 'Type a message or prompt into this live session...',
    statusIdle: 'Ready',
    statusMemoryReady: 'Memory saved',
    statusListening: 'Listening (16kHz PCM)',
    statusReasoning: 'Reasoning...',
    statusSpeaking: 'Gemini speaking (24kHz)',
    emptyTitle: 'Talk naturally with Gemini 4 Live',
    emptyDesc:
      'Speak in any language with zero restrictions. Turn AI Voice Train ON to let Gemini gradually learn your speaking voice, accent, and vocabulary as you chat across sessions.',
    heardLabel: 'You',
    replyLabel: 'Gemini 4 Live',
    minimize: 'Minimize',
    expand: 'Expand',
    close: 'Close',
    openApiSettings: 'Open Settings > API',
    options: 'Options',
    presetDefault: 'Default (No Description)',
    presetAssistant: 'Concise Assistant',
    presetTutor: 'Language Coach',
    addCustomPreset: '+ Custom Preset',
    customPresetTitlePlaceholder: 'Preset title (e.g. Travel Guide)',
    customPresetBodyPlaceholder: 'Write custom persona instruction...',
    savePreset: 'Save Preset',
    cancel: 'Cancel',
    voiceTrainerTitle: 'Gradual AI Voice Trainer',
    voiceTrainerSubtitle:
      'Turn AI Voice Train ON and converse normally with AI voices. AI gradually learns your tone, accent, and words over multiple turns and unlocks your voice only once Complete.',
    newVoiceProfile: '+ New Voice',
    renameVoice: 'Rename',
    deleteVoice: 'Delete',
    passiveTrainToggleLabel: 'AI Voice Train while chatting live',
    evaluating: 'AI updating voice memory...',
    useTrainedVoice: 'Use in AI Voice',
    activeInAiVoice: 'Active AI Voice',
    completeBadge: 'AI Complete ✓',
    incompleteBadge: 'Learning',
    lockedTrainerHint:
      'Keep AI Voice Train ON and converse naturally — AI unlocks this voice once your accent, intonation, and vocabulary are complete.',
    mistakesBtn: 'Mistakes',
    strictCoachLabel: 'Strict Pronunciation Gate',
    strictCoachOn: 'Strict: ON',
    strictCoachOff: 'Strict: OFF',
    strictCoachHint: 'One item at a time · passes only when phonemes & tones match',
    patienceLabel: 'Pause Wait Time',
    patienceFast: 'Fast (0.9s)',
    patienceCoach: 'Coach Wait (1.6s)',
    patienceExtended: 'Extended (2.4s)',
    mistakeDrawerTitle: 'Pronunciation & Mistake Memory',
    mistakeDrawerSub:
      'Mispronounced sounds, what AI actually heard, and mastered words are saved into AI memory across sessions.',
    troubleHeading: 'Needs Practice (Trouble Words)',
    masteredHeading: 'Mastered Words',
    recheckLastSpeech: 'Check Last Audio',
    checkingAudio: 'Checking...',
    practiceWordBtn: 'Practice',
    targetPhrasePlaceholder: 'Target phrase (e.g. 再见 / Apple)',
    targetLangPlaceholder: 'Language (e.g. Chinese)',
    emptyMistakeMemory:
      'No pronunciation checks recorded yet. Practice one word at a time in Language Coach or test your spoken audio above.',
  },
  my: {
    title: 'Gemini 4 Live',
    subtitle: 'တိုက်ရိုက်အသံ၊ ကင်မရာနှင့် Memory စနစ်',
    voiceLabel: 'AI အသံရွေးရန် (Play နှိပ်၍ စမ်းနားထောင်ပါ)',
    trainVoiceBtn: 'AI Voice Train',
    voiceTrainOn: 'Train: ON',
    voiceTrainOff: 'Train: OFF',
    thinkingLabel: 'စဉ်းစားမှုအဆင့်',
    thinkingMinimal: 'အမြန်ဆုံး (Minimal)',
    thinkingLow: 'အနည်းငယ် (Low)',
    thinkingMedium: 'အသင့်အတင့် (Medium)',
    thinkingHigh: 'အနက်ရှိုင်းဆုံး (High)',
    visionLabel: 'မြင်ကွင်း (Vision)',
    visionOff: 'အသံသီးသန့်',
    visionCamera: 'ကင်မရာ',
    instructionLabel: 'Live ညွှန်ကြားချက် (Persona)',
    instructionPlaceholder: 'Default အတိုင်း လွတ်လပ်စွာပြောလိုပါက အလွတ်ထားနိုင်ပါသည် (သို့) ညွှန်ကြားချက် ရေးနိုင်ပါသည်...',
    applyContext: 'တိုက်ရိုက်ပြင်မည်',
    contextUpdated: 'ပြင်ပြီး',
    startLive: 'Gemini 4 Live စတင်မည်',
    resumeLive: 'ဆက်လက်စကားပြောမည်',
    connecting: 'ချိတ်ဆက်နေသည်...',
    stopSession: 'ခေတ္တရပ်မည်',
    micOn: 'မိုက်ဖွင့်',
    micMuted: 'မိုက်ပိတ်',
    speakerOn: 'အသံဖွင့်',
    speakerMuted: 'အသံပိတ်',
    saveToChat: 'Chat ထဲသိမ်းမည်',
    clearMemory: 'Memory ရှင်းမည်',
    sendPromptPlaceholder: 'စာသား သို့မဟုတ် မေးခွန်း ထည့်သွင်းပြောဆိုနိုင်ပါသည်...',
    statusIdle: 'အသင့်',
    statusMemoryReady: 'Memory သိမ်းပြီး',
    statusListening: 'တိုက်ရိုက်နားထောင်နေသည် (16kHz PCM)',
    statusReasoning: 'စဉ်းစားနေသည်...',
    statusSpeaking: 'Gemini အသံထွက်နေသည် (24kHz)',
    emptyTitle: 'Gemini 4 Live နှင့် တိုက်ရိုက်စကားပြောပါ',
    emptyDesc:
      'မည်သည့်ဘာသာစကားဖြင့်မဆို လွတ်လပ်စွာ တိုက်ရိုက်စကားပြောနိုင်ပါသည်။ AI Voice Train ကို On ထားပါက AI အသံများနှင့် စကားပြောနေရင်း သင့်အသံနှင့် လေယူလေသိမ်းကို AI မှ တဖြည်းဖြည်း မှတ်သားလေ့လာပေးပါမည်။',
    heardLabel: 'သင်',
    replyLabel: 'Gemini 4 Live',
    minimize: 'အသေးချုံ့မည်',
    expand: 'အပြည့်ဖွင့်မည်',
    close: 'ပိတ်မည်',
    openApiSettings: 'Settings > API ဖွင့်မည်',
    options: 'ဆက်တင်များ',
    presetDefault: 'Default (Description မပါ)',
    presetAssistant: 'အတိုချုပ် အကူ',
    presetTutor: 'ဘာသာစကား ဆရာ',
    addCustomPreset: '+ ကိုယ်ပိုင် Preset',
    customPresetTitlePlaceholder: 'Preset အမည် (ဥပမာ- ခရီးသွားအကူ)',
    customPresetBodyPlaceholder: 'ကိုယ်စိတ်ကြိုက် AI ညွှန်ကြားချက် ရေးထည့်ပါ...',
    savePreset: 'Preset သိမ်းမည်',
    cancel: 'မလုပ်တော့',
    voiceTrainerTitle: 'AI အသံ တဖြည်းဖြည်း Train စနစ်',
    voiceTrainerSubtitle:
      'AI Voice Train ကို On ထားပြီး တခြား AI အသံများနှင့် ပုံမှန် Live စကားပြောပါ — သင့်အပြောအဆို၊ လေယူလေသိမ်းနှင့် စကားလုံးများ ပြည့်စုံပြီဟု AI မှ Complete ပေးမှသာ AI အသံရွေးချယ်မှုတွင် သုံးနိုင်ပါမည်။',
    newVoiceProfile: '+ အသံအသစ်',
    renameVoice: 'အမည်ပြောင်း',
    deleteVoice: 'ဖျက်မည်',
    passiveTrainToggleLabel: 'Live စကားပြောနေစဉ် AI Voice Train ဖွင့်ထားမည်',
    evaluating: 'AI မှ အသံမှတ်သားစစ်ဆေးနေသည်...',
    useTrainedVoice: 'AI Voice တွင် သုံးမည်',
    activeInAiVoice: 'လက်ရှိ AI အသံ ✓',
    completeBadge: 'AI Complete ✓',
    incompleteBadge: 'Train ဆဲ',
    lockedTrainerHint:
      'မပြီးပြည့်စုံသေးပါ — AI Voice Train ကို On ထားပြီး Live စကားဆက်ပြောနေရင်း စကားလုံးနှင့် လေယူလေသိမ်း ပြည့်စုံမှသာ AI မှ Complete ပေးပါမည်။',
    mistakesBtn: 'အသံထွက်မှတ်တမ်း',
    strictCoachLabel: 'အသံထွက် တင်းကျပ်စွာစစ်မည်',
    strictCoachOn: 'တင်းကျပ်: ON',
    strictCoachOff: 'တင်းကျပ်: OFF',
    strictCoachHint: 'တစ်ခုချင်းစီသင်ပြီး အသံထွက်မှန်မှ နောက်တစ်လုံးသွားမည်',
    patienceLabel: 'စကားရပ်စောင့်ချိန်',
    patienceFast: 'မြန် (0.9s)',
    patienceCoach: 'စိတ်ရှည်စွာ (1.6s)',
    patienceExtended: 'အကြာကြီး (2.4s)',
    mistakeDrawerTitle: 'အသံထွက်အမှားနှင့် သင်ယူမှု Memory',
    mistakeDrawerSub:
      'မှားတတ်သော စကားလုံးများ၊ AI ကြားခဲ့ရသည့်အသံနှင့် ကျွမ်းကျင်ပြီးစကားလုံးများကို AI Memory ထဲတွင် သိမ်းဆည်းပေးပါသည်။',
    troubleHeading: 'ပြန်လေ့ကျင့်ရန် (မှားတတ်သောစကားလုံးများ)',
    masteredHeading: 'အသံထွက်မှန်ပြီး စကားလုံးများ',
    recheckLastSpeech: 'နောက်ဆုံးပြောသံစစ်မည်',
    checkingAudio: 'စစ်ဆေးနေသည်...',
    practiceWordBtn: 'လေ့ကျင့်မည်',
    targetPhrasePlaceholder: 'ပစ်မှတ်စကားလုံး (ဥပမာ- 再见 / Apple)',
    targetLangPlaceholder: 'ဘာသာစကား (ဥပမာ- Chinese)',
    emptyMistakeMemory:
      'အသံထွက်စစ်ဆေးမှတ်တမ်း မရှိသေးပါ။ Language Coach ဖြင့် တစ်လုံးချင်းစီ လေ့ကျင့်ကြည့်ပါ။',
  },
}

const DEFAULT_FALLBACK_VOICES: LiveVoiceItem[] = CURATED_STUDIO_VOICES

export default function GeminiLiveStudio({
  windowState,
  onChangeWindowState,
  theme,
  themeConfig,
  themeHover,
  appLang,
  fontClass,
  myanmarFontClass,
  geminiApiKey,
  onSaveEntriesToChat,
  onOpenApiSettings,
}: GeminiLiveStudioProps) {
  const isMy = appLang === 'my'
  const copy = isMy ? STUDIO_COPY.my : STUDIO_COPY.en
  const appLangOpt = getAppLanguageOption(appLang)
  const isCyber = theme === 'cyberpunk'
  const isBrutal = theme === 'brutalist'
  const isGlass = theme === 'glass-modern'

  const [voices, setVoices] = useState<LiveVoiceItem[]>(DEFAULT_FALLBACK_VOICES)
  const [selectedVoice, setSelectedVoice] = useState<string>('Zephyr')
  const [thinkingDepth, setThinkingDepth] = useState<ThinkingDepth>('MINIMAL')
  const [systemInstruction, setSystemInstruction] = useState<string>('')
  const [showOptions, setShowOptions] = useState<boolean>(true)
  const [contextToast, setContextToast] = useState<boolean>(false)
  const [memoryHydrated, setMemoryHydrated] = useState<boolean>(false)

  // Gradual Passive AI Voice Training State (localStorage persisted)
  const [trainedVoices, setTrainedVoices] = useState<TrainedVoiceProfile[]>([])
  const [trainedHydrated, setTrainedHydrated] = useState<boolean>(false)
  const [voiceTrainEnabled, setVoiceTrainEnabled] = useState<boolean>(false)
  const [voiceTrainHydrated, setVoiceTrainHydrated] = useState<boolean>(false)
  const [showVoiceTrainer, setShowVoiceTrainer] = useState<boolean>(false)
  const [activeTrainingProfileId, setActiveTrainingProfileId] = useState<string | null>(null)
  const [isEvaluatingVoice, setIsEvaluatingVoice] = useState<boolean>(false)
  const [renamingVoiceId, setRenamingVoiceId] = useState<string | null>(null)
  const [renameVoiceInput, setRenameVoiceInput] = useState<string>('')

  // Custom Live Presets CRUD State (localStorage persisted)
  const [customPresets, setCustomPresets] = useState<CustomLivePreset[]>([])
  const [presetsHydrated, setPresetsHydrated] = useState<boolean>(false)
  const [showCustomPresetForm, setShowCustomPresetForm] = useState<boolean>(false)
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null)
  const [presetTitleInput, setPresetTitleInput] = useState<string>('')
  const [presetBodyInput, setPresetBodyInput] = useState<string>('')

  // Strict pronunciation coaching & dedicated mistake memory state
  const [strictPronunciationMode, setStrictPronunciationMode] = useState<boolean>(true)
  const [turnPatience, setTurnPatience] = useState<TurnPatienceMode>('coach')
  const [coachingSettingsHydrated, setCoachingSettingsHydrated] = useState<boolean>(false)
  const [pronunciationMemory, setPronunciationMemory] = useState<PronunciationMemoryItem[]>([])
  const [pronMemoryHydrated, setPronMemoryHydrated] = useState<boolean>(false)
  const [showMistakeMemory, setShowMistakeMemory] = useState<boolean>(false)
  const [latestPronCheck, setLatestPronCheck] = useState<PronunciationMemoryItem | null>(null)
  const [isCheckingAudioPron, setIsCheckingAudioPron] = useState<boolean>(false)
  const [practiceTargetInput, setPracticeTargetInput] = useState<string>('')
  const [practiceLanguageInput, setPracticeLanguageInput] = useState<string>('')

  // Session runtime state
  const [connectionState, setConnectionState] = useState<'idle' | 'connecting' | 'active'>('idle')
  const [micMuted, setMicMuted] = useState<boolean>(false)
  const [speakerMuted, setSpeakerMuted] = useState<boolean>(false)
  const [speakerVolume, setSpeakerVolume] = useState<number>(1.0)
  const [visionSource, setVisionSource] = useState<VisionSource>('none')
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment')
  const [audioLevel, setAudioLevel] = useState<number>(0)
  const [isAiSpeaking, setIsAiSpeaking] = useState<boolean>(false)
  const [interactionStatus, setInteractionStatus] = useState<'IDLE' | 'IN_PROGRESS'>('IDLE')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [errorKind, setErrorKind] = useState<'api' | 'camera' | 'mic' | 'general' | null>(null)
  const [textPrompt, setTextPrompt] = useState<string>('')

  // Persisted memory entries + live streaming drafts
  const [entries, setEntries] = useState<GeminiLiveEntry[]>([])
  const [draftInput, setDraftInput] = useState<string>('')
  const [draftOutput, setDraftOutput] = useState<string>('')

  // Minimized floating bar drag position (freely draggable & clamped inside viewport)
  const [miniPos, setMiniPos] = useState<{ x: number; y: number } | null>(null)
  const [isDraggingMini, setIsDraggingMini] = useState<boolean>(false)
  const miniBarRef = useRef<HTMLDivElement | null>(null)
  const miniDragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    width: number
    height: number
  } | null>(null)

  // Refs for callbacks & timers
  const sessionIdRef = useRef<string | null>(null)
  const eventSourceRef = useRef<EventSource | null>(null)
  const directLiveClientRef = useRef<CapacitorLiveSessionClient | null>(null)
  const micMutedRef = useRef<boolean>(false)
  const entriesRef = useRef<GeminiLiveEntry[]>(entries)
  const systemInstructionRef = useRef<string>(systemInstruction)

  const audioCtxRef = useRef<AudioContext | null>(null)
  const micStreamRef = useRef<MediaStream | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const pcmBufferRef = useRef<Float32Array[]>([])
  const pcmFlushTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Passive multi-conversation voice training buffers
  const trainingChunksRef = useRef<Float32Array[]>([])
  const trainingSampleRateRef = useRef<number>(16000)
  const trainingBufferSecRef = useRef<number>(0)
  const pendingNewVoicedSecRef = useRef<number>(0)
  const pendingUiSpeechBumpRef = useRef<number>(0)
  const voiceTrainEnabledRef = useRef<boolean>(voiceTrainEnabled)
  const activeTrainingProfileIdRef = useRef<string | null>(activeTrainingProfileId)
  const trainedVoicesRef = useRef<TrainedVoiceProfile[]>(trainedVoices)
  const isEvaluatingVoiceRef = useRef<boolean>(false)

  // Rolling single-turn speech capture for strict raw-audio acoustic verification
  const turnSpeechChunksRef = useRef<Float32Array[]>([])
  const turnSpeechSampleRateRef = useRef<number>(16000)
  const turnSpeechSecRef = useRef<number>(0)
  const lastCompletedTurnChunksRef = useRef<Float32Array[]>([])
  const lastCompletedTurnSampleRateRef = useRef<number>(16000)
  const strictPronunciationRef = useRef<boolean>(strictPronunciationMode)
  const turnPatienceRef = useRef<TurnPatienceMode>(turnPatience)
  const pronunciationMemoryRef = useRef<PronunciationMemoryItem[]>(pronunciationMemory)

  const videoStreamRef = useRef<MediaStream | null>(null)
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null)
  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const videoFrameTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const pcmPlayerRef = useRef<GeminiLivePcmPlayer | null>(null)
  const transcriptEndRef = useRef<HTMLDivElement | null>(null)
  const draftInputRef = useRef<string>('')
  const draftOutputRef = useRef<string>('')

  micMutedRef.current = micMuted
  entriesRef.current = entries
  systemInstructionRef.current = systemInstruction
  voiceTrainEnabledRef.current = voiceTrainEnabled
  activeTrainingProfileIdRef.current = activeTrainingProfileId
  trainedVoicesRef.current = trainedVoices
  isEvaluatingVoiceRef.current = isEvaluatingVoice
  strictPronunciationRef.current = strictPronunciationMode
  turnPatienceRef.current = turnPatience
  pronunciationMemoryRef.current = pronunciationMemory

  // Hydrate persistent memory from localStorage on mount
  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = localStorage.getItem(LIVE_MEMORY_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedLiveMemory>
        if (Array.isArray(parsed.entries)) {
          const restored: GeminiLiveEntry[] = parsed.entries
            .filter((e) => e && (e.inputText || e.outputText))
            .slice(-MAX_PERSISTED_TURNS)
            .map((e) => ({
              id: String(e.id || `g4l-${Date.now()}`),
              inputText: String(e.inputText || ''),
              outputText: String(e.outputText || ''),
              spokenLanguage: e.spokenLanguage ? String(e.spokenLanguage) : undefined,
              timestamp: e.timestamp ? new Date(e.timestamp) : new Date(),
            }))
          setEntries(restored)
        }
        if (typeof parsed.selectedVoice === 'string' && parsed.selectedVoice.trim()) {
          setSelectedVoice(parsed.selectedVoice.trim())
        }
        if (typeof parsed.systemInstruction === 'string') {
          setSystemInstruction(parsed.systemInstruction)
        }
      }
    } catch {
      // ignore corrupted storage
    } finally {
      setMemoryHydrated(true)
    }

    const loadedProfiles = loadTrainedVoiceProfiles()
    setTrainedVoices(loadedProfiles)
    if (loadedProfiles.length > 0) {
      const pending = loadedProfiles.find((p) => p.status !== 'complete')
      setActiveTrainingProfileId((pending || loadedProfiles[0]).id)
    }
    setTrainedHydrated(true)

    setVoiceTrainEnabled(loadVoiceTrainEnabled())
    setVoiceTrainHydrated(true)

    setCustomPresets(loadCustomLivePresets())
    setPresetsHydrated(true)

    const loadedCoaching = loadLiveCoachingSettings()
    setStrictPronunciationMode(loadedCoaching.strictPronunciationMode)
    setTurnPatience(loadedCoaching.turnPatience)
    setCoachingSettingsHydrated(true)

    const loadedPronMemory = loadPronunciationMemory()
    setPronunciationMemory(loadedPronMemory)
    if (loadedPronMemory.length > 0) {
      setPracticeTargetInput(loadedPronMemory[0].targetPhrase)
      setPracticeLanguageInput(loadedPronMemory[0].language)
    }
    setPronMemoryHydrated(true)
  }, [])

  // Persist memory automatically whenever entries, voice, or instruction changes
  useEffect(() => {
    if (!memoryHydrated || typeof window === 'undefined') return
    try {
      const payload: PersistedLiveMemory = {
        entries: entries.slice(-MAX_PERSISTED_TURNS).map((e) => ({
          id: e.id,
          inputText: e.inputText,
          outputText: e.outputText,
          spokenLanguage: e.spokenLanguage,
          timestamp: e.timestamp instanceof Date ? e.timestamp.toISOString() : new Date().toISOString(),
        })),
        selectedVoice,
        systemInstruction,
      }
      localStorage.setItem(LIVE_MEMORY_STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // ignore storage quota errors
    }
  }, [entries, selectedVoice, systemInstruction, memoryHydrated])

  // Persist trained voice profiles
  useEffect(() => {
    if (!trainedHydrated) return
    saveTrainedVoiceProfiles(trainedVoices)
  }, [trainedVoices, trainedHydrated])

  // Persist AI Voice Train ON/OFF toggle state
  useEffect(() => {
    if (!voiceTrainHydrated) return
    saveVoiceTrainEnabled(voiceTrainEnabled)
  }, [voiceTrainEnabled, voiceTrainHydrated])

  // Persist custom persona presets
  useEffect(() => {
    if (!presetsHydrated) return
    saveCustomLivePresets(customPresets)
  }, [customPresets, presetsHydrated])

  // Persist pronunciation memory & coaching settings
  useEffect(() => {
    if (!pronMemoryHydrated) return
    savePronunciationMemory(pronunciationMemory)
  }, [pronunciationMemory, pronMemoryHydrated])

  useEffect(() => {
    if (!coachingSettingsHydrated) return
    saveLiveCoachingSettings({
      strictPronunciationMode,
      turnPatience,
    })
  }, [strictPronunciationMode, turnPatience, coachingSettingsHydrated])

  // Enforce strict AI completion gate if selected voice points to missing/incomplete profile
  useEffect(() => {
    if (!trainedHydrated) return
    if (isTrainedVoiceId(selectedVoice)) {
      const targetId = fromTrainedVoiceOptionId(selectedVoice)
      const match = trainedVoices.find((p) => p.id === targetId && p.status === 'complete')
      if (!match) {
        setSelectedVoice('Zephyr')
      }
    }
  }, [selectedVoice, trainedVoices, trainedHydrated])

  // Load dynamic preset voices via liveAi.voices.list (Web server or direct Capacitor SDK)
  useEffect(() => {
    if (windowState === 'closed') return
    let cancelled = false

    const loadVoices = async () => {
      try {
        let list: LiveVoiceItem[] = CURATED_STUDIO_VOICES
        if (isRunningInsideCapacitor()) {
          list = await listLiveVoicesDirect(geminiApiKey)
        } else {
          const res = await fetch('/api/gemini-live/voices', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ apiKey: geminiApiKey }),
          })
          const data = res.ok ? await res.json().catch(() => null) : null
          if (data?.voices && Array.isArray(data.voices) && data.voices.length > 0) {
            list = data.voices as LiveVoiceItem[]
          }
        }
        if (!cancelled && list.length > 0) {
          setVoices(list)
          setSelectedVoice((curr) => {
            if (isTrainedVoiceId(curr)) return curr
            const match = list.find((v) => v.id.toLowerCase() === curr.toLowerCase())
            return match ? match.id : list[0].id
          })
        }
      } catch {
        // Keep curated 30-voice studio catalog
      }
    }

    void loadVoices()
    return () => {
      cancelled = true
    }
  }, [windowState, geminiApiKey])

  // Hydrate & clamp minimized bar saved position on mount / resize
  const clampMiniPos = useCallback((x: number, y: number, width?: number, height?: number) => {
    if (typeof window === 'undefined') return { x, y }
    const rect = miniBarRef.current?.getBoundingClientRect()
    const w = width ?? rect?.width ?? 300
    const h = height ?? rect?.height ?? 64
    const pad = 8
    const maxX = Math.max(pad, window.innerWidth - w - pad)
    const maxY = Math.max(pad, window.innerHeight - h - pad)
    return {
      x: Math.min(maxX, Math.max(pad, Math.round(x))),
      y: Math.min(maxY, Math.max(pad, Math.round(y))),
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const rawPos = localStorage.getItem(LIVE_MINIPOS_STORAGE_KEY)
      if (rawPos) {
        const parsed = JSON.parse(rawPos) as { x?: unknown; y?: unknown }
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number' && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
          setMiniPos(clampMiniPos(parsed.x, parsed.y))
        }
      }
    } catch {
      // ignore corrupted position
    }
  }, [clampMiniPos])

  useEffect(() => {
    if (windowState !== 'minimized' || typeof window === 'undefined') return
    const handleResize = () => {
      setMiniPos((curr) => (curr ? clampMiniPos(curr.x, curr.y) : curr))
    }
    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [windowState, clampMiniPos])

  const handleMiniPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('button')) return
      const bar = miniBarRef.current
      if (!bar) return
      const rect = bar.getBoundingClientRect()
      miniDragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originX: rect.left,
        originY: rect.top,
        width: rect.width,
        height: rect.height,
      }
      setIsDraggingMini(true)
      setMiniPos(clampMiniPos(rect.left, rect.top, rect.width, rect.height))
      try {
        bar.setPointerCapture(e.pointerId)
      } catch {
        // ignore if unsupported
      }
    },
    [clampMiniPos]
  )

  const handleMiniPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = miniDragRef.current
      if (!drag || e.pointerId !== drag.pointerId) return
      const nextX = drag.originX + (e.clientX - drag.startX)
      const nextY = drag.originY + (e.clientY - drag.startY)
      setMiniPos(clampMiniPos(nextX, nextY, drag.width, drag.height))
    },
    [clampMiniPos]
  )

  const handleMiniPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = miniDragRef.current
      if (!drag || e.pointerId !== drag.pointerId) return
      const nextPos = clampMiniPos(
        drag.originX + (e.clientX - drag.startX),
        drag.originY + (e.clientY - drag.startY),
        drag.width,
        drag.height
      )
      miniDragRef.current = null
      setIsDraggingMini(false)
      setMiniPos(nextPos)
      try {
        miniBarRef.current?.releasePointerCapture(e.pointerId)
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(LIVE_MINIPOS_STORAGE_KEY, JSON.stringify(nextPos))
        } catch {
          // ignore storage quota errors
        }
      }
    },
    [clampMiniPos]
  )

  // Auto-scroll transcript feed
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [entries, draftInput, draftOutput])

  // Sync PCM output volume & mute
  useEffect(() => {
    if (pcmPlayerRef.current) {
      pcmPlayerRef.current.setVolume(speakerVolume)
      pcmPlayerRef.current.setMuted(speakerMuted)
    }
  }, [speakerVolume, speakerMuted])

  // Sync auto-description to selected App Language ONLY when user has selected a preset (keep Default blank "")
  useEffect(() => {
    if (!memoryHydrated) return
    setSystemInstruction((curr) => {
      if (curr.trim() === '' || !isPresetLiveInstruction(curr)) return curr
      const opt = getAppLanguageOption(appLang)
      return isCoachPresetInstruction(curr)
        ? opt.livePresets.coach
        : opt.livePresets.assistant
    })
  }, [appLang, memoryHydrated])

  // Bind active camera stream reliably once mounted
  useEffect(() => {
    if (visionSource !== 'none' && videoPreviewRef.current && videoStreamRef.current) {
      videoPreviewRef.current.srcObject = videoStreamRef.current
      void videoPreviewRef.current.play().catch(() => {})
    }
  }, [visionSource])

  const activeTrainedVoiceForSession = useMemo(() => {
    if (!isTrainedVoiceId(selectedVoice)) return null
    const id = fromTrainedVoiceOptionId(selectedVoice)
    return trainedVoices.find((p) => p.id === id && p.status === 'complete') || null
  }, [selectedVoice, trainedVoices])

  const activeTrainingProfile = useMemo(() => {
    if (!activeTrainingProfileId) return null
    return trainedVoices.find((p) => p.id === activeTrainingProfileId) || null
  }, [trainedVoices, activeTrainingProfileId])

  const activeVoiceGender = useMemo<VoiceGender>(() => {
    if (activeTrainedVoiceForSession) {
      return resolveVoiceGender(
        activeTrainedVoiceForSession.baseVoiceId,
        activeTrainedVoiceForSession.gender
      )
    }
    const match = voices.find((v) => v.id.toLowerCase() === selectedVoice.toLowerCase())
    return resolveVoiceGender(selectedVoice, match?.gender)
  }, [activeTrainedVoiceForSession, selectedVoice, voices])

  const activeVoiceDisplayName = useMemo(() => {
    if (activeTrainedVoiceForSession) {
      return `${activeTrainedVoiceForSession.name} (Train)`
    }
    const match = voices.find((v) => v.id.toLowerCase() === selectedVoice.toLowerCase())
    return localizeVoiceName(selectedVoice, appLang, match?.display_name)
  }, [activeTrainedVoiceForSession, selectedVoice, voices, appLang])

  const resetCapturedTrainingAudio = useCallback(() => {
    trainingChunksRef.current = []
    trainingBufferSecRef.current = 0
    pendingNewVoicedSecRef.current = 0
    pendingUiSpeechBumpRef.current = 0
  }, [])

  const evaluateTrainingCheckpoint = useCallback(
    async (
      profileId: string,
      overrides?: {
        accumulatedSpeechSec?: number
        capturedTurns?: number
        capturedWordsCount?: number
        checkpointCount?: number
        recentUtterances?: string[]
      }
    ) => {
      if (isEvaluatingVoiceRef.current) return
      const targetProfile = trainedVoicesRef.current.find((p) => p.id === profileId)
      if (!targetProfile || targetProfile.status === 'complete') return

      const encoded = encodeWav24kBase64(
        trainingChunksRef.current,
        trainingSampleRateRef.current || 16000
      )
      if (!encoded || !encoded.wavBase64) return

      const speechTotal = Math.max(
        overrides?.accumulatedSpeechSec ?? targetProfile.accumulatedSpeechSec,
        encoded.durationSec
      )
      const turnsTotal = overrides?.capturedTurns ?? targetProfile.capturedTurns
      const wordsTotal = overrides?.capturedWordsCount ?? targetProfile.capturedWordsCount
      const checkpointsSoFar = overrides?.checkpointCount ?? targetProfile.checkpointCount
      const utterances = overrides?.recentUtterances ?? targetProfile.recentUtterances

      isEvaluatingVoiceRef.current = true
      setIsEvaluatingVoice(true)

      try {
        let data: any = {}
        if (isRunningInsideCapacitor()) {
          data = await evaluateVoiceTrainDirect({
            audioBase64: encoded.wavBase64,
            profileName: targetProfile.name,
            sampleDurationSec: encoded.durationSec,
            accumulatedSpeechSec: speechTotal,
            capturedTurns: turnsTotal,
            capturedWordsCount: wordsTotal,
            checkpointCount: checkpointsSoFar,
            recentUtterances: utterances,
            appLang,
            apiKey: geminiApiKey,
          })
        } else {
          const res = await fetch('/api/gemini-live/voice-train', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: encoded.wavBase64,
              mimeType: 'audio/wav',
              profileName: targetProfile.name,
              sampleDurationSec: encoded.durationSec,
              accumulatedSpeechSec: speechTotal,
              capturedTurns: turnsTotal,
              capturedWordsCount: wordsTotal,
              checkpointCount: checkpointsSoFar,
              recentUtterances: utterances,
              appLang,
              apiKey: geminiApiKey,
            }),
          })
          data = await res.json().catch(() => ({}))
          if (!res.ok) {
            return
          }
        }

        const nextStatus: 'complete' | 'training' = data.isComplete ? 'complete' : 'training'
        const nextProgress = Number.isFinite(Number(data.progress))
          ? Math.max(targetProfile.progress, Math.min(100, Number(data.progress)))
          : targetProfile.progress

        setTrainedVoices((prev) =>
          prev.map((p) =>
            p.id === profileId
              ? {
                  ...p,
                  status: nextStatus,
                  progress: nextStatus === 'complete' ? 100 : Math.min(92, nextProgress),
                  feedback: String(data.feedback || p.feedback || ''),
                  gender:
                    data.gender === 'female' || data.gender === 'male'
                      ? data.gender
                      : p.gender,
                  baseVoiceId: String(data.matchedBaseVoiceId || p.baseVoiceId || 'Zephyr'),
                  replicatedVoiceId:
                    typeof data.replicatedVoiceId === 'string' && data.replicatedVoiceId
                      ? data.replicatedVoiceId
                      : p.replicatedVoiceId,
                  accentProfile: String(data.accentProfile || p.accentProfile || ''),
                  vocalCharacteristics: String(
                    data.vocalCharacteristics || p.vocalCharacteristics || ''
                  ),
                  sampleDurationSec: Math.round(encoded.durationSec),
                  accumulatedSpeechSec: Math.max(p.accumulatedSpeechSec, speechTotal),
                  checkpointCount: Math.max(p.checkpointCount, checkpointsSoFar + 1),
                  updatedAt: new Date().toISOString(),
                }
              : p
          )
        )
      } catch {
        // Silent passive checkpoint failure — keep accumulated data cleanly for next turn
      } finally {
        isEvaluatingVoiceRef.current = false
        setIsEvaluatingVoice(false)
      }
    },
    [appLang, geminiApiKey]
  )

  const appendTrainingAudioChunk = useCallback(
    (inputData: Float32Array, sampleRate: number) => {
      const level = computeRmsLevel(inputData)
      if (level < VOICE_RMS_THRESHOLD) return 0

      const sr = sampleRate || 16000
      trainingSampleRateRef.current = sr
      trainingChunksRef.current.push(new Float32Array(inputData))
      const chunkSec = inputData.length / sr
      trainingBufferSecRef.current += chunkSec
      pendingNewVoicedSecRef.current += chunkSec
      pendingUiSpeechBumpRef.current += chunkSec

      // Trim rolling audio window at ~24s for checkpoint payloads while preserving cumulative totals
      while (trainingBufferSecRef.current > MAX_TRAINING_VOICED_SEC && trainingChunksRef.current.length > 1) {
        const removed = trainingChunksRef.current.shift()
        if (removed) {
          trainingBufferSecRef.current = Math.max(
            0,
            trainingBufferSecRef.current - removed.length / sr
          )
        }
      }
      return chunkSec
    },
    []
  )

  const appendTurnSpeechChunk = useCallback(
    (inputData: Float32Array, sampleRate: number) => {
      const level = computeRmsLevel(inputData)
      if (level < 0.008 && turnSpeechChunksRef.current.length === 0) return

      const sr = sampleRate || 16000
      turnSpeechSampleRateRef.current = sr
      turnSpeechChunksRef.current.push(new Float32Array(inputData))
      turnSpeechSecRef.current += inputData.length / sr

      while (turnSpeechSecRef.current > 16 && turnSpeechChunksRef.current.length > 1) {
        const removed = turnSpeechChunksRef.current.shift()
        if (removed) {
          turnSpeechSecRef.current = Math.max(0, turnSpeechSecRef.current - removed.length / sr)
        }
      }
    },
    []
  )

  const handleCreateTrainedVoiceProfile = useCallback(
    (options?: { openDrawer?: boolean }) => {
      const idx = trainedVoicesRef.current.length + 1
      const newProfile: TrainedVoiceProfile = {
        id: `vp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: isMy ? `ကိုယ်ပိုင်အသံ ${idx}` : `My Voice ${idx}`,
        status: 'training',
        progress: 0,
        feedback: isMy
          ? 'AI Voice Train ကို On ထားပြီး AI အသံများနှင့် Live စကားပြောပါ — သင့်အသံနှင့် စကားလုံးများကို AI မှ တဖြည်းဖြည်း မှတ်သားပါမည်။'
          : 'Keep AI Voice Train ON while talking in Live — AI gradually learns your voice, accent, and vocabulary.',
        baseVoiceId: 'Zephyr',
        gender: 'neutral',
        accentProfile: '',
        vocalCharacteristics: '',
        sampleDurationSec: 0,
        accumulatedSpeechSec: 0,
        capturedTurns: 0,
        capturedWordsCount: 0,
        checkpointCount: 0,
        recentUtterances: [],
        updatedAt: new Date().toISOString(),
      }
      setTrainedVoices((prev) => [newProfile, ...prev])
      setActiveTrainingProfileId(newProfile.id)
      setVoiceTrainEnabled(true)
      resetCapturedTrainingAudio()
      if (options?.openDrawer !== false) {
        setShowVoiceTrainer(true)
      }
      return newProfile
    },
    [isMy, resetCapturedTrainingAudio]
  )

  const handleToggleVoiceTrain = useCallback(() => {
    setVoiceTrainEnabled((curr) => {
      const next = !curr
      if (next) {
        const currentTarget = trainedVoicesRef.current.find(
          (p) => p.id === activeTrainingProfileIdRef.current && p.status !== 'complete'
        )
        const pendingFallback = trainedVoicesRef.current.find((p) => p.status !== 'complete')
        if (currentTarget) {
          setActiveTrainingProfileId(currentTarget.id)
        } else if (pendingFallback) {
          setActiveTrainingProfileId(pendingFallback.id)
        } else {
          // Defer creating new profile slightly outside setState updater
          setTimeout(() => {
            handleCreateTrainedVoiceProfile({ openDrawer: false })
          }, 0)
        }
      }
      return next
    })
  }, [handleCreateTrainedVoiceProfile])

  const handleConfirmRenameVoice = (profileId: string) => {
    const clean = renameVoiceInput.trim()
    if (clean) {
      setTrainedVoices((prev) =>
        prev.map((p) =>
          p.id === profileId
            ? { ...p, name: clean.slice(0, 48), updatedAt: new Date().toISOString() }
            : p
        )
      )
    }
    setRenamingVoiceId(null)
    setRenameVoiceInput('')
  }

  const handleDeleteTrainedVoice = (profileId: string) => {
    setTrainedVoices((prev) => {
      const next = prev.filter((p) => p.id !== profileId)
      if (activeTrainingProfileId === profileId) {
        setActiveTrainingProfileId(next[0]?.id || null)
        resetCapturedTrainingAudio()
      }
      return next
    })
    if (selectedVoice === toTrainedVoiceOptionId(profileId)) {
      setSelectedVoice('Zephyr')
    }
  }

  const commitDraftTurn = useCallback(() => {
    const inStr = draftInputRef.current.trim()
    const outStr = draftOutputRef.current.trim()
    if (!inStr && !outStr) return

    setEntries((prev) =>
      [
        ...prev,
        {
          id: `g4l-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          inputText: inStr,
          outputText: outStr,
          timestamp: new Date(),
        },
      ].slice(-MAX_PERSISTED_TURNS)
    )

    if (inStr && turnSpeechChunksRef.current.length > 0) {
      lastCompletedTurnChunksRef.current = turnSpeechChunksRef.current.slice()
      lastCompletedTurnSampleRateRef.current = turnSpeechSampleRateRef.current
      turnSpeechChunksRef.current = []
      turnSpeechSecRef.current = 0
    }

    draftInputRef.current = ''
    draftOutputRef.current = ''
    setDraftInput('')
    setDraftOutput('')

    // Gradual passive voice training accumulation on completed spoken user turn
    if (inStr && voiceTrainEnabledRef.current) {
      const trainId = activeTrainingProfileIdRef.current
      const target = trainedVoicesRef.current.find(
        (p) => p.id === trainId && p.status !== 'complete'
      )
      if (target) {
        const turnWords = countSpokenWords(inStr)
        const pendingSpeechFlush = Math.floor(pendingUiSpeechBumpRef.current)
        if (pendingSpeechFlush > 0) {
          pendingUiSpeechBumpRef.current -= pendingSpeechFlush
        }
        const nextSpeechSec = target.accumulatedSpeechSec + pendingSpeechFlush
        const nextTurns = target.capturedTurns + 1
        const nextWords = target.capturedWordsCount + turnWords
        const nextUtterances = [...target.recentUtterances, inStr.slice(0, 140)].slice(-12)

        setTrainedVoices((prev) =>
          prev.map((p) =>
            p.id === target.id
              ? {
                  ...p,
                  accumulatedSpeechSec: nextSpeechSec,
                  capturedTurns: nextTurns,
                  capturedWordsCount: nextWords,
                  recentUtterances: nextUtterances,
                  updatedAt: new Date().toISOString(),
                }
              : p
          )
        )

        if (
          pendingNewVoicedSecRef.current >= CHECKPOINT_NEW_SPEECH_SEC &&
          !isEvaluatingVoiceRef.current &&
          trainingChunksRef.current.length > 0
        ) {
          pendingNewVoicedSecRef.current = 0
          void evaluateTrainingCheckpoint(target.id, {
            accumulatedSpeechSec: nextSpeechSec,
            capturedTurns: nextTurns,
            capturedWordsCount: nextWords,
            checkpointCount: target.checkpointCount,
            recentUtterances: nextUtterances,
          })
        }
      }
    }
  }, [evaluateTrainingCheckpoint])

  const stopVisionCapture = useCallback(() => {
    if (videoFrameTimerRef.current) {
      clearInterval(videoFrameTimerRef.current)
      videoFrameTimerRef.current = null
    }
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop())
      videoStreamRef.current = null
    }
    if (videoPreviewRef.current) {
      videoPreviewRef.current.srcObject = null
    }
    setVisionSource('none')
  }, [])

  const stopSession = useCallback(() => {
    commitDraftTurn()

    // Flush any remaining passive training checkpoint when stopping session cleanly
    if (
      voiceTrainEnabledRef.current &&
      pendingNewVoicedSecRef.current >= 6 &&
      !isEvaluatingVoiceRef.current &&
      trainingChunksRef.current.length > 0
    ) {
      const target = trainedVoicesRef.current.find(
        (p) => p.id === activeTrainingProfileIdRef.current && p.status !== 'complete'
      )
      if (target) {
        pendingNewVoicedSecRef.current = 0
        void evaluateTrainingCheckpoint(target.id)
      }
    }

    if (pcmFlushTimerRef.current) {
      clearInterval(pcmFlushTimerRef.current)
      pcmFlushTimerRef.current = null
    }
    pcmBufferRef.current = []

    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null
        processorRef.current.disconnect()
      } catch {
        // ignore
      }
      processorRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop())
      micStreamRef.current = null
    }

    stopVisionCapture()

    if (eventSourceRef.current) {
      eventSourceRef.current.close()
      eventSourceRef.current = null
    }

    if (directLiveClientRef.current) {
      directLiveClientRef.current.close()
      directLiveClientRef.current = null
    }

    const sid = sessionIdRef.current
    sessionIdRef.current = null
    if (sid && sid !== 'capacitor-direct') {
      fetch('/api/gemini-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'stop', sessionId: sid }),
      }).catch(() => {})
    }

    if (pcmPlayerRef.current) {
      pcmPlayerRef.current.clearQueue()
    }

    setAudioLevel(0)
    setIsAiSpeaking(false)
    setInteractionStatus('IDLE')
    setConnectionState('idle')
  }, [commitDraftTurn, evaluateTrainingCheckpoint, stopVisionCapture])

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      stopSession()
      if (pcmPlayerRef.current) {
        pcmPlayerRef.current.dispose()
        pcmPlayerRef.current = null
      }
    }
  }, [stopSession])

  // Ensure cleanup if parent closes externally
  useEffect(() => {
    if (windowState === 'closed' && connectionState !== 'idle') {
      stopSession()
    }
  }, [windowState, connectionState, stopSession])

  const acquireCameraStream = useCallback(async (facing: 'environment' | 'user'): Promise<MediaStream> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('CAMERA_UNSUPPORTED')
    }
    const attempts: MediaStreamConstraints[] = [
      { video: { facingMode: { ideal: facing }, width: { ideal: 640 }, height: { ideal: 360 } }, audio: false },
      { video: { facingMode: facing }, audio: false },
      { video: true, audio: false },
    ]
    let lastError: unknown = null
    for (const constraints of attempts) {
      try {
        return await navigator.mediaDevices.getUserMedia(constraints)
      } catch (err: any) {
        lastError = err
        const name = String(err?.name || '')
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          throw err
        }
      }
    }
    throw lastError || new Error('CAMERA_FAILED')
  }, [])

  const startCameraCapture = useCallback(
    async (facingOverride?: 'environment' | 'user') => {
      stopVisionCapture()
      setErrorMsg(null)
      setErrorKind(null)
      const targetFacing = facingOverride ?? cameraFacingMode

      try {
        const stream = await acquireCameraStream(targetFacing)
        videoStreamRef.current = stream
        setVisionSource('camera')

        const videoTrack = stream.getVideoTracks()[0]
        if (videoTrack) {
          videoTrack.onended = () => {
            stopVisionCapture()
          }
        }

        requestAnimationFrame(() => {
          if (videoPreviewRef.current && videoStreamRef.current) {
            videoPreviewRef.current.srcObject = videoStreamRef.current
            void videoPreviewRef.current.play().catch(() => {})
          }
        })

        // Respect 1 FPS video streaming guidance for Gemini 4 Live
        videoFrameTimerRef.current = setInterval(() => {
          const directClient = directLiveClientRef.current
          const sid = sessionIdRef.current
          const videoEl = videoPreviewRef.current
          if ((!directClient && !sid) || !videoEl) return
          if (!videoCanvasRef.current) {
            videoCanvasRef.current = document.createElement('canvas')
          }
          const jpegBase64 = captureVideoFrameJpegBase64(videoEl, videoCanvasRef.current, 640)
          if (jpegBase64) {
            if (directClient) {
              directClient.sendVideoJpeg(jpegBase64)
            } else if (sid) {
              fetch('/api/gemini-live', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'video',
                  sessionId: sid,
                  video: jpegBase64,
                }),
              }).catch(() => {})
            }
          }
        }, 1000)
      } catch (err: any) {
        stopVisionCapture()
        const name = String(err?.name || '')
        const msg = String(err?.message || '')
        if (msg.toLowerCase().includes('cancel')) return

        setErrorKind('camera')
        if (msg === 'CAMERA_UNSUPPORTED') {
          setErrorMsg(
            isMy
              ? 'ဤ Browser တွင် ကင်မရာစနစ်ကို အသုံးပြု၍မရပါ (HTTPS သို့မဟုတ် New Tab ဖြင့် ဖွင့်ကြည့်ပါ)။'
              : 'Camera is unavailable in this browser context. Please open the app in a new HTTPS tab.'
          )
        } else if (name === 'NotAllowedError' || name === 'SecurityError') {
          setErrorMsg(
            isMy
              ? 'ကင်မရာ ခွင့်ပြုချက်ပိတ်ထားပါသည်။ Browser ဘယ်ဘက်ထိပ် Lock/Settings မှ Camera ကို Allow ပေးပါ (သို့မဟုတ် ညာဘက်အပေါ် New Tab ဖြင့်ဖွင့်ပါ)။'
              : 'Camera permission was blocked. Allow Camera in Browser Site Settings or open the Preview in a New Tab.'
          )
        } else {
          setErrorMsg(
            isMy
              ? `ကင်မရာ ဖွင့်မရပါ (${msg || name || 'Error'})။`
              : `Could not open camera (${msg || name || 'permission required'}).`
          )
        }
      }
    },
    [acquireCameraStream, cameraFacingMode, isMy, stopVisionCapture]
  )

  const handleToggleCameraFacing = useCallback(() => {
    const nextFacing = cameraFacingMode === 'environment' ? 'user' : 'environment'
    setCameraFacingMode(nextFacing)
    void startCameraCapture(nextFacing)
  }, [cameraFacingMode, startCameraCapture])

  const startSession = useCallback(async () => {
    if (connectionState !== 'idle') return
    setErrorMsg(null)
    setErrorKind(null)
    setConnectionState('connecting')
    draftInputRef.current = ''
    draftOutputRef.current = ''
    setDraftInput('')
    setDraftOutput('')

    try {
      if (!pcmPlayerRef.current) {
        pcmPlayerRef.current = new GeminiLivePcmPlayer((speaking) => {
          setIsAiSpeaking(speaking)
        })
      }
      pcmPlayerRef.current.ensureReady()
      pcmPlayerRef.current.setVolume(speakerVolume)
      pcmPlayerRef.current.setMuted(speakerMuted)

      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
        video: false,
      })
      micStreamRef.current = micStream

      const trainedVoiceObj = activeTrainedVoiceForSession
        ? {
            name: activeTrainedVoiceForSession.name,
            baseVoiceId: activeTrainedVoiceForSession.baseVoiceId,
            replicatedVoiceId: activeTrainedVoiceForSession.replicatedVoiceId,
            gender: activeTrainedVoiceForSession.gender,
            accentProfile: activeTrainedVoiceForSession.accentProfile,
            vocalCharacteristics: activeTrainedVoiceForSession.vocalCharacteristics,
          }
        : null

      const startPayload = {
        action: 'start',
        voiceName: trainedVoiceObj ? trainedVoiceObj.baseVoiceId : selectedVoice,
        voiceGender: activeVoiceGender,
        trainedVoice: trainedVoiceObj,
        thinkingLevel: thinkingDepth,
        systemInstruction,
        strictPronunciation: strictPronunciationMode,
        turnPatience,
        pronunciationMemory: pronunciationMemoryRef.current.slice(0, 20),
        memory: entriesRef.current.slice(-12).map((e) => ({
          inputText: e.inputText,
          outputText: e.outputText,
        })),
        apiKey: geminiApiKey,
      }

      const applyPronunciationCheck = (nextCheck: Record<string, unknown>) => {
        const targetPhrase = String(nextCheck.targetPhrase || '').trim()
        if (!targetPhrase) return
        const { items, updatedItem } = upsertPronunciationCheck(
          pronunciationMemoryRef.current,
          {
            language: String(nextCheck.language || appLangOpt.englishName || 'General'),
            targetPhrase,
            phoneticReading: String(nextCheck.phoneticReading || ''),
            passed: Boolean(nextCheck.passed),
            score: Number(nextCheck.score),
            heardNote: String(nextCheck.heardNote || ''),
            coachingTip: String(nextCheck.coachingTip || ''),
          }
        )
        pronunciationMemoryRef.current = items
        setPronunciationMemory(items)
        setLatestPronCheck(updatedItem)
        setPracticeTargetInput(updatedItem.targetPhrase)
        setPracticeLanguageInput(updatedItem.language)
      }

      if (isRunningInsideCapacitor()) {
        if (!geminiApiKey.trim()) {
          setErrorKind('api')
          throw new Error(
            isMy
              ? 'Gemini 4 Live အသုံးပြုရန် Settings > API တွင် သင့် Gemini API Key ထည့်ပေးပါ။'
              : 'Please enter your Gemini API Key in Settings > API to use Gemini 4 Live.'
          )
        }
        const directClient = new CapacitorLiveSessionClient()
        directLiveClientRef.current = directClient
        await directClient.connect(
          {
            apiKey: geminiApiKey,
            voiceName: trainedVoiceObj ? trainedVoiceObj.baseVoiceId : selectedVoice,
            voiceGender: activeVoiceGender,
            trainedVoice: trainedVoiceObj,
            thinkingLevel: thinkingDepth,
            systemInstruction,
            strictPronunciation: strictPronunciationMode,
            turnPatience,
            pronunciationMemory: pronunciationMemoryRef.current.slice(0, 20),
            memory: entriesRef.current.slice(-12).map((e) => ({
              inputText: e.inputText,
              outputText: e.outputText,
            })),
          },
          {
            onInputText: (text) => {
              draftInputRef.current = draftInputRef.current
                ? `${draftInputRef.current}${text}`
                : text
              setDraftInput(draftInputRef.current)
            },
            onOutputText: (text) => {
              draftOutputRef.current = draftOutputRef.current
                ? `${draftOutputRef.current}${text}`
                : text
              setDraftOutput(draftOutputRef.current)
            },
            onAudioBase64: (data) => {
              pcmPlayerRef.current?.enqueueBase64(data)
            },
            onInterrupted: () => {
              pcmPlayerRef.current?.clearQueue()
              commitDraftTurn()
            },
            onStatus: (status) => {
              setInteractionStatus(status)
            },
            onPronunciationCheck: (check) => {
              applyPronunciationCheck(check)
            },
            onTurnComplete: () => {
              commitDraftTurn()
            },
            onError: (message) => {
              setErrorKind(
                message.toLowerCase().includes('api') || message.toLowerCase().includes('key')
                  ? 'api'
                  : 'general'
              )
              setErrorMsg(message)
              stopSession()
            },
            onClosed: (reason) => {
              if (reason) {
                setErrorMsg(reason)
              }
              stopSession()
            },
          }
        )
        sessionIdRef.current = 'capacitor-direct'
      } else {
        const startRes = await fetch('/api/gemini-live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(startPayload),
        })
        const startData = await startRes.json().catch(() => ({}))
        if (!startRes.ok || !startData?.sessionId) {
          setErrorKind('api')
          throw new Error(
            startData?.message ||
              startData?.error ||
              (isMy
                ? 'Gemini 4 Live API ချိတ်ဆက်မရပါ။'
                : 'Failed to connect to Gemini 4 Live API.')
          )
        }

        const sid = String(startData.sessionId)
        sessionIdRef.current = sid

        const es = new EventSource(`/api/gemini-live?sessionId=${encodeURIComponent(sid)}`)
        eventSourceRef.current = es

        es.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data)
            if (msg.type === 'input' && typeof msg.text === 'string') {
              draftInputRef.current = draftInputRef.current
                ? `${draftInputRef.current}${msg.text}`
                : msg.text
              setDraftInput(draftInputRef.current)
            } else if (msg.type === 'output' && typeof msg.text === 'string') {
              draftOutputRef.current = draftOutputRef.current
                ? `${draftOutputRef.current}${msg.text}`
                : msg.text
              setDraftOutput(draftOutputRef.current)
            } else if (msg.type === 'audio' && typeof msg.data === 'string') {
              pcmPlayerRef.current?.enqueueBase64(msg.data)
            } else if (msg.type === 'interrupted') {
              pcmPlayerRef.current?.clearQueue()
              commitDraftTurn()
            } else if (msg.type === 'status') {
              setInteractionStatus(
                msg.interactionStatus === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'IDLE'
              )
            } else if (msg.type === 'pronunciationCheck' && msg.check && typeof msg.check === 'object') {
              applyPronunciationCheck(msg.check as Record<string, unknown>)
            } else if (msg.type === 'turnComplete') {
              commitDraftTurn()
            } else if (msg.type === 'error') {
              setErrorMsg(String(msg.message || 'Live session error'))
              stopSession()
            } else if (msg.type === 'closed') {
              if (msg.reason) {
                setErrorMsg(String(msg.reason))
              }
              stopSession()
            }
          } catch {
            // ignore malformed SSE
          }
        }

        es.onerror = () => {
          if (sessionIdRef.current === sid) {
            stopSession()
          }
        }
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const audioCtx = new AudioCtx({ sampleRate: 16000 })
      audioCtxRef.current = audioCtx
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {})
      }

      const source = audioCtx.createMediaStreamSource(micStream)
      const processor = audioCtx.createScriptProcessor(2048, 1, 1)
      processorRef.current = processor

      const zeroGain = audioCtx.createGain()
      zeroGain.gain.value = 0

      processor.onaudioprocess = (event) => {
        const inputData = event.inputBuffer.getChannelData(0)
        if (micMutedRef.current) {
          setAudioLevel(0)
          return
        }
        const level = computeRmsLevel(inputData)
        setAudioLevel(level)
        pcmBufferRef.current.push(new Float32Array(inputData))
        appendTurnSpeechChunk(inputData, audioCtx.sampleRate)

        // Passive gradual voice capture while talking live with AI Voice Train ON
        const trainId = activeTrainingProfileIdRef.current
        if (trainId && voiceTrainEnabledRef.current) {
          const target = trainedVoicesRef.current.find((p) => p.id === trainId)
          if (target && target.status !== 'complete') {
            appendTrainingAudioChunk(inputData, audioCtx.sampleRate)
            // Update displayed cumulative speech seconds every ~1s smoothly
            if (pendingUiSpeechBumpRef.current >= 1.0) {
              const wholeBump = Math.floor(pendingUiSpeechBumpRef.current)
              pendingUiSpeechBumpRef.current -= wholeBump
              setTrainedVoices((prev) =>
                prev.map((p) =>
                  p.id === trainId
                    ? { ...p, accumulatedSpeechSec: p.accumulatedSpeechSec + wholeBump }
                    : p
                )
              )
            }
          }
        }
      }

      source.connect(processor)
      processor.connect(zeroGain)
      zeroGain.connect(audioCtx.destination)

      pcmFlushTimerRef.current = setInterval(() => {
        const directClient = directLiveClientRef.current
        const activeSid = sessionIdRef.current
        if ((!directClient && !activeSid) || pcmBufferRef.current.length === 0) return
        const batch = pcmBufferRef.current.splice(0, pcmBufferRef.current.length)
        const pcmBase64 = encodePcm16kBase64(batch, audioCtx.sampleRate)
        if (!pcmBase64) return
        if (directClient) {
          directClient.sendAudioPcm(pcmBase64)
        } else if (activeSid) {
          fetch('/api/gemini-live', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'audio',
              sessionId: activeSid,
              audio: pcmBase64,
            }),
          }).catch(() => {})
        }
      }, 140)

      setConnectionState('active')
      setShowOptions(false)
    } catch (err: any) {
      stopSession()
      const msg = String(
        err?.message ||
          (isMy
            ? 'မိုက်ခရိုဖုန်း သို့မဟုတ် Gemini 4 Live ချိတ်ဆက်မှု မအောင်မြင်ပါ။'
            : 'Failed to start microphone or Gemini 4 Live session.')
      )
      setErrorKind((prev) =>
        prev ||
        (msg.toLowerCase().includes('api') || msg.toLowerCase().includes('key') ? 'api' : 'mic')
      )
      setErrorMsg(msg)
    }
  }, [
    connectionState,
    speakerVolume,
    speakerMuted,
    activeTrainedVoiceForSession,
    selectedVoice,
    activeVoiceGender,
    thinkingDepth,
    systemInstruction,
    strictPronunciationMode,
    turnPatience,
    geminiApiKey,
    isMy,
    appLangOpt.englishName,
    commitDraftTurn,
    stopSession,
    appendTrainingAudioChunk,
    appendTurnSpeechChunk,
  ])

  const handleSendTextPrompt = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const clean = textPrompt.trim()
    const directClient = directLiveClientRef.current
    const sid = sessionIdRef.current
    if (!clean || (!directClient && !sid)) return
    setTextPrompt('')

    setEntries((prev) =>
      [
        ...prev,
        {
          id: `g4l-txt-${Date.now()}`,
          inputText: clean,
          outputText: '',
          timestamp: new Date(),
        },
      ].slice(-MAX_PERSISTED_TURNS)
    )

    try {
      if (directClient) {
        directClient.sendText(clean)
      } else if (sid) {
        await fetch('/api/gemini-live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'text',
            sessionId: sid,
            text: clean,
          }),
        })
      }
    } catch {
      // ignore transient error
    }
  }

  const handleApplyContextUpdate = async () => {
    const directClient = directLiveClientRef.current
    const sid = sessionIdRef.current
    if (!directClient && !sid) return
    try {
      const trainedVoiceObj = activeTrainedVoiceForSession
        ? {
            name: activeTrainedVoiceForSession.name,
            baseVoiceId: activeTrainedVoiceForSession.baseVoiceId,
            replicatedVoiceId: activeTrainedVoiceForSession.replicatedVoiceId,
            gender: activeTrainedVoiceForSession.gender,
            accentProfile: activeTrainedVoiceForSession.accentProfile,
            vocalCharacteristics: activeTrainedVoiceForSession.vocalCharacteristics,
          }
        : null

      const memorySlice = entriesRef.current.slice(-12).map((e) => ({
        inputText: e.inputText,
        outputText: e.outputText,
      }))

      if (directClient) {
        directClient.updateContext({
          voiceGender: activeVoiceGender,
          systemInstruction,
          trainedVoice: trainedVoiceObj,
          strictPronunciation: strictPronunciationMode,
          pronunciationMemory: pronunciationMemoryRef.current.slice(0, 20),
          memory: memorySlice,
        })
        setContextToast(true)
        setTimeout(() => setContextToast(false), 1800)
      } else if (sid) {
        const res = await fetch('/api/gemini-live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'context',
            sessionId: sid,
            voiceGender: activeVoiceGender,
            systemInstruction,
            strictPronunciation: strictPronunciationMode,
            pronunciationMemory: pronunciationMemoryRef.current.slice(0, 20),
            trainedVoice: trainedVoiceObj,
            memory: memorySlice,
          }),
        })
        if (res.ok) {
          setContextToast(true)
          setTimeout(() => setContextToast(false), 1800)
        }
      }
    } catch {
      // ignore
    }
  }

  const handleRunRawAudioPronCheck = async () => {
    const cleanTarget = practiceTargetInput.trim()
    if (!cleanTarget) {
      setErrorKind('general')
      setErrorMsg(
        isMy
          ? 'စစ်ဆေးလိုသော ပစ်မှတ်စကားလုံး ထည့်သွင်းပါ (ဥပမာ- 再见 သို့မဟုတ် Apple)။'
          : 'Enter the target word or phrase to verify.'
      )
      return
    }

    const useCurrent = turnSpeechChunksRef.current.length > 0
    const chunks = useCurrent
      ? turnSpeechChunksRef.current
      : lastCompletedTurnChunksRef.current
    const sr = useCurrent
      ? turnSpeechSampleRateRef.current
      : lastCompletedTurnSampleRateRef.current

    const encoded = encodeWav24kBase64(chunks, sr || 16000)
    if (!encoded || !encoded.wavBase64) {
      setErrorKind('mic')
      setErrorMsg(
        isMy
          ? 'စစ်ဆေးရန် ပြောထားသည့်အသံ မရှိသေးပါ။ Gemini 4 Live ဖွင့်ပြီး စကားလုံးကို အသံထွက်ပြောကြည့်ပါ။'
          : 'No spoken turn audio recorded yet. Speak the word during a Live session first.'
      )
      return
    }

    setErrorMsg(null)
    setIsCheckingAudioPron(true)
    try {
      const targetLang = practiceLanguageInput.trim() || appLangOpt.englishName
      let data: any = {}

      if (isRunningInsideCapacitor()) {
        data = await checkPronunciationDirect({
          audioBase64: encoded.wavBase64,
          targetPhrase: cleanTarget,
          language: targetLang,
          appLang,
          apiKey: geminiApiKey,
        })
      } else {
        const res = await fetch('/api/gemini-live/pronunciation-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: encoded.wavBase64,
            mimeType: 'audio/wav',
            targetPhrase: cleanTarget,
            language: targetLang,
            appLang,
            apiKey: geminiApiKey,
          }),
        })
        data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setErrorKind(res.status === 401 ? 'api' : 'general')
          setErrorMsg(String(data?.message || 'Pronunciation check failed.'))
          return
        }
      }

      const { items, updatedItem } = upsertPronunciationCheck(pronunciationMemoryRef.current, {
        language: String(data.language || targetLang),
        targetPhrase: String(data.targetPhrase || cleanTarget),
        phoneticReading: String(data.targetReading || ''),
        passed: Boolean(data.passed),
        score: Number(data.score),
        heardNote: String(data.heardText || data.issueDetail || ''),
        coachingTip: String(data.coachingTip || data.issueDetail || ''),
      })
      pronunciationMemoryRef.current = items
      setPronunciationMemory(items)
      setLatestPronCheck(updatedItem)

      const directClient = directLiveClientRef.current
      const sid = sessionIdRef.current
      const followUpText = `[Acoustic Judge Verification] Target: "${cleanTarget}". Raw spoken audio actually sounded like "${String(data.heardText || 'off-target')}". Issue: ${String(data.issueDetail || 'pronunciation mismatch')}. Do NOT mark passed—explain what was heard and ask the learner to try the same word again.`
      if (!data.passed) {
        if (directClient) {
          directClient.sendText(followUpText)
        } else if (sid) {
          await fetch('/api/gemini-live', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'text',
              sessionId: sid,
              text: followUpText,
            }),
          }).catch(() => {})
        }
      }
    } catch (err: any) {
      const msg = String(err?.message || '')
      setErrorKind(msg.toLowerCase().includes('api') || msg.toLowerCase().includes('key') ? 'api' : 'general')
      setErrorMsg(msg || (isMy ? 'အသံထွက်စစ်ဆေးမှု မအောင်မြင်ပါ။' : 'Failed to verify audio.'))
    } finally {
      setIsCheckingAudioPron(false)
    }
  }

  const handlePracticeMemoryItem = async (item: PronunciationMemoryItem) => {
    setPracticeTargetInput(item.targetPhrase)
    setPracticeLanguageInput(item.language)
    setStrictPronunciationMode(true)
    setLatestPronCheck(item)
    setShowMistakeMemory(false)

    if (!systemInstruction.trim()) {
      setSystemInstruction(appLangOpt.livePresets.coach)
    }

    const practicePrompt = `Let's practice ONLY this one item step-by-step: [${item.language}] "${item.targetPhrase}"${item.phoneticReading ? ` (${item.phoneticReading})` : ''}. Model its exact pronunciation slowly once and wait for me to repeat only this item.`
    const directClient = directLiveClientRef.current
    const sid = sessionIdRef.current
    if (directClient) {
      directClient.sendText(practicePrompt)
    } else if (sid) {
      await fetch('/api/gemini-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'text',
          sessionId: sid,
          text: practicePrompt,
        }),
      }).catch(() => {})
    }
  }

  const handleDeletePronMemoryItem = (id: string) => {
    setPronunciationMemory((prev) => prev.filter((item) => item.id !== id))
    if (latestPronCheck?.id === id) {
      setLatestPronCheck(null)
    }
  }

  const handleClearMemory = () => {
    if (connectionState !== 'idle') {
      stopSession()
    }
    draftInputRef.current = ''
    draftOutputRef.current = ''
    setDraftInput('')
    setDraftOutput('')
    setEntries([])
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(LIVE_MEMORY_STORAGE_KEY)
      } catch {
        // ignore
      }
    }
  }

  const handleSaveCustomPreset = () => {
    const cleanTitle = presetTitleInput.trim()
    const cleanBody = presetBodyInput.trim()
    if (!cleanTitle || !cleanBody) return

    if (editingPresetId) {
      setCustomPresets((prev) =>
        prev.map((item) =>
          item.id === editingPresetId
            ? { ...item, label: cleanTitle.slice(0, 40), instruction: cleanBody }
            : item
        )
      )
    } else {
      const next: CustomLivePreset = {
        id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: cleanTitle.slice(0, 40),
        instruction: cleanBody,
        createdAt: new Date().toISOString(),
      }
      setCustomPresets((prev) => [...prev, next])
    }

    setSystemInstruction(cleanBody)
    setShowCustomPresetForm(false)
    setEditingPresetId(null)
    setPresetTitleInput('')
    setPresetBodyInput('')
  }

  const handleDeleteCustomPreset = (presetId: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== presetId))
    if (editingPresetId === presetId) {
      setShowCustomPresetForm(false)
      setEditingPresetId(null)
      setPresetTitleInput('')
      setPresetBodyInput('')
    }
  }

  if (windowState === 'closed') return null

  const surfacePanel = isCyber
    ? 'bg-black/95 border-[#00f2ff]/60 text-[#00f2ff] shadow-[0_0_32px_rgba(0,242,255,0.28)]'
    : isBrutal
      ? 'bg-white border-4 border-black text-black rounded-none shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]'
      : isGlass
        ? 'bg-[#1b1d24]/92 backdrop-blur-2xl border-white/20 text-white shadow-[0_12px_40px_rgba(0,0,0,0.45)]'
        : themeConfig.isDark
          ? cn(themeConfig.bg, 'border-white/15', themeConfig.text, 'shadow-2xl')
          : cn(themeConfig.bg, 'border-gray-200', themeConfig.text, 'shadow-2xl')

  const subCardClass = isCyber
    ? 'bg-[#00f2ff]/5 border-[#00f2ff]/30'
    : isBrutal
      ? 'bg-[#f6f6f0] border-2 border-black rounded-none'
      : themeConfig.isDark
        ? 'bg-white/[0.04] border-white/10'
        : 'bg-black/[0.03] border-black/10'

  const inputFieldClass = isCyber
    ? 'bg-black border-[#00f2ff]/40 text-[#00f2ff] placeholder-[#00f2ff]/40 focus:border-[#00f2ff]'
    : isBrutal
      ? 'bg-white border-2 border-black text-black rounded-none placeholder-black/45'
      : themeConfig.isDark
        ? 'bg-[#2a2a2e] border-white/15 text-white placeholder-gray-400 focus:border-white/40'
        : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400 focus:border-gray-500'

  const hasSavedMemory = entries.length > 0

  // Minimized floating mini bar (freely draggable via touch or mouse)
  if (windowState === 'minimized') {
    return (
      <motion.div
        ref={miniBarRef}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        onPointerDown={handleMiniPointerDown}
        onPointerMove={handleMiniPointerMove}
        onPointerUp={handleMiniPointerUp}
        onPointerCancel={handleMiniPointerUp}
        style={
          miniPos
            ? { left: `${miniPos.x}px`, top: `${miniPos.y}px`, right: 'auto', bottom: 'auto' }
            : undefined
        }
        className={cn(
          'fixed z-50 flex items-center gap-1.5 px-2.5 py-2 border max-w-[calc(100vw-16px)] select-none touch-none',
          !miniPos && 'bottom-24 right-3 sm:right-5',
          isDraggingMini ? 'cursor-grabbing' : 'cursor-grab',
          !isBrutal && 'rounded-2xl',
          surfacePanel
        )}
      >
        <div
          className="flex items-center gap-1.5 min-w-0 flex-1"
          title={isMy ? 'ဖိဆွဲ၍ ရွှေ့နိုင်သည်' : 'Drag to move'}
        >
          <GripVertical
            className={cn('w-4 h-4 shrink-0 opacity-45', themeConfig.textMuted)}
            aria-hidden="true"
          />
          <div
            className={cn(
              'w-8 h-8 flex items-center justify-center shrink-0',
              !isBrutal && 'rounded-xl',
              connectionState === 'active'
                ? cn(themeConfig.accent, themeConfig.accentText)
                : isCyber
                  ? 'bg-[#00f2ff]/15 text-[#00f2ff]'
                  : themeConfig.isDark
                    ? 'bg-white/10 text-white'
                    : 'bg-black/5 text-gray-800'
            )}
          >
            <AudioLines className="w-4 h-4" />
          </div>
          <div className="min-w-0 pr-1">
            <div className="text-xs font-bold truncate leading-[1.6] py-0.5">{copy.title}</div>
            <div className={cn('text-[11px] truncate leading-[1.65] py-0.5', themeConfig.textMuted)}>
              {activeVoiceDisplayName} ·{' '}
              {connectionState === 'active'
                ? isAiSpeaking
                  ? copy.statusSpeaking
                  : copy.statusListening
                : hasSavedMemory
                  ? `${entries.length} ${isMy ? 'မှတ်တမ်း' : 'turns'}`
                  : copy.statusIdle}
            </div>
          </div>
        </div>

        <div
          className="flex items-center gap-1 shrink-0"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {connectionState === 'active' ? (
            <>
              <button
                type="button"
                onClick={() => setMicMuted((m) => !m)}
                className={cn(
                  'min-h-[44px] min-w-[44px] flex items-center justify-center border transition-all',
                  !isBrutal && 'rounded-xl',
                  micMuted
                    ? 'bg-red-500/20 border-red-500/50 text-red-400'
                    : subCardClass,
                  themeHover.icon
                )}
                aria-label={micMuted ? copy.micMuted : copy.micOn}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={stopSession}
                className={cn(
                  'min-h-[44px] min-w-[44px] flex items-center justify-center bg-red-600 text-white hover:bg-red-700 transition-all',
                  !isBrutal && 'rounded-xl'
                )}
                aria-label={copy.stopSession}
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={startSession}
              disabled={connectionState === 'connecting'}
              className={cn(
                'min-h-[44px] min-w-[44px] flex items-center justify-center transition-all',
                !isBrutal && 'rounded-xl',
                themeConfig.accent,
                themeConfig.accentText,
                themeHover.primary
              )}
              aria-label={hasSavedMemory ? copy.resumeLive : copy.startLive}
            >
              <Play className="w-4 h-4 fill-current" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onChangeWindowState('open')}
            className={cn(
              'min-h-[44px] min-w-[44px] flex items-center justify-center transition-all',
              !isBrutal && 'rounded-xl',
              themeHover.icon
            )}
            aria-label={copy.expand}
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              stopSession()
              onChangeWindowState('closed')
            }}
            className={cn(
              'min-h-[44px] min-w-[44px] flex items-center justify-center transition-all',
              !isBrutal && 'rounded-xl',
              themeHover.icon
            )}
            aria-label={copy.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </motion.div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 md:p-6">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => onChangeWindowState('minimized')}
        className="absolute inset-0 bg-black/65 backdrop-blur-sm"
      />

      {/* Main Studio Shell */}
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        transition={{ duration: 0.2 }}
        className={cn(
          'relative z-10 w-full max-w-4xl h-[92dvh] sm:h-[85dvh] max-h-[820px] flex flex-col border overflow-hidden transition-colors',
          !isBrutal && 'rounded-t-3xl sm:rounded-3xl',
          surfacePanel,
          fontClass,
          appLang === 'my' && myanmarFontClass
        )}
      >
        {/* Top Studio Header — responsive wrapping prevents mobile icon collisions */}
        <div
          className={cn(
            'shrink-0 px-3.5 sm:px-4 py-2.5 sm:py-3 border-b flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-2',
            isCyber
              ? 'border-[#00f2ff]/30'
              : isBrutal
                ? 'border-b-4 border-black'
                : themeConfig.border
          )}
        >
          <div className="order-1 flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className={cn(
                'w-9 h-9 flex items-center justify-center shrink-0',
                !isBrutal && 'rounded-xl',
                themeConfig.accent,
                themeConfig.accentText
              )}
            >
              <AudioLines className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate leading-[1.6] py-0.5">
                {copy.title}
              </h2>
              <p className={cn('text-[11px] sm:text-xs truncate leading-[1.6] py-0.5', themeConfig.textMuted)}>
                {copy.subtitle}
              </p>
            </div>
          </div>

          <div className="order-3 sm:order-2 w-full sm:w-auto flex items-center justify-between sm:justify-end gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={handleToggleVoiceTrain}
              className={cn(
                'min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 flex items-center gap-1.5 border text-xs font-bold whitespace-nowrap transition-all',
                !isBrutal && 'rounded-xl',
                voiceTrainEnabled
                  ? isCyber
                    ? 'bg-[#00f2ff]/20 border-[#00f2ff] text-[#00f2ff]'
                    : isBrutal
                      ? 'bg-emerald-300 border-black text-black'
                      : 'bg-emerald-500/20 border-emerald-500/60 text-emerald-500'
                  : subCardClass,
                themeHover.surface
              )}
              title={copy.passiveTrainToggleLabel}
              aria-pressed={voiceTrainEnabled}
            >
              <span
                className={cn(
                  'w-2 h-2 rounded-full shrink-0',
                  voiceTrainEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400/60'
                )}
              />
              <span>{voiceTrainEnabled ? copy.voiceTrainOn : copy.voiceTrainOff}</span>
              {activeTrainingProfile && voiceTrainEnabled && activeTrainingProfile.status !== 'complete' && (
                <span className="text-[10px] opacity-85 hidden sm:inline">
                  · {Math.round(activeTrainingProfile.progress)}%
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowMistakeMemory((s) => !s)}
              className={cn(
                'min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 flex items-center gap-1.5 border text-xs font-semibold whitespace-nowrap transition-all',
                !isBrutal && 'rounded-xl',
                showMistakeMemory
                  ? cn(themeConfig.accent, themeConfig.accentText)
                  : subCardClass,
                themeHover.surface
              )}
              title={copy.mistakeDrawerTitle}
            >
              <AudioWaveform className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">{copy.mistakesBtn}</span>
              {pronunciationMemory.filter((i) => i.status === 'trouble').length > 0 && (
                <span className="text-[11px] font-bold text-amber-500">
                  ({pronunciationMemory.filter((i) => i.status === 'trouble').length})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (!activeTrainingProfileId && trainedVoices.length === 0) {
                  handleCreateTrainedVoiceProfile({ openDrawer: true })
                } else {
                  setShowVoiceTrainer((s) => !s)
                }
              }}
              className={cn(
                'min-h-[40px] sm:min-h-[44px] px-3 flex items-center gap-1.5 border text-xs font-semibold whitespace-nowrap transition-all',
                !isBrutal && 'rounded-xl',
                showVoiceTrainer
                  ? cn(themeConfig.accent, themeConfig.accentText)
                  : subCardClass,
                themeHover.surface
              )}
              title={copy.trainVoiceBtn}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">{copy.trainVoiceBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowOptions((s) => !s)}
              className={cn(
                'min-h-[40px] sm:min-h-[44px] px-3 flex items-center gap-1.5 border text-xs font-semibold whitespace-nowrap transition-all',
                !isBrutal && 'rounded-xl',
                showOptions
                  ? cn(themeConfig.accent, themeConfig.accentText)
                  : subCardClass,
                themeHover.surface
              )}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span className="hidden xs:inline">{copy.options}</span>
            </button>
          </div>

          <div className="order-2 sm:order-3 flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onChangeWindowState('minimized')}
              className={cn(
                'min-h-[44px] min-w-[44px] flex items-center justify-center border transition-all',
                !isBrutal && 'rounded-xl',
                subCardClass,
                themeHover.icon
              )}
              title={copy.minimize}
              aria-label={copy.minimize}
            >
              <Minus className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                stopSession()
                onChangeWindowState('closed')
              }}
              className={cn(
                'min-h-[44px] min-w-[44px] flex items-center justify-center border transition-all',
                !isBrutal && 'rounded-xl',
                subCardClass,
                themeHover.icon
              )}
              title={copy.close}
              aria-label={copy.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clean Unboxed Status + Active Voice + Waveform Strip */}
        <div
          className={cn(
            'shrink-0 px-4 py-2 border-b flex items-center justify-between gap-3 text-xs',
            isCyber
              ? 'border-[#00f2ff]/20'
              : isBrutal
                ? 'border-b-2 border-black'
                : themeConfig.border
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            {connectionState === 'active' && (
              <span
                className={cn(
                  'w-2 h-2 rounded-full shrink-0',
                  isAiSpeaking ? 'bg-amber-400' : 'bg-emerald-500 animate-pulse'
                )}
              />
            )}
            <span className="font-semibold shrink-0 leading-[1.65] py-0.5">
              {activeVoiceDisplayName}
            </span>
            <span aria-hidden="true" className={themeConfig.textMuted}>
              ·
            </span>
            <span className={cn('truncate leading-[1.65] py-0.5', themeConfig.textMuted)}>
              {connectionState === 'connecting'
                ? copy.connecting
                : connectionState === 'active'
                  ? interactionStatus === 'IN_PROGRESS'
                    ? copy.statusReasoning
                    : isAiSpeaking
                      ? copy.statusSpeaking
                      : copy.statusListening
                  : hasSavedMemory
                    ? `${copy.statusMemoryReady} (${entries.length})`
                    : copy.statusIdle}
            </span>
          </div>

          <div className="flex items-center gap-1 h-5 shrink-0" aria-hidden="true">
            {[0.35, 0.65, 1, 0.75, 0.45].map((weight, idx) => {
              const barScale =
                connectionState === 'active'
                  ? Math.max(0.2, Math.min(1, (isAiSpeaking ? 0.85 : audioLevel) * weight + 0.15))
                  : 0.2
              return (
                <div
                  key={idx}
                  style={{ transform: `scaleY(${barScale})` }}
                  className={cn(
                    'w-1 h-4 origin-bottom transition-transform duration-75',
                    !isBrutal && 'rounded-full',
                    connectionState === 'active'
                      ? isCyber
                        ? 'bg-[#00f2ff]'
                        : isBrutal
                          ? 'bg-[#ff3e00]'
                          : 'bg-emerald-500'
                      : themeConfig.isDark
                        ? 'bg-white/20'
                        : 'bg-black/15'
                  )}
                />
              )
            })}
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {/* Context-aware Error Alert */}
          <AnimatePresence>
            {errorMsg && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className={cn(
                  'p-3.5 border flex flex-wrap items-center justify-between gap-3 text-xs',
                  !isBrutal && 'rounded-2xl',
                  isBrutal
                    ? 'bg-red-100 border-2 border-black text-red-900'
                    : themeConfig.isDark
                      ? 'bg-red-500/15 border-red-500/40 text-red-200'
                      : 'bg-red-50 border-red-300 text-red-800'
                )}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <AlertTriangle
                    className={cn(
                      'w-4 h-4 shrink-0 mt-0.5',
                      themeConfig.isDark ? 'text-red-400' : 'text-red-600'
                    )}
                  />
                  <span className="leading-relaxed break-words">{errorMsg}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {errorKind === 'camera' ? (
                    <button
                      type="button"
                      onClick={() => startCameraCapture()}
                      className={cn(
                        'min-h-[44px] px-3 py-2 font-bold border whitespace-nowrap transition-all',
                        !isBrutal && 'rounded-xl',
                        isBrutal
                          ? 'bg-black text-white border-black'
                          : themeConfig.isDark
                            ? 'bg-red-500/25 border-red-400/50 text-white hover:bg-red-500/35'
                            : 'bg-red-600 border-red-600 text-white hover:bg-red-700'
                      )}
                    >
                      {isMy ? 'ပြန်စမ်းမည်' : 'Retry'}
                    </button>
                  ) : errorKind === 'api' ? (
                    <button
                      type="button"
                      onClick={onOpenApiSettings}
                      className={cn(
                        'min-h-[44px] px-3 py-2 font-bold border whitespace-nowrap transition-all',
                        !isBrutal && 'rounded-xl',
                        isBrutal
                          ? 'bg-black text-white border-black'
                          : themeConfig.isDark
                            ? 'bg-red-500/25 border-red-400/50 text-white hover:bg-red-500/35'
                            : 'bg-red-600 border-red-600 text-white hover:bg-red-700'
                      )}
                    >
                      {copy.openApiSettings}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null)
                      setErrorKind(null)
                    }}
                    className={cn(
                      'min-h-[44px] min-w-[44px] flex items-center justify-center border transition-all',
                      !isBrutal && 'rounded-xl',
                      themeConfig.isDark
                        ? 'border-white/15 hover:bg-white/10 text-current'
                        : 'border-red-300 hover:bg-red-100 text-red-700'
                    )}
                    aria-label={copy.close}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Gradual Passive AI Voice Trainer Drawer (ON/OFF Multi-Session Learning + New/Rename/Delete) */}
          <AnimatePresence initial={false}>
            {showVoiceTrainer && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className={cn('p-4 border space-y-3', !isBrutal && 'rounded-2xl', subCardClass)}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold">
                        <Sparkles className={cn('w-4 h-4 shrink-0', themeConfig.icon)} />
                        <span>{copy.voiceTrainerTitle}</span>
                      </div>
                      <p className={cn('text-[11px] mt-0.5 leading-relaxed', themeConfig.textMuted)}>
                        {copy.voiceTrainerSubtitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCreateTrainedVoiceProfile({ openDrawer: true })}
                        className={cn(
                          'min-h-[40px] px-3 border text-xs font-bold flex items-center gap-1 transition-all',
                          !isBrutal && 'rounded-xl',
                          themeConfig.accent,
                          themeConfig.accentText,
                          themeHover.primary
                        )}
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>{copy.newVoiceProfile}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowVoiceTrainer(false)}
                        className={cn(
                          'min-h-[40px] min-w-[40px] flex items-center justify-center border transition-all',
                          !isBrutal && 'rounded-xl',
                          inputFieldClass
                        )}
                        aria-label={copy.close}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* AI Voice Train Global ON / OFF Switch */}
                  <div
                    className={cn(
                      'p-2.5 border flex flex-wrap items-center justify-between gap-2',
                      !isBrutal && 'rounded-xl',
                      inputFieldClass
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold flex items-center gap-2">
                        <span>{copy.passiveTrainToggleLabel}</span>
                        {isEvaluatingVoice && (
                          <span className={cn('text-[11px] font-semibold flex items-center gap-1', themeConfig.icon)}>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>{copy.evaluating}</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleVoiceTrain}
                      className={cn(
                        'min-h-[38px] px-3.5 border text-xs font-bold flex items-center gap-1.5 transition-all shrink-0',
                        !isBrutal && 'rounded-xl',
                        voiceTrainEnabled
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : inputFieldClass
                      )}
                      aria-pressed={voiceTrainEnabled}
                    >
                      <span
                        className={cn(
                          'w-2 h-2 rounded-full',
                          voiceTrainEnabled ? 'bg-white animate-pulse' : 'bg-gray-400'
                        )}
                      />
                      <span>{voiceTrainEnabled ? copy.voiceTrainOn : copy.voiceTrainOff}</span>
                    </button>
                  </div>

                  {/* Voice Profile Tabs */}
                  {trainedVoices.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {trainedVoices.map((profile) => {
                        const isActive = profile.id === activeTrainingProfileId
                        const isComplete = profile.status === 'complete'
                        return (
                          <button
                            key={profile.id}
                            type="button"
                            onClick={() => {
                              setActiveTrainingProfileId(profile.id)
                              resetCapturedTrainingAudio()
                            }}
                            className={cn(
                              'min-h-[40px] px-3 py-1.5 border text-xs font-semibold flex items-center gap-1.5 transition-all',
                              !isBrutal && 'rounded-xl',
                              isActive
                                ? cn(themeConfig.accent, themeConfig.accentText)
                                : inputFieldClass
                            )}
                          >
                            {isComplete ? (
                              <Check className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Lock className="w-3 h-3 shrink-0 opacity-75" />
                            )}
                            <span className="truncate max-w-[140px]">{profile.name}</span>
                            <span className="text-[10px] opacity-80">
                              {isComplete ? '100%' : `${Math.round(profile.progress)}%`}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {/* Active Profile Details */}
                  {activeTrainingProfile && (
                    <div
                      className={cn(
                        'p-3 border space-y-3',
                        !isBrutal && 'rounded-xl',
                        inputFieldClass
                      )}
                    >
                      {/* Top row: Name / Rename / Delete / Status badge */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {renamingVoiceId === activeTrainingProfile.id ? (
                          <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                            <input
                              type="text"
                              value={renameVoiceInput}
                              onChange={(e) => setRenameVoiceInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  handleConfirmRenameVoice(activeTrainingProfile.id)
                                }
                              }}
                              className={cn(
                                'flex-1 min-w-0 min-h-[38px] px-2.5 border text-xs font-semibold focus:outline-none',
                                !isBrutal && 'rounded-lg',
                                inputFieldClass
                              )}
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleConfirmRenameVoice(activeTrainingProfile.id)}
                              className={cn(
                                'min-h-[38px] px-2.5 text-xs font-bold',
                                !isBrutal && 'rounded-lg',
                                themeConfig.accent,
                                themeConfig.accentText
                              )}
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingVoiceId(null)
                                setRenameVoiceInput('')
                              }}
                              className={cn(
                                'min-h-[38px] px-2 border text-xs',
                                !isBrutal && 'rounded-lg',
                                inputFieldClass
                              )}
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs sm:text-sm font-bold truncate">
                              {activeTrainingProfile.name}
                            </span>
                            <span
                              className={cn(
                                'text-[10px] font-bold px-2 py-0.5 shrink-0',
                                !isBrutal && 'rounded-md',
                                activeTrainingProfile.status === 'complete'
                                  ? 'bg-emerald-500/20 text-emerald-500'
                                  : 'bg-amber-500/20 text-amber-500'
                              )}
                            >
                              {activeTrainingProfile.status === 'complete'
                                ? copy.completeBadge
                                : `${copy.incompleteBadge} (${Math.round(activeTrainingProfile.progress)}%)`}
                            </span>
                          </div>
                        )}

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingVoiceId(activeTrainingProfile.id)
                              setRenameVoiceInput(activeTrainingProfile.name)
                            }}
                            className={cn(
                              'min-h-[38px] px-2.5 border text-[11px] font-semibold flex items-center gap-1',
                              !isBrutal && 'rounded-lg',
                              inputFieldClass
                            )}
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{copy.renameVoice}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTrainedVoice(activeTrainingProfile.id)}
                            className={cn(
                              'min-h-[38px] px-2.5 border text-[11px] font-semibold flex items-center gap-1 text-red-500',
                              !isBrutal && 'rounded-lg',
                              inputFieldClass
                            )}
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{copy.deleteVoice}</span>
                          </button>
                        </div>
                      </div>

                      {/* Gradual AI Progress Bar + Clean Unboxed Metrics */}
                      <div className="space-y-1.5">
                        <div className="h-2 w-full bg-black/15 dark:bg-white/10 rounded-full overflow-hidden">
                          <div
                            style={{
                              width: `${Math.max(4, Math.min(100, activeTrainingProfile.progress))}%`,
                            }}
                            className={cn(
                              'h-full transition-all duration-300',
                              activeTrainingProfile.status === 'complete'
                                ? 'bg-emerald-500'
                                : isCyber
                                  ? 'bg-[#00f2ff]'
                                  : 'bg-amber-500'
                            )}
                          />
                        </div>
                        <div className={cn('text-[11px] font-semibold flex flex-wrap items-center gap-x-2 gap-y-0.5', themeConfig.textMuted)}>
                          <span>
                            {isMy
                              ? `စကားပြောအကြိမ်: ${activeTrainingProfile.capturedTurns}`
                              : `Turns: ${activeTrainingProfile.capturedTurns}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {isMy
                              ? `စကားလုံး: ${activeTrainingProfile.capturedWordsCount}`
                              : `Words: ${activeTrainingProfile.capturedWordsCount}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {isMy
                              ? `စုစုပေါင်းအသံ: ${Math.round(activeTrainingProfile.accumulatedSpeechSec)}s`
                              : `Speech: ${Math.round(activeTrainingProfile.accumulatedSpeechSec)}s`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {isMy
                              ? `AI စစ်ဆေးမှု: ${activeTrainingProfile.checkpointCount}`
                              : `AI Checks: ${activeTrainingProfile.checkpointCount}`}
                          </span>
                        </div>
                        <p className={cn('text-[11px] leading-relaxed', themeConfig.textMuted)}>
                          {activeTrainingProfile.feedback || copy.lockedTrainerHint}
                        </p>
                        {activeTrainingProfile.accentProfile && (
                          <p className={cn('text-[11px] font-semibold', themeConfig.icon)}>
                            {activeTrainingProfile.accentProfile}
                          </p>
                        )}
                      </div>

                      {/* Completion Unlock Action */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {activeTrainingProfile.status === 'complete' ? (
                          <button
                            type="button"
                            disabled={connectionState !== 'idle'}
                            onClick={() => {
                              setSelectedVoice(toTrainedVoiceOptionId(activeTrainingProfile.id))
                              setShowVoiceTrainer(false)
                            }}
                            className={cn(
                              'min-h-[42px] px-3.5 border text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50',
                              !isBrutal && 'rounded-xl',
                              selectedVoice === toTrainedVoiceOptionId(activeTrainingProfile.id)
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : cn(themeConfig.accent, themeConfig.accentText, themeHover.primary)
                            )}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {selectedVoice === toTrainedVoiceOptionId(activeTrainingProfile.id)
                                ? copy.activeInAiVoice
                                : copy.useTrainedVoice}
                            </span>
                          </button>
                        ) : (
                          <span className={cn('text-[11px] flex items-center gap-1.5', themeConfig.textMuted)}>
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isMy
                                ? 'AI မှ Complete ဖြစ်မှသာ AI Voice တွင် ရွေးသုံးနိုင်မည်'
                                : 'Locked until AI marks voice Complete'}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pronunciation & Mistake Memory Drawer */}
          <AnimatePresence initial={false}>
            {showMistakeMemory && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className={cn('p-4 border space-y-3', !isBrutal && 'rounded-2xl', subCardClass)}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold">
                        <AudioWaveform className={cn('w-4 h-4 shrink-0', themeConfig.icon)} />
                        <span>{copy.mistakeDrawerTitle}</span>
                      </div>
                      <p className={cn('text-[11px] mt-0.5 leading-relaxed', themeConfig.textMuted)}>
                        {copy.mistakeDrawerSub}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMistakeMemory(false)}
                      className={cn(
                        'min-h-[44px] min-w-[44px] flex items-center justify-center border transition-all shrink-0',
                        !isBrutal && 'rounded-xl',
                        inputFieldClass
                      )}
                      aria-label={copy.close}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Acoustic Re-Check Against Last Spoken Audio */}
                  <div className={cn('p-3 border space-y-2', !isBrutal && 'rounded-xl', inputFieldClass)}>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={practiceTargetInput}
                        onChange={(e) => setPracticeTargetInput(e.target.value)}
                        placeholder={copy.targetPhrasePlaceholder}
                        className={cn(
                          'sm:col-span-2 min-h-[44px] px-3 border text-xs font-semibold focus:outline-none',
                          !isBrutal && 'rounded-xl',
                          inputFieldClass
                        )}
                      />
                      <input
                        type="text"
                        value={practiceLanguageInput}
                        onChange={(e) => setPracticeLanguageInput(e.target.value)}
                        placeholder={copy.targetLangPlaceholder}
                        className={cn(
                          'min-h-[44px] px-3 border text-xs font-semibold focus:outline-none',
                          !isBrutal && 'rounded-xl',
                          inputFieldClass
                        )}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isCheckingAudioPron || !practiceTargetInput.trim()}
                      onClick={handleRunRawAudioPronCheck}
                      className={cn(
                        'w-full sm:w-auto min-h-[44px] px-4 border text-xs font-bold flex items-center justify-center gap-1.5 transition-all disabled:opacity-50',
                        !isBrutal && 'rounded-xl',
                        themeConfig.accent,
                        themeConfig.accentText,
                        themeHover.primary
                      )}
                    >
                      {isCheckingAudioPron ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {isCheckingAudioPron ? copy.checkingAudio : copy.recheckLastSpeech}
                      </span>
                    </button>
                  </div>

                  {pronunciationMemory.length === 0 ? (
                    <p className={cn('text-xs py-2 leading-relaxed', themeConfig.textMuted)}>
                      {copy.emptyMistakeMemory}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {pronunciationMemory.some((item) => item.status === 'trouble') && (
                        <div className="space-y-2">
                          <div className="text-[11px] font-bold text-amber-500 flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{copy.troubleHeading}</span>
                          </div>
                          <div className="space-y-2">
                            {pronunciationMemory
                              .filter((item) => item.status === 'trouble')
                              .map((item) => (
                                <div
                                  key={item.id}
                                  className={cn(
                                    'p-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5',
                                    !isBrutal && 'rounded-xl',
                                    inputFieldClass
                                  )}
                                >
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold">
                                      <span className={themeConfig.icon}>[{item.language}]</span>
                                      <span>{item.targetPhrase}</span>
                                      {item.phoneticReading && (
                                        <span className={cn('font-normal', themeConfig.textMuted)}>
                                          ({item.phoneticReading})
                                        </span>
                                      )}
                                    </div>
                                    <div className={cn('text-[11px] flex flex-wrap items-center gap-x-2', themeConfig.textMuted)}>
                                      <span>{isMy ? `ရမှတ်: ${item.lastScore}%` : `Score: ${item.lastScore}%`}</span>
                                      <span aria-hidden="true">·</span>
                                      <span>{isMy ? `အကြိမ်: ${item.attempts}` : `Attempts: ${item.attempts}`}</span>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-amber-500 font-semibold">
                                        {isMy ? `အမှား: ${item.mistakes}` : `Mistakes: ${item.mistakes}`}
                                      </span>
                                    </div>
                                    {item.lastHeardNote && (
                                      <p className="text-[11px] text-amber-500/95 leading-snug">
                                        {isMy ? 'ကြားရသံ: ' : 'Heard: '}
                                        {item.lastHeardNote}
                                      </p>
                                    )}
                                    {item.coachingTip && (
                                      <p className={cn('text-[11px] leading-snug', themeConfig.textMuted)}>
                                        {item.coachingTip}
                                      </p>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handlePracticeMemoryItem(item)}
                                      className={cn(
                                        'min-h-[44px] px-3 border text-xs font-bold transition-all',
                                        !isBrutal && 'rounded-xl',
                                        themeConfig.accent,
                                        themeConfig.accentText,
                                        themeHover.primary
                                      )}
                                    >
                                      {copy.practiceWordBtn}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePronMemoryItem(item.id)}
                                      className={cn(
                                        'min-h-[44px] min-w-[44px] flex items-center justify-center border text-red-500 transition-all',
                                        !isBrutal && 'rounded-xl',
                                        inputFieldClass
                                      )}
                                      aria-label={`Delete ${item.targetPhrase}`}
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}

                      {pronunciationMemory.some((item) => item.status === 'mastered') && (
                        <div className="space-y-2">
                          <div className="text-[11px] font-bold text-emerald-500 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{copy.masteredHeading}</span>
                          </div>
                          <div className="space-y-1.5">
                            {pronunciationMemory
                              .filter((item) => item.status === 'mastered')
                              .slice(0, 8)
                              .map((item) => (
                                <div
                                  key={item.id}
                                  className={cn(
                                    'px-3 py-2 border flex items-center justify-between gap-2 text-xs',
                                    !isBrutal && 'rounded-xl',
                                    inputFieldClass
                                  )}
                                >
                                  <div className="min-w-0 flex-1 truncate">
                                    <span className="font-bold text-emerald-500 mr-1.5">✓</span>
                                    <span className="font-semibold">{item.targetPhrase}</span>
                                    <span className={cn('ml-1.5 text-[11px]', themeConfig.textMuted)}>
                                      ({item.language} · {item.lastScore}%)
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePronMemoryItem(item.id)}
                                    className="min-h-[44px] min-w-[44px] flex items-center justify-center text-red-400 opacity-80 hover:opacity-100 shrink-0"
                                    aria-label={`Remove ${item.targetPhrase}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Collapsible Options Panel */}
          <AnimatePresence initial={false}>
            {showOptions && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-visible"
              >
                <div className={cn('p-4 border space-y-4', !isBrutal && 'rounded-2xl', subCardClass)}>
                  {/* AI Voice Picker + Thinking Depth */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className={cn('text-xs font-semibold block', themeConfig.textMuted)}>
                        {copy.voiceLabel}
                      </label>
                      <GeminiVoiceSelector
                        voices={voices}
                        trainedVoices={trainedVoices}
                        selectedVoiceId={selectedVoice}
                        onSelectVoice={setSelectedVoice}
                        onOpenVoiceTrainer={() => {
                          if (!activeTrainingProfileId && trainedVoices.length === 0) {
                            handleCreateTrainedVoiceProfile({ openDrawer: true })
                          } else {
                            setShowVoiceTrainer(true)
                          }
                        }}
                        disabled={connectionState !== 'idle'}
                        appLang={appLang}
                        geminiApiKey={geminiApiKey}
                        isCyber={isCyber}
                        isBrutal={isBrutal}
                        isGlass={isGlass}
                        themeConfig={themeConfig}
                        themeHover={themeHover}
                        onPreviewError={(msg) => {
                          setErrorKind(
                            msg.toLowerCase().includes('api') || msg.toLowerCase().includes('key')
                              ? 'api'
                              : 'general'
                          )
                          setErrorMsg(msg)
                        }}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className={cn('text-xs font-semibold flex items-center gap-1.5', themeConfig.textMuted)}>
                        <Brain className="w-3.5 h-3.5" />
                        <span>{copy.thinkingLabel}</span>
                      </label>
                      <div className="relative">
                        <select
                          value={thinkingDepth}
                          onChange={(e) => setThinkingDepth(e.target.value as ThinkingDepth)}
                          disabled={connectionState !== 'idle'}
                          className={cn(
                            'w-full min-h-[44px] px-3 pr-8 border text-xs font-semibold appearance-none focus:outline-none disabled:opacity-60',
                            !isBrutal && 'rounded-xl',
                            inputFieldClass
                          )}
                        >
                          <option value="MINIMAL">{copy.thinkingMinimal}</option>
                          <option value="LOW">{copy.thinkingLow}</option>
                          <option value="MEDIUM">{copy.thinkingMedium}</option>
                          <option value="HIGH">{copy.thinkingHigh}</option>
                        </select>
                        <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none opacity-65" />
                      </div>
                    </div>
                  </div>

                  {/* Vision Source (Audio Only vs Camera — Screen removed per request) */}
                  <div className="space-y-1.5">
                    <label className={cn('text-xs font-semibold block', themeConfig.textMuted)}>
                      {copy.visionLabel}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={stopVisionCapture}
                        className={cn(
                          'min-h-[44px] px-3 border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all',
                          !isBrutal && 'rounded-xl',
                          visionSource === 'none'
                            ? cn(themeConfig.accent, themeConfig.accentText)
                            : inputFieldClass
                        )}
                      >
                        <VideoOff className="w-4 h-4 shrink-0" />
                        <span className="truncate">{copy.visionOff}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startCameraCapture()}
                        className={cn(
                          'min-h-[44px] px-3 border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all',
                          !isBrutal && 'rounded-xl',
                          visionSource === 'camera'
                            ? cn(themeConfig.accent, themeConfig.accentText)
                            : inputFieldClass
                        )}
                      >
                        <Video className="w-4 h-4 shrink-0" />
                        <span className="truncate">{copy.visionCamera}</span>
                      </button>
                    </div>
                  </div>

                  {/* Strict Pronunciation Gate + Pause Wait Time (VAD Patience) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className={cn('text-xs font-semibold flex items-center gap-1.5', themeConfig.textMuted)}>
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>{copy.strictCoachLabel}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setStrictPronunciationMode((v) => !v)}
                        aria-pressed={strictPronunciationMode}
                        className={cn(
                          'w-full min-h-[44px] px-3 border text-xs font-bold flex items-center justify-between gap-2 transition-all',
                          !isBrutal && 'rounded-xl',
                          strictPronunciationMode
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : inputFieldClass
                        )}
                      >
                        <span>
                          {strictPronunciationMode ? copy.strictCoachOn : copy.strictCoachOff}
                        </span>
                        <span
                          className={cn(
                            'w-2 h-2 rounded-full shrink-0',
                            strictPronunciationMode ? 'bg-white' : 'bg-gray-400'
                          )}
                        />
                      </button>
                      <p className={cn('text-[11px] leading-snug', themeConfig.textMuted)}>
                        {copy.strictCoachHint}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className={cn('text-xs font-semibold flex items-center gap-1.5', themeConfig.textMuted)}>
                        <Timer className="w-3.5 h-3.5 shrink-0" />
                        <span>{copy.patienceLabel}</span>
                      </label>
                      <div className="relative">
                        <select
                          value={turnPatience}
                          onChange={(e) => setTurnPatience(e.target.value as TurnPatienceMode)}
                          disabled={connectionState !== 'idle'}
                          className={cn(
                            'w-full min-h-[44px] px-3 pr-8 border text-xs font-semibold appearance-none focus:outline-none disabled:opacity-60',
                            !isBrutal && 'rounded-xl',
                            inputFieldClass
                          )}
                        >
                          <option value="fast">{copy.patienceFast}</option>
                          <option value="coach">{copy.patienceCoach}</option>
                          <option value="extended">{copy.patienceExtended}</option>
                        </select>
                        <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none opacity-65" />
                      </div>
                    </div>
                  </div>

                  {/* System Instruction + Starter Presets + User Custom Presets CRUD */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <label className={cn('text-xs font-semibold', themeConfig.textMuted)}>
                          {copy.instructionLabel}
                        </label>
                        <span className={cn('text-[11px] font-semibold opacity-75', themeConfig.icon)}>
                          · {appLangOpt.flag} {appLangOpt.nativeName}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPresetId(null)
                          setPresetTitleInput('')
                          setPresetBodyInput(systemInstruction)
                          setShowCustomPresetForm((s) => !s)
                        }}
                        className={cn(
                          'min-h-[34px] px-2.5 border text-[11px] font-bold flex items-center gap-1 transition-all',
                          !isBrutal && 'rounded-lg',
                          showCustomPresetForm
                            ? cn(themeConfig.accent, themeConfig.accentText)
                            : inputFieldClass,
                          themeHover.surface
                        )}
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>{copy.addCustomPreset}</span>
                      </button>
                    </div>

                    {/* Preset Chips (Default No-Description + Starter + Custom CRUD chips) */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        {
                          id: 'starter-default',
                          label: copy.presetDefault,
                          text: '',
                        },
                        {
                          id: 'starter-assistant',
                          label: copy.presetAssistant,
                          text: appLangOpt.livePresets.assistant,
                        },
                        {
                          id: 'starter-coach',
                          label: copy.presetTutor,
                          text: appLangOpt.livePresets.coach,
                        },
                      ].map((preset) => {
                        const isCurrent = systemInstruction.trim() === preset.text.trim()
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setSystemInstruction(preset.text)
                              if (preset.id === 'starter-coach') {
                                setStrictPronunciationMode(true)
                                setTurnPatience((curr) => (curr === 'fast' ? 'coach' : curr))
                              }
                            }}
                            className={cn(
                              'min-h-[40px] px-3 py-1.5 border text-[11px] font-semibold transition-all',
                              !isBrutal && 'rounded-xl',
                              isCurrent
                                ? cn(themeConfig.accent, themeConfig.accentText)
                                : inputFieldClass,
                              !isCurrent && themeHover.surface
                            )}
                          >
                            {preset.label}
                          </button>
                        )
                      })}

                      {customPresets.map((preset) => {
                        const isCurrent = systemInstruction.trim() === preset.instruction.trim()
                        return (
                          <div
                            key={preset.id}
                            className={cn(
                              'min-h-[38px] flex items-center border overflow-hidden transition-all',
                              !isBrutal && 'rounded-xl',
                              isCurrent
                                ? cn(themeConfig.accent, themeConfig.accentText)
                                : inputFieldClass
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => setSystemInstruction(preset.instruction)}
                              className="px-2.5 py-1.5 text-[11px] font-semibold max-w-[160px] truncate"
                              title={preset.instruction}
                            >
                              {preset.label}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPresetId(preset.id)
                                setPresetTitleInput(preset.label)
                                setPresetBodyInput(preset.instruction)
                                setShowCustomPresetForm(true)
                              }}
                              className="px-1.5 py-1.5 opacity-75 hover:opacity-100"
                              title={isMy ? 'ပြင်မည်' : 'Edit'}
                              aria-label={`Edit ${preset.label}`}
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomPreset(preset.id)}
                              className="px-1.5 pr-2 py-1.5 opacity-75 hover:opacity-100 text-red-400"
                              title={isMy ? 'ဖျက်မည်' : 'Delete'}
                              aria-label={`Delete ${preset.label}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )
                      })}
                    </div>

                    {/* Inline Create / Edit Custom Preset Form */}
                    {showCustomPresetForm && (
                      <div
                        className={cn(
                          'p-3 border space-y-2',
                          !isBrutal && 'rounded-xl',
                          inputFieldClass
                        )}
                      >
                        <input
                          type="text"
                          value={presetTitleInput}
                          onChange={(e) => setPresetTitleInput(e.target.value)}
                          placeholder={copy.customPresetTitlePlaceholder}
                          className={cn(
                            'w-full min-h-[38px] px-2.5 border text-xs font-semibold focus:outline-none',
                            !isBrutal && 'rounded-lg',
                            inputFieldClass
                          )}
                        />
                        <textarea
                          rows={2}
                          value={presetBodyInput}
                          onChange={(e) => setPresetBodyInput(e.target.value)}
                          placeholder={copy.customPresetBodyPlaceholder}
                          className={cn(
                            'w-full min-h-[54px] px-2.5 py-1.5 border text-xs resize-none focus:outline-none',
                            !isBrutal && 'rounded-lg',
                            inputFieldClass
                          )}
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setShowCustomPresetForm(false)
                              setEditingPresetId(null)
                            }}
                            className={cn(
                              'min-h-[36px] px-3 border text-xs font-semibold',
                              !isBrutal && 'rounded-lg',
                              inputFieldClass
                            )}
                          >
                            {copy.cancel}
                          </button>
                          <button
                            type="button"
                            disabled={!presetTitleInput.trim() || !presetBodyInput.trim()}
                            onClick={handleSaveCustomPreset}
                            className={cn(
                              'min-h-[36px] px-3 text-xs font-bold disabled:opacity-50',
                              !isBrutal && 'rounded-lg',
                              themeConfig.accent,
                              themeConfig.accentText
                            )}
                          >
                            {copy.savePreset}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row gap-2">
                      <textarea
                        rows={2}
                        value={systemInstruction}
                        onChange={(e) => setSystemInstruction(e.target.value)}
                        placeholder={copy.instructionPlaceholder}
                        className={cn(
                          'flex-1 min-w-0 min-h-[56px] px-3 py-2 border text-xs leading-relaxed resize-none focus:outline-none',
                          !isBrutal && 'rounded-xl',
                          inputFieldClass
                        )}
                      />
                      {connectionState === 'active' && (
                        <button
                          type="button"
                          onClick={handleApplyContextUpdate}
                          className={cn(
                            'min-h-[44px] px-3.5 border text-xs font-bold whitespace-nowrap flex items-center justify-center gap-1.5 transition-all shrink-0',
                            !isBrutal && 'rounded-xl',
                            themeConfig.accent,
                            themeConfig.accentText,
                            themeHover.primary
                          )}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{contextToast ? copy.contextUpdated : copy.applyContext}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Active Camera Preview */}
          {visionSource === 'camera' && (
            <div
              className={cn(
                'relative w-full max-w-md mx-auto aspect-video border overflow-hidden bg-black',
                !isBrutal && 'rounded-2xl',
                isCyber ? 'border-[#00f2ff]/60' : themeConfig.border
              )}
            >
              <video
                ref={videoPreviewRef}
                muted
                playsInline
                autoPlay
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-center justify-between gap-2 text-white text-xs">
                <span className="font-semibold">{copy.visionCamera} · 1 FPS</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleCameraFacing}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-black/70 border border-white/25 hover:bg-black text-white font-semibold flex items-center gap-1"
                    title={isMy ? 'ကင်မရာ ရှေ့/နောက် ပြောင်းမည်' : 'Flip camera'}
                  >
                    <SwitchCamera className="w-3.5 h-3.5" />
                    <span>{cameraFacingMode === 'environment' ? (isMy ? 'နောက်' : 'Rear') : (isMy ? 'ရှေ့' : 'Front')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopVisionCapture}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-black/70 border border-white/25 hover:bg-black text-white font-semibold"
                  >
                    {copy.visionOff}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Latest Live Pronunciation Check Banner */}
          <AnimatePresence>
            {latestPronCheck && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className={cn(
                  'p-3 border flex items-start justify-between gap-2.5 text-xs',
                  !isBrutal && 'rounded-2xl',
                  latestPronCheck.status === 'mastered'
                    ? themeConfig.isDark
                      ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-200'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : themeConfig.isDark
                      ? 'bg-amber-500/12 border-amber-500/40 text-amber-100'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                )}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-bold">
                    <span>
                      {latestPronCheck.status === 'mastered'
                        ? isMy
                          ? '✓ အသံထွက်မှန်ပါသည်'
                          : '✓ Pronunciation Passed'
                        : isMy
                          ? '↻ ပြန်လည်ပြောကြည့်ပါ'
                          : '↻ Repeat Same Word'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      [{latestPronCheck.language}] {latestPronCheck.targetPhrase}
                      {latestPronCheck.phoneticReading
                        ? ` (${latestPronCheck.phoneticReading})`
                        : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{latestPronCheck.lastScore}%</span>
                  </div>
                  {latestPronCheck.lastHeardNote && (
                    <p className="text-[11px] leading-snug opacity-90">
                      {isMy ? 'ကြားခဲ့ရသည့်အသံ: ' : 'Heard: '}
                      {latestPronCheck.lastHeardNote}
                    </p>
                  )}
                  {latestPronCheck.coachingTip && (
                    <p className="text-[11px] leading-snug opacity-85">
                      {latestPronCheck.coachingTip}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowMistakeMemory(true)}
                    className={cn(
                      'min-h-[44px] px-2.5 border text-[11px] font-bold transition-all',
                      !isBrutal && 'rounded-xl',
                      inputFieldClass
                    )}
                  >
                    {copy.mistakesBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLatestPronCheck(null)}
                    className={cn(
                      'min-h-[44px] min-w-[44px] flex items-center justify-center border transition-all',
                      !isBrutal && 'rounded-xl',
                      inputFieldClass
                    )}
                    aria-label={copy.close}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Persistent Memory & Live Transcript Feed */}
          {entries.length === 0 && !draftInput && !draftOutput ? (
            <div className="py-10 px-4 flex flex-col items-center justify-center text-center space-y-3">
              <div
                className={cn(
                  'w-14 h-14 flex items-center justify-center border',
                  !isBrutal && 'rounded-2xl',
                  subCardClass
                )}
              >
                <AudioLines className={cn('w-7 h-7', themeConfig.icon)} />
              </div>
              <h3 className="text-base sm:text-lg font-bold text-balance max-w-md">
                {copy.emptyTitle}
              </h3>
              <p className={cn('text-xs sm:text-sm max-w-md leading-relaxed', themeConfig.textMuted)}>
                {copy.emptyDesc}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {entries.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    'p-3.5 border space-y-2',
                    !isBrutal && 'rounded-2xl',
                    subCardClass
                  )}
                >
                  {item.inputText && (
                    <div className="space-y-0.5">
                      <div className={cn('text-[11px] font-semibold', themeConfig.textMuted)}>
                        {copy.heardLabel}
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed">{item.inputText}</p>
                    </div>
                  )}
                  {item.outputText && (
                    <div
                      className={cn(
                        'pt-2 border-t space-y-0.5',
                        themeConfig.isDark ? 'border-white/10' : 'border-black/10'
                      )}
                    >
                      <div className={cn('text-[11px] font-bold', themeConfig.icon)}>
                        {copy.replyLabel}
                      </div>
                      <p className="text-sm sm:text-base font-medium leading-relaxed">
                        {item.outputText}
                      </p>
                    </div>
                  )}
                </div>
              ))}

              {(draftInput || draftOutput) && (
                <div
                  className={cn(
                    'p-3.5 border space-y-2 opacity-90',
                    !isBrutal && 'rounded-2xl',
                    isCyber ? 'border-[#00f2ff] bg-[#00f2ff]/10' : subCardClass
                  )}
                >
                  {draftInput && (
                    <div className="space-y-0.5">
                      <div className={cn('text-[11px] font-semibold', themeConfig.textMuted)}>
                        {copy.heardLabel}
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed">{draftInput}</p>
                    </div>
                  )}
                  {draftOutput && (
                    <div
                      className={cn(
                        'pt-2 border-t space-y-0.5',
                        themeConfig.isDark ? 'border-white/10' : 'border-black/10'
                      )}
                    >
                      <div className={cn('text-[11px] font-bold', themeConfig.icon)}>
                        {copy.replyLabel}
                      </div>
                      <p className="text-sm sm:text-base font-medium leading-relaxed">
                        {draftOutput}
                      </p>
                    </div>
                  )}
                </div>
              )}
              <div ref={transcriptEndRef} />
            </div>
          )}

          {/* Mid-Session Text Prompt Input */}
          {connectionState === 'active' && (
            <form onSubmit={handleSendTextPrompt} className="flex gap-2 pt-1">
              <input
                type="text"
                value={textPrompt}
                onChange={(e) => setTextPrompt(e.target.value)}
                placeholder={copy.sendPromptPlaceholder}
                className={cn(
                  'flex-1 min-w-0 min-h-[44px] px-3.5 border text-xs sm:text-sm focus:outline-none',
                  !isBrutal && 'rounded-xl',
                  inputFieldClass
                )}
              />
              <button
                type="submit"
                disabled={!textPrompt.trim()}
                className={cn(
                  'min-h-[44px] min-w-[44px] px-3.5 flex items-center justify-center transition-all disabled:opacity-40',
                  !isBrutal && 'rounded-xl',
                  themeConfig.accent,
                  themeConfig.accentText,
                  themeHover.primary
                )}
                aria-label="Send prompt"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>

        {/* Sticky Ergonomic Bottom Control Bar */}
        <div
          className={cn(
            'shrink-0 px-4 py-3 border-t flex flex-wrap items-center justify-between gap-2.5',
            isCyber
              ? 'border-[#00f2ff]/30 bg-black/90'
              : isBrutal
                ? 'border-t-4 border-black bg-white'
                : themeConfig.border
          )}
        >
          {/* Left: Mic Mute + Speaker Mute & Volume */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMicMuted((m) => !m)}
              className={cn(
                'min-h-[44px] px-3 border flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-all',
                !isBrutal && 'rounded-xl',
                micMuted
                  ? 'bg-red-500/20 border-red-500/50 text-red-400'
                  : subCardClass,
                themeHover.surface
              )}
            >
              {micMuted ? <MicOff className="w-4 h-4 shrink-0" /> : <Mic className="w-4 h-4 shrink-0" />}
              <span className="hidden sm:inline">{micMuted ? copy.micMuted : copy.micOn}</span>
            </button>

            <button
              type="button"
              onClick={() => setSpeakerMuted((m) => !m)}
              className={cn(
                'min-h-[44px] px-3 border flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-all',
                !isBrutal && 'rounded-xl',
                speakerMuted
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-400'
                  : subCardClass,
                themeHover.surface
              )}
            >
              {speakerMuted ? (
                <VolumeX className="w-4 h-4 shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {speakerMuted ? copy.speakerMuted : `${Math.round(speakerVolume * 100)}%`}
              </span>
            </button>

            <input
              type="range"
              min={0.2}
              max={1.5}
              step={0.1}
              value={speakerVolume}
              onChange={(e) => setSpeakerVolume(Number(e.target.value))}
              aria-label="Output volume"
              className="hidden md:block w-20 accent-current cursor-pointer"
            />
          </div>

          {/* Center Primary CTA */}
          {connectionState === 'idle' ? (
            <button
              type="button"
              onClick={startSession}
              className={cn(
                'min-h-[48px] px-5 py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold whitespace-nowrap transition-all flex-1 sm:flex-initial',
                !isBrutal && 'rounded-2xl',
                themeConfig.accent,
                themeConfig.accentText,
                themeHover.primary,
                isBrutal && 'border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]'
              )}
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>{hasSavedMemory ? copy.resumeLive : copy.startLive}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopSession}
              className={cn(
                'min-h-[48px] px-5 py-2.5 flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-bold whitespace-nowrap transition-all flex-1 sm:flex-initial',
                !isBrutal && 'rounded-2xl',
                isBrutal && 'border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]'
              )}
            >
              <Square className="w-4 h-4 fill-current shrink-0" />
              <span>
                {connectionState === 'connecting' ? copy.connecting : copy.stopSession}
              </span>
            </button>
          )}

          {/* Right: Save to Chat & Clear Memory */}
          <div className="flex items-center gap-1.5">
            {entries.length > 0 && (
              <button
                type="button"
                onClick={() => onSaveEntriesToChat(entries)}
                className={cn(
                  'min-h-[44px] px-3 border flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-all',
                  !isBrutal && 'rounded-xl',
                  subCardClass,
                  themeHover.surface
                )}
                title={copy.saveToChat}
              >
                <MessageSquarePlus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{copy.saveToChat}</span>
              </button>
            )}
            {entries.length > 0 && (
              <button
                type="button"
                onClick={handleClearMemory}
                className={cn(
                  'min-h-[44px] px-3 border flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-all',
                  !isBrutal && 'rounded-xl',
                  subCardClass,
                  themeHover.surface
                )}
                title={copy.clearMemory}
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{copy.clearMemory}</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  )
}
