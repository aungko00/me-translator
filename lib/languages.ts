export interface AppLanguageOption {
  code: string
  flag: string
  nativeName: string
  englishName: string
  speechLang: string
  voiceSample: string
  livePresets: {
    assistant: string
    coach: string
  }
}

const FLAGSHIP_LANGUAGES: AppLanguageOption[] = [
  {
    code: 'my',
    flag: '🇲🇲',
    nativeName: 'မြန်မာစာ',
    englishName: 'Myanmar',
    speechLang: 'my-MM',
    voiceSample: 'မင်္ဂလာပါ၊ ဒါက Gemini 4 Live ရဲ့ အသံနမူနာ ဖြစ်ပါတယ်။',
    livePresets: {
      assistant:
        'သင်သည် ME Translator ထဲမှ Gemini 4 Live ဖြစ်သည်။ အသုံးပြုသူပြောဆိုသည့် သို့မဟုတ် တောင်းဆိုသည့် မည်သည့်ဘာသာစကားကိုမဆို ဘာသာစကားကန့်သတ်ချက်မရှိဘဲ သဘာဝကျကျ ရှင်းလင်းစွာ ပြန်လည်ဖြေကြားကူညီပေးပါ။',
      coach:
        'သင်သည် တိကျသော ဘာသာစကားနှင့် အသံထွက်ဆရာ ဖြစ်သည်။ တစ်ကြိမ်လျှင် စကားလုံး သို့မဟုတ် စာလုံး (၁) ခုသာ သင်ပေးပြီး အသုံးပြုသူ အသံထွက်မှန်ကန်တိကျမှသာ နောက်တစ်လုံးဆက်သင်ပါ။ အသံထွက်မှားခြင်း၊ လေယူလေသိမ်းလွဲခြင်း သို့မဟုတ် မဆိုင်သောစကားပြောခြင်းကို ဘယ်တော့မှ "မှန်ပါတယ်" ဟု မချီးကျူးဘဲ မှားသည့်နေရာကို ထောက်ပြကာ ပြန်ရွတ်ခိုင်းပါ။',
    },
  },
  {
    code: 'en',
    flag: '🇬🇧',
    nativeName: 'English',
    englishName: 'English',
    speechLang: 'en-US',
    voiceSample: 'Hello! This is a voice preview for Gemini 4 Live.',
    livePresets: {
      assistant:
        'You are Gemini 4 Live inside ME Translator. Respond naturally in whatever language the user speaks or requests without any language restriction while preserving conversation memory.',
      coach:
        'You are a strict pronunciation and language coach. Teach ONLY ONE word, letter, or phrase at a time. Wait patiently for the user to finish, verify real phonemes and tones strictly, NEVER praise wrong or gibberish speech, and require an accurate repeat before advancing.',
    },
  },
  {
    code: 'th',
    flag: '🇹🇭',
    nativeName: 'ไทย',
    englishName: 'Thai',
    speechLang: 'th-TH',
    voiceSample: 'สวัสดี นี่คือตัวอย่างเสียงสำหรับ Gemini 4 Live',
    livePresets: {
      assistant:
        'คุณคือ Gemini 4 Live ใน ME Translator ตอบกลับอย่างเป็นธรรมชาติในภาษาที่ผู้ใช้พูดหรือร้องขอได้อย่างอิสระโดยไม่จำกัดภาษา',
      coach:
        'คุณคือครูสอนภาษาที่ตรวจการออกเสียงอย่างเข้มงวด สอนทีละ 1 คำหรือ 1 ตัวอักษร รอให้ผู้เรียนพูดจบ ตรวจเสียงและวรรณยุกต์จริง อย่าชมว่าถูกต้องหากพูดผิด ให้บอกจุดผิดและฝึกซ้ำจนกว่าจะถูกจึงค่อยไปคำถัดไป',
    },
  },
  {
    code: 'ja',
    flag: '🇯🇵',
    nativeName: '日本語',
    englishName: 'Japanese',
    speechLang: 'ja-JP',
    voiceSample: 'こんにちは。これはGemini 4 Liveの音声プレビューです。',
    livePresets: {
      assistant:
        'あなたは ME Translator 内の Gemini 4 Live です。言語の制限なく、ユーザーが話す言葉や希望する言語に合わせて自然に会話しサポートしてください。',
      coach:
        'あなたは発音を厳密にチェックする語学コーチです。1回につき1単語または1フレーズだけを教え、話し終えるのを待ち、誤った発音には「正解」と言わず具体的な直し方を伝えて正確に言えるまで次に進まないでください。',
    },
  },
  {
    code: 'ko',
    flag: '🇰🇷',
    nativeName: '한국어',
    englishName: 'Korean',
    speechLang: 'ko-KR',
    voiceSample: '안녕하세요. Gemini 4 Live 음성 미리보기입니다.',
    livePresets: {
      assistant:
        '당신은 ME Translator의 Gemini 4 Live입니다. 언어 제한 없이 사용자가 말하거나 요청하는 모든 언어로 자연스럽게 대화하고 도와주세요.',
      coach:
        '당신은 발음을 엄격하게 지도하는 언어 코치입니다. 한 번에 한 단어나 표현만 가르치고, 학습자가 끝까지 말할 때까지 기다린 뒤 정확히 발음했을 때만 다음 단계로 넘어가세요.',
    },
  },
  {
    code: 'zh',
    flag: '🇨🇳',
    nativeName: '中文',
    englishName: 'Chinese',
    speechLang: 'zh-CN',
    voiceSample: '你好，这是 Gemini 4 Live 的语音预览。',
    livePresets: {
      assistant:
        '你是 ME Translator 中的 Gemini 4 Live。请不受语言限制，自然地使用用户正在说或指定的任何语言进行交流与协助。',
      coach:
        '你是一位严格纠音的多语言导师。每次只教一个字或一个词，耐心等用户说完，严格核对声母、韵母和声调；若发音不对或乱说，绝不要说“正确”，必须指出错误并让用户重读到准确后再继续。',
    },
  },
  {
    code: 'vi',
    flag: '🇻🇳',
    nativeName: 'Tiếng Việt',
    englishName: 'Vietnamese',
    speechLang: 'vi-VN',
    voiceSample: 'Xin chào! Đây là bản nghe thử giọng nói của Gemini 4 Live.',
    livePresets: {
      assistant:
        'Bạn là Gemini 4 Live trong ME Translator. Hãy trò chuyện và hỗ trợ tự nhiên bằng bất kỳ ngôn ngữ nào người dùng đang nói hoặc yêu cầu mà không bị giới hạn.',
      coach:
        'Bạn là gia sư đa ngôn ngữ thân thiện. Hãy giảng dạy và thực hành bất kỳ ngôn ngữ nào người dùng mong muốn.',
    },
  },
  {
    code: 'ms',
    flag: '🇲🇾',
    nativeName: 'Bahasa Melayu',
    englishName: 'Malay',
    speechLang: 'ms-MY',
    voiceSample: 'Hai! Ini ialah pratonton suara untuk Gemini 4 Live.',
    livePresets: {
      assistant:
        'Anda ialah Gemini 4 Live dalam ME Translator. Jawab secara semula jadi dalam apa jua bahasa yang dituturkan atau diminta pengguna tanpa sekatan bahasa.',
      coach:
        'Anda ialah jurulatih pelbagai bahasa. Ajarkan mana-mana bahasa yang diminta pengguna dengan jelas.',
    },
  },
  {
    code: 'id',
    flag: '🇮🇩',
    nativeName: 'Bahasa Indonesia',
    englishName: 'Indonesian',
    speechLang: 'id-ID',
    voiceSample: 'Halo! Ini adalah pratinjau suara untuk Gemini 4 Live.',
    livePresets: {
      assistant:
        'Anda adalah Gemini 4 Live di ME Translator. Berbicaralah secara alami dalam bahasa apa pun yang digunakan atau diminta pengguna tanpa batasan bahasa.',
      coach:
        'Anda adalah tutor multibahasa yang membantu. Ajarkan bahasa apa pun yang diminta pengguna dengan jelas.',
    },
  },
  {
    code: 'hi',
    flag: '🇮🇳',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    speechLang: 'hi-IN',
    voiceSample: 'नमस्ते! यह Gemini 4 Live के लिए वॉइस प्रीव्यू है।',
    livePresets: {
      assistant:
        'आप ME Translator में Gemini 4 Live हैं। बिना किसी भाषा प्रतिबंध के, उपयोगकर्ता द्वारा बोली या मांगी गई किसी भी भाषा में स्वाभाविक रूप से संवाद करें।',
      coach:
        'आप एक बहुभाषी शिक्षक हैं। उपयोगकर्ता द्वारा अनुरोधित किसी भी भाषा को स्पष्ट रूप से सिखाएं।',
    },
  },
  {
    code: 'km',
    flag: '🇰🇭',
    nativeName: 'ភាសាខ្មែរ',
    englishName: 'Khmer',
    speechLang: 'km-KH',
    voiceSample: 'សួស្តី! នេះគឺជាសំឡេងសាកល្បងសម្រាប់ Gemini 4 Live។',
    livePresets: {
      assistant:
        'You are Gemini 4 Live inside ME Translator. Respond naturally in whatever language the user speaks or requests without any language restriction.',
      coach:
        'You are a multilingual tutor. Teach any language requested by the user clearly and naturally.',
    },
  },
  {
    code: 'lo',
    flag: '🇱🇦',
    nativeName: 'ລາວ',
    englishName: 'Lao',
    speechLang: 'lo-LA',
    voiceSample: 'ສະບາຍດີ! ນີ້ແມ່ນຕົວຢ່າງສຽງສຳລັບ Gemini 4 Live.',
    livePresets: {
      assistant:
        'You are Gemini 4 Live inside ME Translator. Respond naturally in whatever language the user speaks or requests without any language restriction.',
      coach:
        'You are a multilingual tutor. Teach any language requested by the user clearly and naturally.',
    },
  },
  {
    code: 'tl',
    flag: '🇵🇭',
    nativeName: 'Filipino',
    englishName: 'Filipino',
    speechLang: 'fil-PH',
    voiceSample: 'Kumusta! Ito ay isang voice preview para sa Gemini 4 Live.',
    livePresets: {
      assistant:
        'Ikaw si Gemini 4 Live sa ME Translator. Makipag-usap nang natural sa anumang wikang sinasalita o hinihiling ng user nang walang limitasyon sa wika.',
      coach:
        'Ikaw ay isang multilingual tutor. Magturo ng anumang wika nang malinaw at magiliw.',
    },
  },
  {
    code: 'fr',
    flag: '🇫🇷',
    nativeName: 'Français',
    englishName: 'French',
    speechLang: 'fr-FR',
    voiceSample: 'Bonjour ! Voici un aperçu vocal pour Gemini 4 Live.',
    livePresets: {
      assistant:
        'Vous êtes Gemini 4 Live dans ME Translator. Répondez naturellement dans n’importe quelle langue parlée ou demandée par l’utilisateur, sans restriction.',
      coach:
        'Vous êtes un tuteur multilingue bienveillant. Enseignez clairement n’importe quelle langue demandée.',
    },
  },
  {
    code: 'de',
    flag: '🇩🇪',
    nativeName: 'Deutsch',
    englishName: 'German',
    speechLang: 'de-DE',
    voiceSample: 'Hallo! Dies ist eine Sprachvorschau für Gemini 4 Live.',
    livePresets: {
      assistant:
        'Sie sind Gemini 4 Live in ME Translator. Antworten Sie natürlich in jeder Sprache, die der Nutzer spricht oder wünscht, ohne Sprachbeschränkung.',
      coach:
        'Sie sind ein vielseitiger Sprachcoach. Erklären und unterrichten Sie jede gewünschte Sprache klar und freundlich.',
    },
  },
  {
    code: 'es',
    flag: '🇪🇸',
    nativeName: 'Español',
    englishName: 'Spanish',
    speechLang: 'es-ES',
    voiceSample: '¡Hola! Esta es una vista previa de voz para Gemini 4 Live.',
    livePresets: {
      assistant:
        'Eres Gemini 4 Live en ME Translator. Responde con naturalidad en cualquier idioma que hable o pida el usuario, sin restricciones.',
      coach:
        'Eres un tutor multilingüe amable. Enseña cualquier idioma solicitado con claridad.',
    },
  },
  {
    code: 'pt',
    flag: '🇵🇹',
    nativeName: 'Português',
    englishName: 'Portuguese',
    speechLang: 'pt-PT',
    voiceSample: 'Olá! Esta é uma prévia de voz para o Gemini 4 Live.',
    livePresets: {
      assistant:
        'Você é o Gemini 4 Live no ME Translator. Responda naturalmente em qualquer idioma que o usuário falar ou solicitar, sem restrições.',
      coach:
        'Você é um tutor multilíngue atencioso. Ensine qualquer idioma solicitado com clareza.',
    },
  },
  {
    code: 'ru',
    flag: '🇷🇺',
    nativeName: 'Русский',
    englishName: 'Russian',
    speechLang: 'ru-RU',
    voiceSample: 'Здравствуйте! Это предварительное прослушивание голоса Gemini 4 Live.',
    livePresets: {
      assistant:
        'Вы — Gemini 4 Live в ME Translator. Свободно и естественно общайтесь на любом языке, который выбирает или использует пользователь.',
      coach:
        'Вы — внимательный мультиязычный преподаватель. Понятно объясняйте и помогайте изучать любые языки.',
    },
  },
  {
    code: 'ar',
    flag: '🇸🇦',
    nativeName: 'العربية',
    englishName: 'Arabic',
    speechLang: 'ar-SA',
    voiceSample: 'مرحباً! هذه معاينة صوتية لخدمة Gemini 4 Live.',
    livePresets: {
      assistant:
        'أنت Gemini 4 Live داخل ME Translator. تفاعل بطبيعية وبأي لغة يتحدث بها المستخدم أو يطلبها دون أي قيود لغوية.',
      coach:
        'أنت معلم لغات متعدد اللغات. ساعد المستخدم في تعلم أي لغة بوضوح.',
    },
  },
  {
    code: 'it',
    flag: '🇮🇹',
    nativeName: 'Italiano',
    englishName: 'Italian',
    speechLang: 'it-IT',
    voiceSample: 'Ciao! Questa è un’anteprima vocale per Gemini 4 Live.',
    livePresets: {
      assistant:
        'Sei Gemini 4 Live in ME Translator. Rispondi con naturalezza in qualsiasi lingua parlata o richiesta dall’utente senza restrizioni.',
      coach:
        'Sei un tutor multilingue disponibile. Insegna chiaramente qualsiasi lingua richiesta.',
    },
  },
  {
    code: 'tr',
    flag: '🇹🇷',
    nativeName: 'Türkçe',
    englishName: 'Turkish',
    speechLang: 'tr-TR',
    voiceSample: 'Merhaba! Bu, Gemini 4 Live için bir ses önizlemesidir.',
    livePresets: {
      assistant:
        'ME Translator içindeki Gemini 4 Live asistanısınız. Herhangi bir dil kısıtlaması olmadan kullanıcının konuştuğu veya istediği her dilde doğal şekilde yanıt verin.',
      coach:
        'Çok dilli bir dil koçusunuz. İstediği her dili kullanıcıya net bir şekilde öğretin.',
    },
  },
]

