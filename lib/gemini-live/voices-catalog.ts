export interface LiveVoiceCatalogItem {
  id: string
  display_name: string
  gender: string
  accent?: string
  description?: string
}

export const CURATED_STUDIO_VOICES: LiveVoiceCatalogItem[] = [
  { id: 'Zephyr', display_name: 'Zephyr', gender: 'female', accent: 'Neutral', description: 'Bright, articulate conversational voice' },
  { id: 'Puck', display_name: 'Puck', gender: 'male', accent: 'Neutral', description: 'Upbeat, natural adult male voice' },
  { id: 'Kore', display_name: 'Kore', gender: 'female', accent: 'Neutral', description: 'Warm, balanced adult female voice' },
  { id: 'Charon', display_name: 'Charon', gender: 'male', accent: 'Neutral', description: 'Deep, steady broadcast male voice' },
  { id: 'Fenrir', display_name: 'Fenrir', gender: 'male', accent: 'Neutral', description: 'Expressive, resonant male voice' },
  { id: 'Aoede', display_name: 'Aoede', gender: 'female', accent: 'Neutral', description: 'Calm, smooth narrative female voice' },
  { id: 'Orus', display_name: 'Orus', gender: 'male', accent: 'Neutral', description: 'Crisp, clear studio male voice' },
  { id: 'Leda', display_name: 'Leda', gender: 'female', accent: 'Neutral', description: 'Gentle, youthful female voice' },
  { id: 'Achernar', display_name: 'Achernar', gender: 'female', accent: 'General American', description: 'Soft, graceful female voice' },
  { id: 'Achird', display_name: 'Achird', gender: 'male', accent: 'General American', description: 'Friendly, relaxed male voice' },
  { id: 'Algenib', display_name: 'Algenib', gender: 'male', accent: 'General American', description: 'Gravelly, warm male voice' },
  { id: 'Algieba', display_name: 'Algieba', gender: 'male', accent: 'General American', description: 'Smooth, confident male voice' },
  { id: 'Alnilam', display_name: 'Alnilam', gender: 'male', accent: 'General American', description: 'Firm, clear male voice' },
  { id: 'Autonoe', display_name: 'Autonoe', gender: 'female', accent: 'General American', description: 'Bright, cheerful female voice' },
  { id: 'Callirrhoe', display_name: 'Callirrhoe', gender: 'female', accent: 'General American', description: 'Easy-going, clear female voice' },
  { id: 'Despina', display_name: 'Despina', gender: 'female', accent: 'General American', description: 'Smooth, polished female voice' },
  { id: 'Enceladus', display_name: 'Enceladus', gender: 'male', accent: 'General American', description: 'Breathy, gentle male voice' },
  { id: 'Erinome', display_name: 'Erinome', gender: 'female', accent: 'General American', description: 'Clear, poised female voice' },
  { id: 'Gacrux', display_name: 'Gacrux', gender: 'female', accent: 'General American', description: 'Mature, reassuring female voice' },
  { id: 'Iapetus', display_name: 'Iapetus', gender: 'male', accent: 'General American', description: 'Clear, conversational male voice' },
  { id: 'Laomedeia', display_name: 'Laomedeia', gender: 'female', accent: 'General American', description: 'Upbeat, lively female voice' },
  { id: 'Pulcherrima', display_name: 'Pulcherrima', gender: 'female', accent: 'General American', description: 'Forward, expressive female voice' },
  { id: 'Rasalgethi', display_name: 'Rasalgethi', gender: 'male', accent: 'General American', description: 'Informative, steady male voice' },
  { id: 'Sadachbia', display_name: 'Sadachbia', gender: 'male', accent: 'General American', description: 'Lively, engaging male voice' },
  { id: 'Sadaltager', display_name: 'Sadaltager', gender: 'male', accent: 'General American', description: 'Knowledgeable, calm male voice' },
  { id: 'Schedar', display_name: 'Schedar', gender: 'male', accent: 'General American', description: 'Even, composed male voice' },
  { id: 'Sulafat', display_name: 'Sulafat', gender: 'female', accent: 'General American', description: 'Warm, approachable female voice' },
  { id: 'Umbriel', display_name: 'Umbriel', gender: 'male', accent: 'General American', description: 'Easy-going, calm male voice' },
  { id: 'Vindemiatrix', display_name: 'Vindemiatrix', gender: 'female', accent: 'General American', description: 'Gentle, attentive female voice' },
  { id: 'Zubenelgenubi', display_name: 'Zubenelgenubi', gender: 'male', accent: 'General American', description: 'Casual, natural male voice' },
]

const PRIORITY_VOICE_ORDER = CURATED_STUDIO_VOICES.map((v) => v.id.toLowerCase())

export function mergeLiveVoicesWithCatalog(
  apiVoices: LiveVoiceCatalogItem[]
): LiveVoiceCatalogItem[] {
  const curatedByKey = new Map<string, LiveVoiceCatalogItem>()
  for (const item of CURATED_STUDIO_VOICES) {
    curatedByKey.set(item.id.toLowerCase(), item)
  }

  const apiByKey = new Map<string, LiveVoiceCatalogItem>()
  for (const item of apiVoices) {
    if (item?.id) {
      apiByKey.set(item.id.toLowerCase(), item)
    }
  }

  const merged: LiveVoiceCatalogItem[] = []
  const seen = new Set<string>()

  for (const key of PRIORITY_VOICE_ORDER) {
    const apiMatch = apiByKey.get(key)
    const curated = curatedByKey.get(key)
    const chosen = apiMatch || curated
    if (chosen) {
      merged.push(chosen)
      seen.add(key)
    }
  }

  for (const item of apiVoices) {
    const key = item.id.toLowerCase()
    if (!seen.has(key)) {
      merged.push(item)
      seen.add(key)
    }
  }

  return merged
}

// App-language localized display names for all 30 studio voices
const LOCALIZED_STUDIO_VOICE_NAMES: Record<string, Record<string, string>> = {
  my: {
    zephyr: 'ဇေယျာ (လေပြေ)',
    puck: 'ပတ်ခ်',
    kore: 'ကိုရီ',
    charon: 'ခါရွန်',
    fenrir: 'ဖန်ရီ',
    aoede: 'အေအိုဒီ',
    orus: 'အိုရပ်စ်',
    leda: 'လီဒါ',
    achernar: 'အာခါနာ',
    achird: 'အာချဒ်',
    algenib: 'အယ်လ်ဂျနစ်',
    algieba: 'အယ်လ်ဂျီဘာ',
    alnilam: 'အယ်လ်နီလမ်',
    autonoe: 'အော်တိုနို',
    callirrhoe: 'ကယ်လီရို',
    despina: 'ဒက်စ်ပီနာ',
    enceladus: 'အန်ဆဲလဒတ်စ်',
    erinome: 'အယ်ရီနိုမီ',
    gacrux: 'ဂါခရပ်စ်',
    iapetus: 'အိုင်အာပီတပ်စ်',
    laomedeia: 'လာအိုမီဒီးယား',
    pulcherrima: 'ပယ်လ်ချယ်ရီမာ',
    rasalgethi: 'ရာဆယ်ဂီသီ',
    sadachbia: 'ဆဒါချ်ဘီယာ',
    sadaltager: 'ဆဒယ်တာဂျာ',
    schedar: 'ရှီဒါ',
    sulafat: 'ဆူလာဖတ်',
    umbriel: 'အမ်ဘရီရယ်',
    vindemiatrix: 'ဗင်ဒီမီယာထရစ်',
    zubenelgenubi: 'ဇူဘင်နယ်လ်ဂျနူဘီ',
  },
  ja: {
    zephyr: 'ゼファー',
    puck: 'パック',
    kore: 'コレー',
    charon: 'カロン',
    fenrir: 'フェンリル',
    aoede: 'アオイデー',
    orus: 'オルス',
    leda: 'レダ',
    achernar: 'アケルナル',
    achird: 'アキルド',
    algenib: 'アルゲニブ',
    algieba: 'アルギエバ',
    alnilam: 'アルニラム',
    autonoe: 'アウトノエ',
    callirrhoe: 'カリロエ',
    despina: 'デスピナ',
    enceladus: 'エンケラドゥス',
    erinome: 'エリノメ',
    gacrux: 'ガクルックス',
    iapetus: 'イアペトゥス',
    laomedeia: 'ラオメデイア',
    pulcherrima: 'プルケリマ',
    rasalgethi: 'ラス・アルゲティ',
    sadachbia: 'サダクビア',
    sadaltager: 'サダルタゲル',
    schedar: 'シェダル',
    sulafat: 'スラファト',
    umbriel: 'ウンブリエル',
    vindemiatrix: 'ヴィンデミアトリックス',
    zubenelgenubi: 'ズベン・エル・ゲヌビ',
  },
  ko: {
    zephyr: '제피르',
    puck: '퍽',
    kore: '코레',
    charon: '카론',
    fenrir: '펜리르',
    aoede: '아오이데',
    orus: '오루스',
    leda: '레다',
    achernar: '아케르나르',
    achird: '아키르드',
    algenib: '알게니브',
    algieba: '알기에바',
    alnilam: '알닐람',
    autonoe: '아우토노에',
    callirrhoe: '칼리로에',
    despina: '데스피나',
    enceladus: '엔셀라두스',
    erinome: '에리노메',
    gacrux: '가크룩스',
    iapetus: '이아페투스',
    laomedeia: '라오메데이아',
    pulcherrima: '풀케리마',
    rasalgethi: '라살게티',
    sadachbia: '사다크비아',
    sadaltager: '사달타게르',
    schedar: '셰다르',
    sulafat: '술라파트',
    umbriel: '움브리엘',
    vindemiatrix: '빈데미아트릭스',
    zubenelgenubi: '주벤엘게누비',
  },
  zh: {
    zephyr: '泽菲尔',
    puck: '帕克',
    kore: '科蕾',
    charon: '卡戎',
    fenrir: '芬里尔',
    aoede: '阿俄伊得',
    orus: '奥鲁斯',
    leda: '丽达',
    achernar: '水委一',
    achird: '阿奇德',
    algenib: '壁宿一',
    algieba: '轩辕十二',
    alnilam: '参宿二',
    autonoe: '奥托诺厄',
    callirrhoe: '卡利罗厄',
    despina: '德斯皮纳',
    enceladus: '恩克拉多斯',
    erinome: '厄里诺墨',
    gacrux: '十字架一',
    iapetus: '伊阿珀托斯',
    laomedeia: '拉俄墨得亚',
    pulcherrima: '梗河一',
    rasalgethi: '帝座',
    sadachbia: '坟墓一',
    sadaltager: '萨达尔塔格',
    schedar: '王良四',
    sulafat: '渐台三',
    umbriel: '天卫二',
    vindemiatrix: '东次将',
    zubenelgenubi: '氐宿一',
  },
  th: {
    zephyr: 'เซเฟอร์',
    puck: 'พัค',
    kore: 'โคเร',
    charon: 'คารอน',
    fenrir: 'เฟนริร์',
    aoede: 'เอโอดี',
    orus: 'โอรัส',
    leda: 'ลีดา',
    achernar: 'อาเคอร์นาร์',
    achird: 'อาเชิร์ด',
    algenib: 'อัลเจนิบ',
    algieba: 'อัลจีบา',
    alnilam: 'อัลนิลัม',
    autonoe: 'ออโตโนอี',
    callirrhoe: 'คัลลิโรอี',
    despina: 'เดสปินา',
    enceladus: 'เอนเซลาดัส',
    erinome: 'เอริโนมี',
    gacrux: 'กาครักซ์',
    iapetus: 'ไออาเพทัส',
    laomedeia: 'ลาโอมีเดีย',
    pulcherrima: 'พัลเคอร์ริมา',
    rasalgethi: 'ราซาลเกที',
    sadachbia: 'ซาดัคเบีย',
    sadaltager: 'ซาดาลตาเกอร์',
    schedar: 'เชดาร์',
    sulafat: 'ซูลาฟัต',
    umbriel: 'อัมเบรียล',
    vindemiatrix: 'วินดีมีอาทริกซ์',
    zubenelgenubi: 'ซูเบเนลเจนูบี',
  },
  hi: {
    zephyr: 'ज़ेफ़िर',
    puck: 'पक',
    kore: 'कोरे',
    charon: 'कैरॉन',
    fenrir: 'फ़ेन्रिर',
    aoede: 'एओडे',
    orus: 'ओरस',
    leda: 'लीडा',
    achernar: 'अचर्नर',
    achird: 'अचिर्ड',
    algenib: 'अल्जेनिब',
    algieba: 'अल्जीबा',
    alnilam: 'अलनिलम',
    autonoe: 'ऑटोनोए',
    callirrhoe: 'कैलीरो',
    despina: 'डेस्पिना',
    enceladus: 'एन्सेलाडस',
    erinome: 'एरिनोम',
    gacrux: 'गैक्रक्स',
    iapetus: 'इयापेटस',
    laomedeia: 'लाओमेडिया',
    pulcherrima: 'पुलचेरिमा',
    rasalgethi: 'रासलगेथी',
    sadachbia: 'सदाचबिया',
    sadaltager: 'सदलतागेर',
    schedar: 'शेडार',
    sulafat: 'सुलाफ़त',
    umbriel: 'अम्ब्रियल',
    vindemiatrix: 'विंडेमियाट्रिक्स',
    zubenelgenubi: 'ज़ुबेनेल्जेनुबी',
  },
  ar: {
    zephyr: 'زيفير',
    puck: 'باك',
    kore: 'كوري',
    charon: 'شارون',
    fenrir: 'فنرير',
    aoede: 'أويدي',
    orus: 'أوروس',
    leda: 'ليدا',
    achernar: 'آخر النهر',
    achird: 'أتشيرد',
    algenib: 'الجنب',
    algieba: 'الجبهة',
    alnilam: 'النظام',
    autonoe: 'أوتونو',
    callirrhoe: 'كاليروي',
    despina: 'ديسبينا',
    enceladus: 'إنسيلادوس',
    erinome: 'إيرينوم',
    gacrux: 'غاكروكس',
    iapetus: 'إيابيتوس',
    laomedeia: 'لاوميديا',
    pulcherrima: 'بولكيريما',
    rasalgethi: 'رأس الجاثي',
    sadachbia: 'سعد الأخبية',
    sadaltager: 'سعد التاجر',
    schedar: 'صدر',
    sulafat: 'سلحفاة',
    umbriel: 'أومبرييل',
    vindemiatrix: 'فينديمياتريكس',
    zubenelgenubi: 'الزبانى الجنوبي',
  },
  ru: {
    zephyr: 'Зефир',
    puck: 'Пак',
    kore: 'Кора',
    charon: 'Харон',
    fenrir: 'Фенрир',
    aoede: 'Аойда',
    orus: 'Орус',
    leda: 'Леда',
    achernar: 'Ахернар',
    achird: 'Ахирд',
    algenib: 'Альгениб',
    algieba: 'Альгиеба',
    alnilam: 'Альнилам',
    autonoe: 'Автоноя',
    callirrhoe: 'Каллироя',
    despina: 'Деспина',
    enceladus: 'Энцелад',
    erinome: 'Эринома',
    gacrux: 'Гакрукс',
    iapetus: 'Япет',
    laomedeia: 'Лаомедея',
    pulcherrima: 'Пульхеррима',
    rasalgethi: 'Рас Альгети',
    sadachbia: 'Садахбия',
    sadaltager: 'Садальтагер',
    schedar: 'Шедар',
    sulafat: 'Сулафат',
    umbriel: 'Умбриэль',
    vindemiatrix: 'Виндемиатрикс',
    zubenelgenubi: 'Зубен эль Генуби',
  },
}