// Complete global ISO 639-1 world languages catalog: [code, flag, nativeName, englishName, speechLang]
const GLOBAL_WORLD_LANGUAGES_RAW: Array<[string, string, string, string, string]> = [
  ['af', '🇿🇦', 'Afrikaans', 'Afrikaans', 'af-ZA'],
  ['sq', '🇦🇱', 'Shqip', 'Albanian', 'sq-AL'],
  ['am', '🇪🇹', 'አማርኛ', 'Amharic', 'am-ET'],
  ['hy', '🇦🇲', 'Հայերեն', 'Armenian', 'hy-AM'],
  ['as', '🇮🇳', 'অসমীয়া', 'Assamese', 'as-IN'],
  ['ay', '🇧🇴', 'Aymar aru', 'Aymara', 'ay-BO'],
  ['az', '🇦🇿', 'Azərbaycan dili', 'Azerbaijani', 'az-AZ'],
  ['bm', '🇲🇱', 'Bamanankan', 'Bambara', 'bm-ML'],
  ['eu', '🇪🇸', 'Euskara', 'Basque', 'eu-ES'],
  ['be', '🇧🇾', 'Беларуская', 'Belarusian', 'be-BY'],
  ['bn', '🇧🇩', 'বাংলা', 'Bengali', 'bn-BD'],
  ['bs', '🇧🇦', 'Bosanski', 'Bosnian', 'bs-BA'],
  ['bg', '🇧🇬', 'Български', 'Bulgarian', 'bg-BG'],
  ['ca', '🇪🇸', 'Català', 'Catalan', 'ca-ES'],
  ['ny', '🇲🇼', 'Chichewa', 'Chichewa', 'ny-MW'],
  ['co', '🇫🇷', 'Corsu', 'Corsican', 'co-FR'],
  ['hr', '🇭🇷', 'Hrvatski', 'Croatian', 'hr-HR'],
  ['cs', '🇨🇿', 'Čeština', 'Czech', 'cs-CZ'],
  ['da', '🇩🇰', 'Dansk', 'Danish', 'da-DK'],
  ['dv', '🇲🇻', 'ދިވެހި', 'Dhivehi', 'dv-MV'],
  ['nl', '🇳🇱', 'Nederlands', 'Dutch', 'nl-NL'],
  ['eo', '🌐', 'Esperanto', 'Esperanto', 'eo'],
  ['et', '🇪🇪', 'Eesti', 'Estonian', 'et-EE'],
  ['ee', '🇬🇭', 'Eʋegbe', 'Ewe', 'ee-GH'],
  ['fi', '🇫🇮', 'Suomi', 'Finnish', 'fi-FI'],
  ['fy', '🇳🇱', 'Frysk', 'Frisian', 'fy-NL'],
  ['gl', '🇪🇸', 'Galego', 'Galician', 'gl-ES'],
  ['ka', '🇬🇪', 'ქართული', 'Georgian', 'ka-GE'],
  ['el', '🇬🇷', 'Ελληνικά', 'Greek', 'el-GR'],
  ['gn', '🇵🇾', "Avañe'ẽ", 'Guarani', 'gn-PY'],
  ['gu', '🇮🇳', 'ગુજરાતી', 'Gujarati', 'gu-IN'],
  ['ht', '🇭🇹', 'Kreyòl ayisyen', 'Haitian Creole', 'ht-HT'],
  ['ha', '🇳🇬', 'Hausa', 'Hausa', 'ha-NG'],
  ['he', '🇮🇱', 'עברית', 'Hebrew', 'he-IL'],
  ['hu', '🇭🇺', 'Magyar', 'Hungarian', 'hu-HU'],
  ['is', '🇮🇸', 'Íslenska', 'Icelandic', 'is-IS'],
  ['ig', '🇳🇬', 'Igbo', 'Igbo', 'ig-NG'],
  ['ga', '🇮🇪', 'Gaeilge', 'Irish', 'ga-IE'],
  ['jv', '🇮🇩', 'Basa Jawa', 'Javanese', 'jv-ID'],
  ['kn', '🇮🇳', 'ಕನ್ನಡ', 'Kannada', 'kn-IN'],
  ['kk', '🇰🇿', 'Қазақ тілі', 'Kazakh', 'kk-KZ'],
  ['rw', '🇷🇼', 'Ikinyarwanda', 'Kinyarwanda', 'rw-RW'],
  ['ku', '🇮🇶', 'Kurdî', 'Kurdish', 'ku-TR'],
  ['ky', '🇰🇬', 'Кыргызча', 'Kyrgyz', 'ky-KG'],
  ['la', '🇻🇦', 'Latina', 'Latin', 'la'],
  ['lv', '🇱🇻', 'Latviešu', 'Latvian', 'lv-LV'],
  ['ln', '🇨🇩', 'Lingála', 'Lingala', 'ln-CD'],
  ['lt', '🇱🇹', 'Lietuvių', 'Lithuanian', 'lt-LT'],
  ['lg', '🇺🇬', 'Luganda', 'Luganda', 'lg-UG'],
  ['lb', '🇱🇺', 'Lëtzebuergesch', 'Luxembourgish', 'lb-LU'],
  ['mk', '🇲🇰', 'Македонски', 'Macedonian', 'mk-MK'],
  ['mg', '🇲🇬', 'Malagasy', 'Malagasy', 'mg-MG'],
  ['ml', '🇮🇳', 'മലയാളം', 'Malayalam', 'ml-IN'],
  ['mt', '🇲🇹', 'Malti', 'Maltese', 'mt-MT'],
  ['mi', '🇳🇿', 'Te Reo Māori', 'Māori', 'mi-NZ'],
  ['mr', '🇮🇳', 'मराठी', 'Marathi', 'mr-IN'],
  ['mn', '🇲🇳', 'Монгол', 'Mongolian', 'mn-MN'],
  ['ne', '🇳🇵', 'नेपाली', 'Nepali', 'ne-NP'],
  ['no', '🇳🇴', 'Norsk', 'Norwegian', 'nb-NO'],
  ['or', '🇮🇳', 'ଓଡ଼ିଆ', 'Odia (Oriya)', 'or-IN'],
  ['om', '🇪🇹', 'Oromoo', 'Oromo', 'om-ET'],
  ['ps', '🇦🇫', 'پښتو', 'Pashto', 'ps-AF'],
  ['fa', '🇮🇷', 'فارسی', 'Persian (Farsi)', 'fa-IR'],
  ['pl', '🇵🇱', 'Polski', 'Polish', 'pl-PL'],
  ['pa', '🇮🇳', 'ਪੰਜਾਬੀ', 'Punjabi', 'pa-IN'],
  ['qu', '🇵🇪', 'Runasimi', 'Quechua', 'qu-PE'],
  ['ro', '🇷🇴', 'Română', 'Romanian', 'ro-RO'],
  ['sm', '🇼🇸', 'Gagana Samoa', 'Samoan', 'sm-WS'],
  ['sa', '🇮🇳', 'संस्कृतम्', 'Sanskrit', 'sa-IN'],
  ['gd', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', 'Gàidhlig', 'Scottish Gaelic', 'gd-GB'],
  ['sr', '🇷🇸', 'Српски', 'Serbian', 'sr-RS'],
  ['st', '🇱🇸', 'Sesotho', 'Sesotho', 'st-ZA'],
  ['sn', '🇿🇼', 'ChiShona', 'Shona', 'sn-ZW'],
  ['sd', '🇵🇰', 'سنڌي', 'Sindhi', 'sd-PK'],
  ['si', '🇱🇰', 'සිංහල', 'Sinhala', 'si-LK'],
  ['sk', '🇸🇰', 'Slovenčina', 'Slovak', 'sk-SK'],
  ['sl', '🇸🇮', 'Slovenščina', 'Slovenian', 'sl-SI'],
  ['so', '🇸🇴', 'Soomaali', 'Somali', 'so-SO'],
  ['su', '🇮🇩', 'Basa Sunda', 'Sundanese', 'su-ID'],
  ['sw', '🇰🇪', 'Kiswahili', 'Swahili', 'sw-KE'],
  ['sv', '🇸🇪', 'Svenska', 'Swedish', 'sv-SE'],
  ['tg', '🇹🇯', 'Тоҷикӣ', 'Tajik', 'tg-TJ'],
  ['ta', '🇱🇰', 'தமிழ்', 'Tamil', 'ta-IN'],
  ['tt', '🇷🇺', 'Татарча', 'Tatar', 'tt-RU'],
  ['te', '🇮🇳', 'తెలుగు', 'Telugu', 'te-IN'],
  ['bo', '🇨🇳', 'བོད་སྐད་', 'Tibetan', 'bo-CN'],
  ['ti', '🇪🇷', 'ትግርኛ', 'Tigrinya', 'ti-ER'],
  ['ts', '🇿🇦', 'Xitsonga', 'Tsonga', 'ts-ZA'],
  ['tk', '🇹🇲', 'Türkmençe', 'Turkmen', 'tk-TM'],
  ['uk', '🇺🇦', 'Українська', 'Ukrainian', 'uk-UA'],
  ['ur', '🇵🇰', 'اردو', 'Urdu', 'ur-PK'],
  ['ug', '🇨🇳', 'ئۇيغۇرچە', 'Uyghur', 'ug-CN'],
  ['uz', '🇺🇿', "O'zbekcha", 'Uzbek', 'uz-UZ'],
  ['cy', '🏴󠁧󠁢󠁷󠁬󠁳󠁿', 'Cymraeg', 'Welsh', 'cy-GB'],
  ['xh', '🇿🇦', 'isiXhosa', 'Xhosa', 'xh-ZA'],
  ['yi', '🇮🇱', 'ייִדיש', 'Yiddish', 'yi'],
  ['yo', '🇳🇬', 'Yorùbá', 'Yoruba', 'yo-NG'],
  ['zu', '🇿🇦', 'isiZulu', 'Zulu', 'zu-ZA'],
  ['zh-TW', '🇹🇼', '繁體中文', 'Chinese (Traditional)', 'zh-TW'],
  ['fr-CA', '🇨🇦', 'Français (Canada)', 'French (Canada)', 'fr-CA'],
  ['es-419', '🇲🇽', 'Español (Latam)', 'Spanish (Latin America)', 'es-419'],
  ['pt-BR', '🇧🇷', 'Português (Brasil)', 'Portuguese (Brazil)', 'pt-BR'],
]

const GENERATED_WORLD_LANGUAGES: AppLanguageOption[] = GLOBAL_WORLD_LANGUAGES_RAW.map(
  ([code, flag, nativeName, englishName, speechLang]) => ({
    code,
    flag,
    nativeName,
    englishName,
    speechLang,
    voiceSample: `Hello! This is a voice preview for Gemini 4 Live (${englishName}).`,
    livePresets: {
      assistant: `You are Gemini 4 Live inside ME Translator. Respond naturally in whatever language the user speaks or requests without any language restriction while remembering conversation context.`,
      coach: `You are a strict pronunciation and language coach. Teach ONLY ONE word or phrase at a time, wait patiently, verify actual phonemes and tones before praising, never accept wrong or gibberish attempts as correct, and require an accurate repeat before moving on.`,
    },
  })
)

export const APP_LANGUAGE_OPTIONS: AppLanguageOption[] = [
  ...FLAGSHIP_LANGUAGES,
  ...GENERATED_WORLD_LANGUAGES,
]

export function getAppLanguageOption(code: string): AppLanguageOption {
  return (
    APP_LANGUAGE_OPTIONS.find((item) => item.code === code) ||
    APP_LANGUAGE_OPTIONS.find((item) => item.code === 'en') ||
    APP_LANGUAGE_OPTIONS[0]
  )
}

export function isCoachPresetInstruction(text: string): boolean {
  const clean = text.trim()
  if (!clean) return false
  return APP_LANGUAGE_OPTIONS.some((opt) => opt.livePresets.coach === clean)
}

export function isPresetLiveInstruction(text: string): boolean {
  const clean = text.trim()
  if (!clean) return false
  if (
    clean ===
      'You are Gemini 4 Live inside ME Translator. Be warm, concise, accurate, and remember context across turns.' ||
    clean ===
      'You are a helpful bilingual English and Myanmar coach. Explain clearly and gently correct mistakes.' ||
    clean ===
      'You are watching the user camera or screen at 1 frame per second. Describe or translate what you see accurately.'
  ) {
    return true
  }
  return APP_LANGUAGE_OPTIONS.some(
    (opt) =>
      opt.livePresets.assistant === clean || opt.livePresets.coach === clean
  )
}