const LOCALIZED_ROLE_PREFIXES: Record<string, Array<[RegExp, string]>> = {
  my: [
    [/^Digital Assistant\b/i, 'ဒစ်ဂျစ်တယ် အကူ'],
    [/^Authoritative Advisor\b/i, 'ကျွမ်းကျင် အကြံပေး'],
    [/^Commercial Voiceover\b/i, 'ကြော်ငြာ အသံ'],
    [/^Call Center Agent\b/i, 'ဝန်ဆောင်မှု ကိုယ်စားလှယ်'],
    [/^Tech Advisor\b/i, 'နည်းပညာ အကြံပေး'],
    [/^Training Voiceover\b/i, 'သင်ကြားရေး အသံ'],
    [/^Concierge\b/i, 'ဧည့်ကြို အသံ'],
    [/^Tutor\b/i, 'ဆရာ အသံ'],
  ],
  ja: [
    [/^Digital Assistant\b/i, 'デジタルアシスタント'],
    [/^Authoritative Advisor\b/i, 'アドバイザー'],
    [/^Commercial Voiceover\b/i, 'コマーシャルボイス'],
    [/^Call Center Agent\b/i, 'サポート担当'],
    [/^Tech Advisor\b/i, 'テックアドバイザー'],
    [/^Training Voiceover\b/i, 'トレーニング音声'],
    [/^Concierge\b/i, 'コンシェルジュ'],
    [/^Tutor\b/i, 'チューター'],
  ],
  ko: [
    [/^Digital Assistant\b/i, '디지털 어시스턴트'],
    [/^Authoritative Advisor\b/i, '전문 어드바이저'],
    [/^Commercial Voiceover\b/i, '광고 성우'],
    [/^Call Center Agent\b/i, '상담원'],
    [/^Tech Advisor\b/i, '테크 어드바이저'],
    [/^Training Voiceover\b/i, '교육 음성'],
    [/^Concierge\b/i, '컨시어지'],
    [/^Tutor\b/i, '튜터'],
  ],
  zh: [
    [/^Digital Assistant\b/i, '数字助手'],
    [/^Authoritative Advisor\b/i, '权威顾问'],
    [/^Commercial Voiceover\b/i, '商业配音'],
    [/^Call Center Agent\b/i, '客服专员'],
    [/^Tech Advisor\b/i, '技术顾问'],
    [/^Training Voiceover\b/i, '培训配音'],
    [/^Concierge\b/i, '礼宾顾问'],
    [/^Tutor\b/i, '语音导师'],
  ],
  th: [
    [/^Digital Assistant\b/i, 'ผู้ช่วยดิจิทัล'],
    [/^Authoritative Advisor\b/i, 'ที่ปรึกษา'],
    [/^Commercial Voiceover\b/i, 'เสียงโฆษณา'],
    [/^Call Center Agent\b/i, 'เจ้าหน้าที่บริการ'],
    [/^Tech Advisor\b/i, 'ที่ปรึกษาเทคโนโลยี'],
    [/^Training Voiceover\b/i, 'เสียงฝึกอบรม'],
    [/^Concierge\b/i, 'คอนเซียร์จ'],
    [/^Tutor\b/i, 'ติวเตอร์'],
  ],
}

export function localizeVoiceName(
  voiceIdOrName: string,
  appLang: string,
  fallbackDisplayName?: string
): string {
  const cleanId = String(voiceIdOrName || '').trim()
  const rawDisplay = String(fallbackDisplayName || cleanId || '').trim()
  const baseLang = appLang.startsWith('zh') ? 'zh' : appLang.split('-')[0].toLowerCase()

  const langTable = LOCALIZED_STUDIO_VOICE_NAMES[baseLang]
  if (langTable) {
    const byId = langTable[cleanId.toLowerCase()]
    if (byId) return byId
    const byDisplay = langTable[rawDisplay.toLowerCase()]
    if (byDisplay) return byDisplay
  }

  const roleRules = LOCALIZED_ROLE_PREFIXES[baseLang]
  if (roleRules) {
    for (const [pattern, replacement] of roleRules) {
      if (pattern.test(rawDisplay)) {
        return rawDisplay.replace(pattern, replacement)
      }
    }
  }

  return rawDisplay
}

export function localizeVoiceAccent(accent: string | undefined, appLang: string): string {
  const raw = String(accent || '').trim()
  if (!raw) return ''
  if (appLang !== 'my') return raw

  const lower = raw.toLowerCase()
  if (lower === 'neutral') return 'ပုံမှန်အသံ'
  if (lower === 'general american') return 'အမေရိကန်အသံ'
  if (lower === 'egyptian arabic') return 'အီဂျစ် အာရပ်'
  if (lower === 'modern standard arabic') return 'စံ အာရပ်'
  if (lower === 'amharic') return 'အမ်ဟာရစ်'
  return raw
}
